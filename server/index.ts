import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** 默认 3002，避免与占用 3000 时自动改到 3001 的 Vite 冲突 */
const PORT = Number(process.env.API_PORT) || 3002;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const FEATURED_POST_ID =
  process.env.FEATURED_COMMUNITY_POST_ID || 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

type AuthedRequest = express.Request & { supabase: SupabaseClient; userId: string };

function asAuthed(req: express.Request): AuthedRequest {
  return req as unknown as AuthedRequest;
}

function isMissingSealImageColumn(message: string): boolean {
  return message.includes("seal_image_url") && message.includes("column");
}

async function resolveRecipientIdByDisplayName(supabase: SupabaseClient, displayName: string | undefined) {
  const name = (displayName || '').trim();
  if (!name) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .eq('display_name', name)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

async function enrichLettersWithNames(supabase: SupabaseClient, rows: any[]) {
  const ids = [...new Set(rows.flatMap((r) => [r.author_id, r.recipient_id]).filter(Boolean))];
  if (ids.length === 0) return rows;
  const { data: profiles } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  const map = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  return rows.map((r) => ({
    ...r,
    author_name: map.get(r.author_id) || '雅士',
    recipient_name: r.recipient_id ? map.get(r.recipient_id) || r.addressee || '雅士' : null,
  }));
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
/* 含印章 base64 时体积较大 */
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),
  });
});

app.use(async (req, res, next) => {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    res.status(503).json({ error: 'Supabase 未配置（SUPABASE_URL / SUPABASE_ANON_KEY）' });
    return;
  }
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: '缺少 Authorization Bearer 令牌' });
    return;
  }
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error } = await client.auth.getUser();
  if (error || !userData.user) {
    res.status(401).json({ error: '未登录或令牌无效' });
    return;
  }
  const ar = asAuthed(req);
  ar.supabase = client;
  ar.userId = userData.user.id;
  next();
});

// --- 书信 ---

app.get('/api/letters', async (req, res) => {
  const { supabase, userId } = asAuthed(req);
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  let q = supabase
    .from('letters')
    .select('*')
    .or(`author_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false });
  if (status && ['draft', 'sent', 'archived'].includes(status)) {
    q = q.eq('status', status);
  }
  const { data, error } = await q;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  const letters = await enrichLettersWithNames(supabase, data ?? []);
  res.json({ letters });
});

app.get('/api/letters/:id', async (req, res) => {
  const { supabase, userId } = asAuthed(req);
  const { data, error } = await supabase
    .from('letters')
    .select('*')
    .eq('id', req.params.id)
    .or(`author_id.eq.${userId},recipient_id.eq.${userId}`)
    .maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: '书信不存在' });
    return;
  }
  const [letter] = await enrichLettersWithNames(supabase, [data]);
  res.json({ letter });
});

app.post('/api/letters', async (req, res) => {
  const { supabase, userId } = asAuthed(req);
  const body = req.body as {
    title?: string;
    preview?: string;
    content?: string;
    tag?: string;
    image_url?: string | null;
    seal_image_url?: string | null;
    addressee?: string;
    status?: string;
  };
  const preview =
    body.preview?.trim() ||
    (body.content || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  let recipientId: string | null = null;
  if (body.status === 'sent') {
    recipientId = await resolveRecipientIdByDisplayName(supabase, body.addressee);
    if (!recipientId || recipientId === userId) {
      res.status(400).json({ error: '收件人不存在或不可为本人，请填写对方雅号。' });
      return;
    }
  }
  const basePayload = {
    author_id: userId,
    recipient_id: recipientId,
    title: body.title?.trim() || '无题',
    preview,
    content: body.content ?? '',
    tag: body.tag?.trim() || '赤印',
    image_url: body.image_url ?? null,
    seal_image_url: body.seal_image_url ?? null,
    addressee: body.addressee?.trim() || '幽兰居士',
    status: body.status === 'sent' || body.status === 'archived' ? body.status : 'draft',
  };

  let result = await supabase.from('letters').insert(basePayload).select('*').single();
  if (result.error && isMissingSealImageColumn(result.error.message)) {
    const { seal_image_url: _ignored, ...fallbackPayload } = basePayload;
    result = await supabase.from('letters').insert(fallbackPayload).select('*').single();
  }
  if (result.error) {
    res.status(500).json({ error: result.error.message });
    return;
  }
  res.status(201).json({ letter: result.data });
});

app.patch('/api/letters/:id', async (req, res) => {
  const { supabase } = asAuthed(req);
  const patch = req.body as Partial<{
    title: string;
    preview: string;
    content: string;
    tag: string;
    image_url: string | null;
    seal_image_url: string | null;
    addressee: string;
    status: string;
    is_read: boolean;
    is_starred: boolean;
    recipient_id: string | null;
  }>;
  const allowed: Record<string, unknown> = {};
  if (patch.title !== undefined) allowed.title = patch.title;
  if (patch.preview !== undefined) allowed.preview = patch.preview;
  if (patch.content !== undefined) allowed.content = patch.content;
  if (patch.tag !== undefined) allowed.tag = patch.tag;
  if (patch.image_url !== undefined) allowed.image_url = patch.image_url;
  if (patch.seal_image_url !== undefined) allowed.seal_image_url = patch.seal_image_url;
  if (patch.addressee !== undefined) allowed.addressee = patch.addressee;
  if (patch.status !== undefined && ['draft', 'sent', 'archived'].includes(patch.status)) {
    allowed.status = patch.status;
  }
  if (patch.recipient_id !== undefined) allowed.recipient_id = patch.recipient_id;
  if ((patch.status === 'sent' || (patch.status === undefined && patch.addressee !== undefined)) && patch.recipient_id === undefined) {
    const recipientId = await resolveRecipientIdByDisplayName(supabase, patch.addressee);
    if (!recipientId) {
      res.status(400).json({ error: '收件人不存在，请填写正确雅号。' });
      return;
    }
    allowed.recipient_id = recipientId;
  }
  if (patch.is_read !== undefined) allowed.is_read = patch.is_read;
  if (patch.is_starred !== undefined) allowed.is_starred = patch.is_starred;
  let result = await supabase
    .from('letters')
    .update(allowed)
    .eq('id', req.params.id)
    .select('*')
    .single();
  if (result.error && isMissingSealImageColumn(result.error.message) && 'seal_image_url' in allowed) {
    const { seal_image_url: _ignored, ...fallbackAllowed } = allowed;
    result = await supabase
      .from('letters')
      .update(fallbackAllowed)
      .eq('id', req.params.id)
      .select('*')
      .single();
  }
  if (result.error) {
    res.status(500).json({ error: result.error.message });
    return;
  }
  if (!result.data) {
    res.status(404).json({ error: '书信不存在' });
    return;
  }
  res.json({ letter: result.data });
});

app.delete('/api/letters/:id', async (req, res) => {
  const { supabase } = asAuthed(req);
  const { error } = await supabase.from('letters').delete().eq('id', req.params.id);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.status(204).send();
});

// --- 雅玩 ---

app.get('/api/community/featured', async (req, res) => {
  const { supabase, userId } = asAuthed(req);

  const { data: post, error: postErr } = await supabase
    .from('community_posts')
    .select('*')
    .eq('id', FEATURED_POST_ID)
    .maybeSingle();
  if (postErr) {
    res.status(500).json({ error: postErr.message });
    return;
  }
  if (!post) {
    res.status(404).json({ error: '未找到雅玩帖子' });
    return;
  }

  const { data: rows, error: cErr } = await supabase
    .from('community_comments')
    .select('id, post_id, parent_id, author_id, body, likes_count, created_at')
    .eq('post_id', FEATURED_POST_ID)
    .order('created_at', { ascending: true });
  if (cErr) {
    res.status(500).json({ error: cErr.message });
    return;
  }

  const authorIds = [...new Set((rows ?? []).map((r) => r.author_id))];
  const { data: profiles } = await supabase.from('profiles').select('id, display_name').in('id', authorIds);

  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));

  const commentIds = (rows ?? []).map((r) => r.id);
  let myLikes: { comment_id: string }[] = [];
  if (commentIds.length > 0) {
    const { data } = await supabase
      .from('community_comment_likes')
      .select('comment_id')
      .eq('user_id', userId)
      .in('comment_id', commentIds);
    myLikes = data ?? [];
  }

  const liked = new Set(myLikes.map((l) => l.comment_id));

  const comments = (rows ?? []).map((r) => ({
    ...r,
    author: nameById.get(r.author_id) || '雅士',
    liked_by_me: liked.has(r.id),
  }));

  res.json({ post, comments });
});

app.post('/api/community/comments', async (req, res) => {
  const { supabase, userId } = asAuthed(req);
  const { post_id, parent_id, body } = req.body as {
    post_id?: string;
    parent_id?: string | null;
    body?: string;
  };
  const pid = post_id || FEATURED_POST_ID;
  const text = (body || '').trim();
  if (!text) {
    res.status(400).json({ error: '正文不能为空' });
    return;
  }
  const { data, error } = await supabase
    .from('community_comments')
    .insert({
      post_id: pid,
      parent_id: parent_id || null,
      author_id: userId,
      body: text,
    })
    .select('id, post_id, parent_id, author_id, body, likes_count, created_at')
    .single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  const { data: prof } = await supabase.from('profiles').select('display_name').eq('id', userId).single();
  res.status(201).json({
    comment: {
      ...data,
      author: prof?.display_name || '雅士',
      liked_by_me: false,
    },
  });
});

app.post('/api/community/comments/:id/like', async (req, res) => {
  const { supabase, userId } = asAuthed(req);
  const commentId = req.params.id;
  const { error } = await supabase.from('community_comment_likes').insert({
    user_id: userId,
    comment_id: commentId,
  });
  if (error) {
    if (error.code === '23505') {
      res.json({ ok: true, duplicate: true });
      return;
    }
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`[墨香 API] http://localhost:${PORT}`);
});
