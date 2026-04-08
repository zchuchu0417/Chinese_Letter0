import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Users,
  PenTool,
  ArrowLeft,
  Search,
  Mountain,
  Edit3,
  Star,
  Flame,
  Plus,
  Fingerprint,
  Sliders,
  History,
  Heart,
  Camera,
  ImageIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from './lib/supabase';
import {
  apiFetch,
  formatLetterTime,
  type CommunityCommentRow,
  type CommunityPostRow,
  type LetterRow,
} from './lib/api';
import { readFileAsResizedDataUrl } from './lib/sealImage';

// --- Types ---
type Screen = 'login' | 'inbox' | 'detail' | 'editor' | 'community' | 'forgot' | 'register' | 'seal-workshop';

type InboxFilter = 'all' | 'unread' | 'read' | 'starred' | 'sent' | 'draft';

type CommunityCommentNode = {
  id: string;
  text: string;
  author: string;
  likes: number;
  likedByMe: boolean;
  replies: { id: string; text: string; author: string; likes: number; likedByMe: boolean }[];
};

function nestCommunityComments(flat: CommunityCommentRow[]): CommunityCommentNode[] {
  const roots: CommunityCommentNode[] = [];
  const map = new Map<string, CommunityCommentNode>();
  for (const c of flat) {
    map.set(c.id, {
      id: c.id,
      text: c.body,
      author: c.author,
      likes: c.likes_count,
      likedByMe: c.liked_by_me,
      replies: [],
    });
  }
  for (const c of flat) {
    const node = map.get(c.id)!;
    if (c.parent_id && map.has(c.parent_id)) {
      map.get(c.parent_id)!.replies.push({
        id: c.id,
        text: c.body,
        author: c.author,
        likes: c.likes_count,
        likedByMe: c.liked_by_me,
      });
    } else if (!c.parent_id) {
      roots.push(node);
    }
  }
  return roots;
}

// --- Components ---

const Seal = ({ text, className = "" }: { text: string, className?: string }) => (
  <div className={`border-2 border-seal-red p-1 inline-block rotate-3 ${className}`}>
    <div className="border border-seal-red/30 px-1 py-0.5 text-seal-red text-[10px] font-bold writing-vertical leading-none tracking-tighter">
      {text}
    </div>
  </div>
);

const Navigation = ({ active, onChange }: { active: Screen, onChange: (s: Screen) => void }) => {
  const navItems = [
    { id: 'inbox', label: '书卷', icon: BookOpen },
    { id: 'community', label: '雅玩', icon: Users },
    { id: 'editor', label: '斋室', icon: PenTool },
    { id: 'seal-workshop', label: '落款', icon: Fingerprint },
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full bg-paper-white/90 backdrop-blur-md border-t border-stone-200 px-6 pb-6 pt-3 flex justify-around items-center z-50">
      {navItems.map((item) => (
        <button
          key={item.id}
          onClick={() => onChange(item.id as Screen)}
          className={`flex flex-col items-center gap-1 transition-colors ${
            active === item.id ? 'text-seal-red' : 'text-ink-grey hover:text-ink-black'
          }`}
        >
          <item.icon size={24} strokeWidth={active === item.id ? 2.5 : 1.5} />
          <span className="text-[10px] tracking-widest font-bold">{item.label}</span>
        </button>
      ))}
    </nav>
  );
};

const Header = ({ title, onBack, onLogin, rightElement }: { title: string, onBack?: () => void, onLogin?: () => void, rightElement?: React.ReactNode }) => (
  <header className="fixed top-0 left-0 w-full bg-paper-white/80 backdrop-blur-md border-b border-stone-200 px-6 py-4 flex justify-between items-center z-50">
    <div className="flex items-center gap-3">
      {onLogin && (
        <button 
          onClick={onLogin} 
          className="w-8 h-8 border border-ink-black flex items-center justify-center hover:bg-ink-black hover:text-white transition-all cursor-pointer mr-1"
        >
          <span className="text-sm font-bold">登</span>
        </button>
      )}
      {onBack && (
        <button onClick={onBack} className="text-ink-black hover:opacity-70 transition-opacity">
          <ArrowLeft size={24} />
        </button>
      )}
      <Mountain className="text-ink-grey" size={24} />
      <h1 className="text-xl font-bold tracking-widest">{title}</h1>
    </div>
    <div className="flex items-center gap-4">
      {rightElement || (
        <>
          <Search size={20} className="text-ink-grey cursor-pointer" />
          <div className="px-2 py-0.5 border border-ink-black/20 text-[10px] font-bold">赤印</div>
        </>
      )}
    </div>
  </header>
);

// --- Screens ---

const LoginScreen = ({
  onForgot,
  onRegister,
  onSuccess,
}: {
  onForgot: () => void;
  onRegister: () => void;
  onSuccess: () => void;
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const db = getSupabase();
      if (!db) {
        setError('未配置 Supabase：请检查 .env.local 中 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY');
        return;
      }
      const { error: err } = await db.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (err) throw err;
      onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 paper-texture relative overflow-hidden">
      <div className="absolute top-1/4 opacity-5 pointer-events-none">
        <h1 className="text-9xl font-black writing-vertical tracking-widest">墨香</h1>
      </div>

      <div className="z-10 w-full max-w-xs space-y-12">
        <div className="text-center space-y-4">
          <div className="flex justify-center items-center gap-4">
            <h1 className="text-6xl font-black tracking-tighter">墨香</h1>
            <div className="bg-seal-red text-white p-2 writing-vertical text-xs font-bold leading-none">书信</div>
          </div>
          <p className="text-ink-grey tracking-[0.5em] text-sm">见字如面，笔落惊风</p>
        </div>

        <div className="space-y-8">
          <div className="space-y-2">
            <label className="text-xs text-stone-400 tracking-widest">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Supabase 注册邮箱"
              autoComplete="email"
              className="w-full bg-transparent border-b border-stone-300 py-2 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs text-stone-400 tracking-widest">暗号</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="输入暗号"
              autoComplete="current-password"
              className="w-full bg-transparent border-b border-stone-300 py-2 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
            />
          </div>
        </div>

        {error && <p className="text-seal-red text-xs text-center tracking-widest">{error}</p>}

        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleLogin()}
            className="w-20 h-20 bg-seal-red text-white flex items-center justify-center text-3xl font-black shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
          >
            {loading ? '…' : '登'}
          </button>
          <p className="text-[10px] text-seal-red/60 tracking-widest">点击落款登录</p>
        </div>

        <div className="flex justify-between text-xs text-stone-400 tracking-widest">
          <button type="button" onClick={onForgot}>
            忘记暗号
          </button>
          <div className="w-1 h-1 bg-stone-300 rounded-full self-center" />
          <button type="button" onClick={onRegister}>
            注册雅号
          </button>
        </div>
      </div>
    </div>
  );
};

const ForgotScreen = ({ onBack }: { onBack: () => void }) => {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    setMsg(null);
    setLoading(true);
    try {
      const db = getSupabase();
      if (!db) {
        setMsg('未配置 Supabase，无法发送重置邮件。');
        return;
      }
      const redirect = `${window.location.origin}/`;
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect });
      if (error) throw error;
      setMsg('已发送重置邮件，请查收邮箱并按链接操作。');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '发送失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 paper-texture relative overflow-hidden">
      <div className="absolute top-0 left-0 p-6">
        <button type="button" onClick={onBack} className="text-ink-black hover:opacity-70 transition-opacity">
          <ArrowLeft size={24} />
        </button>
      </div>

      <div className="z-10 w-full max-w-xs space-y-12">
        <div className="text-center space-y-4">
          <h2 className="text-3xl font-bold tracking-widest">寻回暗号</h2>
          <p className="text-ink-grey text-sm">请输入注册邮箱，我们将发送重置链接</p>
        </div>

        <div className="space-y-8">
          <div className="space-y-2">
            <label className="text-xs text-stone-400 tracking-widest">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="注册邮箱"
              className="w-full bg-transparent border-b border-stone-300 py-2 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
            />
          </div>
        </div>

        {msg && <p className="text-xs text-center text-stone-500 tracking-widest">{msg}</p>}

        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleReset()}
            className="w-full py-4 bg-ink-black text-white font-bold tracking-widest shadow-lg hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
          >
            {loading ? '发送中…' : '寻回'}
          </button>
        </div>
      </div>
    </div>
  );
};

const RegisterScreen = ({
  onBack,
  onRegistered,
}: {
  onBack: () => void;
  onRegistered: (name: string) => void;
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const eyesOpen = !isFocused || showPassword;

  const handleRegister = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const db = getSupabase();
      if (!db) {
        setError('未配置 Supabase：请检查 .env.local');
        return;
      }
      const display = name.trim() || '雅士';
      const { data, error: err } = await db.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: display } },
      });
      if (err) throw err;
      if (data.session) {
        onRegistered(display);
      } else {
        setInfo('注册成功。若项目开启邮箱确认，请查收邮件后再登录。');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '注册失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 paper-texture relative overflow-hidden">
      <div className="absolute top-0 left-0 p-6">
        <button type="button" onClick={onBack} className="text-ink-black hover:opacity-70 transition-opacity">
          <ArrowLeft size={24} />
        </button>
      </div>

      <div className="z-10 w-full max-w-xs space-y-12">
        <div className="text-center space-y-4">
          <h2 className="text-3xl font-bold tracking-widest">注册雅号</h2>
          <p className="text-ink-grey text-sm">开启您的墨香之旅</p>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs text-stone-400 tracking-widest">雅号</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="请赐雅号"
              className="w-full bg-transparent border-b border-stone-300 py-2 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs text-stone-400 tracking-widest">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Supabase 登录邮箱"
              autoComplete="email"
              className="w-full bg-transparent border-b border-stone-300 py-2 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
            />
          </div>
          <div className="space-y-2 relative">
            <label className="text-xs text-stone-400 tracking-widest">暗号</label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="设置暗号" 
                className="w-full bg-transparent border-b border-stone-300 py-2 pr-10 focus:outline-none focus:border-ink-black transition-colors placeholder:text-stone-300"
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 bottom-2 p-1 hover:scale-110 transition-transform"
              >
                <div className="flex gap-2 items-center justify-center h-5">
                  {[1, 2].map((i) => (
                    <motion.div 
                      key={i}
                      animate={{ 
                        height: eyesOpen ? 12 : 1,
                        width: 12,
                        backgroundColor: eyesOpen ? "#fff" : "#1a1a1a",
                        borderWidth: eyesOpen ? 1.5 : 0,
                      }}
                      className="relative rounded-full border-ink-black flex items-center justify-center overflow-hidden"
                    >
                      <motion.div 
                        animate={{ 
                          scale: eyesOpen ? 1 : 0,
                          opacity: eyesOpen ? 1 : 0
                        }}
                        className="w-1.5 h-1.5 bg-ink-black rounded-full"
                      />
                    </motion.div>
                  ))}
                </div>
              </button>
            </div>
          </div>
        </div>

        {error && <p className="text-seal-red text-xs text-center">{error}</p>}
        {info && <p className="text-stone-500 text-xs text-center tracking-widest">{info}</p>}

        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRegister()}
            className="w-full py-4 bg-seal-red text-white font-bold tracking-widest shadow-lg hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
          >
            {loading ? '注册中…' : '落款注册'}
          </button>
        </div>
      </div>
    </div>
  );
};

const InboxScreen = ({
  letters,
  loading,
  onSelect,
  onCompose,
}: {
  letters: LetterRow[];
  loading: boolean;
  onSelect: (id: string) => void;
  onCompose: () => void;
}) => {
  const [filter, setFilter] = useState<InboxFilter>('all');

  const filtered = letters.filter((l) => {
    switch (filter) {
      case 'unread':
        return !l.is_read && l.status === 'sent' && !!l.recipient_id;
      case 'read':
        return l.is_read;
      case 'starred':
        return l.is_starred;
      case 'sent':
        return l.status === 'sent';
      case 'draft':
        return l.status === 'draft';
      default:
        return true;
    }
  });

  const tabs: { id: InboxFilter; label: string }[] = [
    { id: 'all', label: '全部' },
    { id: 'unread', label: '未读' },
    { id: 'read', label: '已读' },
    { id: 'starred', label: '珍藏' },
    { id: 'sent', label: '已发送' },
    { id: 'draft', label: '草稿' },
  ];

  return (
    <div className="min-h-screen pt-24 pb-32 px-6 paper-texture">
      <div className="max-w-2xl mx-auto space-y-8">
        <h2 className="text-4xl font-bold tracking-tighter">往来书信</h2>

        <div className="flex gap-6 text-sm text-stone-400 border-b border-stone-200 pb-4 overflow-x-auto scrollbar-hide whitespace-nowrap">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`relative ${filter === t.id ? 'text-ink-black font-bold' : ''}`}
            >
              {t.label}
              {filter === t.id && (
                <div className="absolute -top-1 -right-1 w-1 h-1 bg-seal-red rounded-full" />
              )}
            </button>
          ))}
        </div>

        {loading && <p className="text-sm text-stone-400 tracking-widest">载入书卷…</p>}

        <div className="space-y-6">
          {!loading && filtered.length === 0 && (
            <p className="text-stone-400 text-sm tracking-widest">暂无书信，可点右下角挥毫。</p>
          )}
          {filtered.map((letter) => (
            <motion.div
              key={letter.id}
              whileHover={{ y: -4 }}
              onClick={() => onSelect(letter.id)}
              className="bg-white p-6 border-l-4 border-stone-100 hover:border-seal-red/30 shadow-sm hover:shadow-md transition-all cursor-pointer relative group"
            >
              <div className="absolute top-4 right-4">
                <Seal text={letter.tag || '赤印'} className="opacity-40 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="flex gap-6">
                <div className="w-12 h-16 border border-stone-200 flex items-center justify-center text-stone-300 text-xl font-bold shrink-0 overflow-hidden bg-white">
                  {letter.seal_image_url ? (
                    <img src={letter.seal_image_url} alt="" className="w-full h-full object-cover grayscale opacity-90" />
                  ) : (
                    '印'
                  )}
                </div>
                <div className="space-y-2 flex-1 pr-8">
                  <div className="flex justify-between items-start">
                    <h3 className="text-xl font-bold">{letter.title}</h3>
                    <span className="text-[10px] text-stone-400 font-sans">{formatLetterTime(letter.created_at)}</span>
                  </div>
                  <p className="text-sm text-stone-500 leading-relaxed line-clamp-2">{letter.preview}</p>
                  <p className="text-[10px] text-stone-400">
                    {letter.recipient_id ? `来自：${letter.author_name || '雅士'}` : `致：${letter.addressee || '幽兰居士'}`}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onCompose}
        className="fixed bottom-28 right-6 w-14 h-14 bg-ink-black text-white flex items-center justify-center shadow-xl hover:scale-110 active:scale-90 transition-all z-50"
      >
        <Plus size={32} strokeWidth={1.5} />
      </button>
    </div>
  );
};

const DetailScreen = ({
  id,
  accessToken,
  userName,
  currentUserId,
  onBack,
  onRefreshList,
  onReply,
}: {
  id: string;
  accessToken: string;
  userName: string;
  currentUserId: string;
  onBack: () => void;
  onRefreshList: () => void;
  onReply: (letter: LetterRow) => void;
}) => {
  const [letter, setLetter] = useState<LetterRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const { letter: row } = await apiFetch<{ letter: LetterRow }>(`/api/letters/${id}`, accessToken);
        if (!cancelled) setLetter(row);
        if (row && row.recipient_id === currentUserId && !row.is_read) {
          await apiFetch(`/api/letters/${id}`, accessToken, {
            method: 'PATCH',
            body: JSON.stringify({ is_read: true }),
          });
        }
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : '加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, accessToken, currentUserId]);

  const addressee = letter?.addressee || '幽兰居士';

  const toggleStar = async () => {
    if (!letter) return;
    try {
      await apiFetch(`/api/letters/${letter.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ is_starred: !letter.is_starred }),
      });
      setLetter({ ...letter, is_starred: !letter.is_starred });
      onRefreshList();
    } catch {
      /* ignore */
    }
  };

  const removeLetter = async () => {
    if (!letter) return;
    if (!window.confirm('确定焚毁此札？')) return;
    try {
      await apiFetch(`/api/letters/${letter.id}`, accessToken, { method: 'DELETE' });
      onRefreshList();
      onBack();
    } catch {
      /* ignore */
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-24 pb-40 px-4 paper-texture flex items-center justify-center">
        <p className="text-stone-400 tracking-widest">展卷中…</p>
      </div>
    );
  }

  if (err || !letter) {
    return (
      <div className="min-h-screen pt-24 pb-40 px-4 paper-texture flex flex-col items-center justify-center gap-4">
        <p className="text-seal-red text-sm">{err || '书信不存在'}</p>
        <button type="button" onClick={onBack} className="text-xs tracking-widest border border-stone-300 px-4 py-2">
          返回
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-40 px-4 paper-texture flex justify-center">
      <div className="max-w-2xl w-full border-x-4 border-stone-200/50 p-8 md:p-16 flex flex-col items-center relative">
        <div className="w-full flex flex-col md:flex-row-reverse justify-between items-start gap-12">
          <div className="writing-vertical border-l border-stone-100 pl-6 py-4">
            <h2 className="text-4xl font-bold tracking-[0.4em]">致 {addressee}</h2>
          </div>

          <div className="writing-vertical h-[500px] flex flex-row-reverse gap-8 text-lg leading-[2.5] text-stone-600 overflow-x-auto scrollbar-hide">
            {letter.content.split('\n\n').map((p, i) => (
              <p key={i} className="h-full">
                {p}
              </p>
            ))}
          </div>

          {letter.image_url && (
            <div className="w-full md:w-64 space-y-4">
              <img
                src={letter.image_url}
                alt="随函"
                className="w-full aspect-[4/5] object-cover grayscale contrast-125 mix-blend-multiply opacity-90"
              />
            </div>
          )}
        </div>

        <div className="w-full mt-24 flex flex-col items-end gap-6 writing-vertical pr-8">
          <p className="text-xl font-bold tracking-widest">{userName} 敬启</p>
          {letter.seal_image_url ? (
            <div className="w-14 h-14 border-2 border-seal-red shadow-md overflow-hidden bg-white shrink-0">
              <img
                src={letter.seal_image_url}
                alt="印章"
                className="w-full h-full object-cover grayscale contrast-110 mix-blend-multiply"
              />
            </div>
          ) : (
            <div className="w-12 h-12 bg-seal-red flex items-center justify-center text-white p-1.5 shadow-md">
              <div className="border border-white/40 w-full h-full flex items-center justify-center font-bold text-[10px] leading-none text-center tracking-tighter">
                {letter.tag.slice(0, 2)}
                <br />
                印
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-0 w-full bg-paper-white/90 backdrop-blur-md border-t border-stone-200 px-8 py-6 z-50">
        <div className="max-w-screen-md mx-auto flex justify-around items-center">
          <button
            type="button"
            onClick={() => onReply(letter)}
            className="flex flex-col items-center gap-1 text-ink-grey hover:text-ink-black transition-all"
          >
            <Edit3 size={24} />
            <span className="text-[10px] tracking-widest font-bold">{letter.recipient_id === currentUserId ? '回信' : '再写一封'}</span>
          </button>
          <button type="button" onClick={() => void toggleStar()} className="flex flex-col items-center gap-1 text-ink-grey hover:text-ink-black transition-all">
            <Star size={24} className={letter.is_starred ? 'fill-seal-red text-seal-red' : ''} />
            <span className="text-[10px] tracking-widest font-bold">{letter.is_starred ? '已藏' : '珍藏'}</span>
          </button>
          <button type="button" onClick={() => void removeLetter()} className="flex flex-col items-center gap-1 text-ink-grey hover:text-ink-black transition-all">
            <Flame size={24} />
            <span className="text-[10px] tracking-widest font-bold">焚毁</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const EditorScreen = ({
  userName,
  sealImageUrl,
  addressee,
  content,
  onContentChange,
  onAddresseeChange,
  onNavigateToSealWorkshop,
  onSealImageFromFile,
  onSaveDraft,
  saving,
  actionError,
}: {
  userName: string;
  sealImageUrl: string | null;
  addressee: string;
  content: string;
  onContentChange: (v: string) => void;
  onAddresseeChange: (v: string) => void;
  onNavigateToSealWorkshop: () => void;
  onSealImageFromFile: (file: File) => void;
  onSaveDraft: () => void;
  saving: boolean;
  actionError: string | null;
}) => {
  const sealFileRef = useRef<HTMLInputElement>(null);
  const now = new Date();
  const dateStr = `${now.getFullYear()}年 ${now.getMonth() + 1}月${now.getDate()}日`;

  const onSealFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f?.type.startsWith('image/')) onSealImageFromFile(f);
  };

  return (
    <div className="min-h-screen pt-24 pb-32 px-6 paper-texture">
      <input ref={sealFileRef} type="file" accept="image/*" className="hidden" onChange={onSealFileChange} />

      {actionError && (
        <div className="max-w-3xl mx-auto mb-4 rounded border border-seal-red/40 bg-seal-red/5 px-4 py-3 text-seal-red text-xs leading-relaxed tracking-wide whitespace-pre-wrap">
          {actionError}
        </div>
      )}

      <div className="max-w-3xl mx-auto space-y-12">
        <div className="relative w-full aspect-[3/4] bg-white shadow-2xl border border-stone-200 p-8 md:p-16 overflow-hidden">
          <div className="absolute top-12 right-12 writing-vertical text-sm text-stone-400 font-serif tracking-widest pointer-events-none">
            致{addressee || '请填写收件人雅号'}
          </div>
          <input
            value={addressee}
            onChange={(e) => onAddresseeChange(e.target.value)}
            placeholder="收件人雅号（用于投递）"
            className="absolute top-6 left-6 text-xs border-b border-stone-300 bg-transparent outline-none px-1 py-1 w-44"
          />

          <div
            className="w-full h-full relative"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent, transparent 47px, rgba(181, 36, 36, 0.1) 48px, transparent 49px)',
              backgroundSize: '48px 100%',
            }}
          >
            <textarea
              value={content}
              onChange={(e) => onContentChange(e.target.value)}
              className="w-full h-full bg-transparent border-none focus:ring-0 text-xl md:text-2xl leading-[48px] tracking-[0.5em] font-serif writing-vertical placeholder:text-stone-200 resize-none p-0 overflow-visible"
              placeholder="意在笔先..."
            />
          </div>

          <div className="absolute bottom-12 left-24 flex flex-col items-start gap-2 pointer-events-none">
            <div className="writing-vertical text-xs text-stone-400 font-serif tracking-widest">{userName} 敬书</div>
            <div className="writing-vertical text-[8px] text-stone-300 font-serif opacity-70">{dateStr}</div>
          </div>

          <div className="absolute bottom-12 left-12 flex items-end gap-1">
            <button
              type="button"
              onClick={onNavigateToSealWorkshop}
              title="印章工坊"
              className="relative w-12 h-12 border-2 border-seal-red flex items-center justify-center cursor-pointer hover:scale-110 transition-transform bg-white/80 overflow-hidden shrink-0"
            >
              {sealImageUrl ? (
                <img src={sealImageUrl} alt="印章" className="w-full h-full object-cover grayscale contrast-110" />
              ) : (
                <Plus size={20} className="text-seal-red" />
              )}
            </button>
            <button
              type="button"
              title="从相册或文件选图"
              onClick={(e) => {
                e.stopPropagation();
                sealFileRef.current?.click();
              }}
              className="w-6 h-6 rounded-full bg-ink-black text-white text-[10px] font-bold flex items-center justify-center hover:opacity-90 shadow-md"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center pb-12">
          <button type="button" disabled={saving} onClick={onSaveDraft} className="group flex flex-col items-center gap-4 disabled:opacity-50">
            <div className="w-20 h-24 bg-ink-black text-white flex flex-col items-center justify-center transition-transform group-hover:-translate-y-2 active:translate-y-1 shadow-xl">
              <span className="writing-vertical tracking-[0.5em] text-lg py-2 font-bold">{saving ? '…' : '保存'}</span>
            </div>
            <span className="text-[10px] tracking-widest uppercase opacity-40 group-hover:opacity-100 transition-opacity">Save Draft</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const CommunityScreen = ({ accessToken }: { accessToken: string }) => {
  const [post, setPost] = useState<CommunityPostRow | null>(null);
  const [comments, setComments] = useState<CommunityCommentNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInput, setShowInput] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ post: CommunityPostRow; comments: CommunityCommentRow[] }>(
        '/api/community/featured',
        accessToken,
      );
      setPost(data.post);
      setComments(nestCommunityComments(data.comments));
    } catch {
      setPost(null);
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddComment = async () => {
    if (!newComment.trim() || !post) return;
    try {
      await apiFetch('/api/community/comments', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          post_id: post.id,
          parent_id: replyingTo,
          body: newComment.trim(),
        }),
      });
      setNewComment('');
      setShowInput(false);
      setReplyingTo(null);
      await load();
    } catch {
      /* ignore */
    }
  };

  const handleLikeComment = async (commentId: string) => {
    try {
      await apiFetch(`/api/community/comments/${commentId}/like`, accessToken, { method: 'POST' });
      await load();
    } catch {
      /* ignore */
    }
  };

  const handleLikeReply = async (commentId: string) => {
    await handleLikeComment(commentId);
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-24 pb-32 px-6 paper-texture flex items-center justify-center">
        <p className="text-stone-400 tracking-widest">载入雅玩…</p>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="min-h-screen pt-24 pb-32 px-6 paper-texture flex items-center justify-center">
        <p className="text-stone-400 text-sm text-center">无法加载雅玩内容，请确认已执行 Supabase 迁移且后端已启动。</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-32 px-6 paper-texture">
      <div className="max-w-4xl mx-auto space-y-16">
        <div className="space-y-6">
          <h2 className="text-5xl font-black tracking-tighter">众书共赏</h2>
          <p className="text-stone-400 italic text-lg border-l-2 border-stone-200 pl-6 py-2 max-w-xl">
            “见字如面。虽是片刻寒暄，亦有千金之谊。此处集雅士之手札，邀君共赏墨韵。”
          </p>
        </div>

        <div className="grid grid-cols-1 gap-12">
          <article className="bg-white border border-stone-100 shadow-sm p-10 relative overflow-hidden group">
            <div className="absolute left-0 top-0 bottom-0 w-2 bg-stone-50" />
            <div className="space-y-8">
              <div className="flex justify-between items-start">
                <div>
                  {post.subtitle && (
                    <span className="bg-ink-black text-white px-2 py-1 text-[10px] font-bold mb-2 inline-block">{post.subtitle}</span>
                  )}
                  <h3 className="text-2xl font-bold mt-2">{post.title}</h3>
                </div>
                <p className="text-xs text-stone-400">{formatLetterTime(post.created_at)}</p>
              </div>

              <p className="text-xl font-serif leading-relaxed text-ink-black">{post.body}</p>

              <div className="flex justify-end">
                <div className="bg-ink-black text-white px-2 py-4 writing-vertical text-xs font-bold leading-none">{post.author_label}</div>
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] tracking-widest text-stone-300 uppercase flex items-center gap-2 flex-1">
                    众友评阅 <div className="h-[1px] flex-1 bg-stone-100" />
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInput(true);
                      setReplyingTo(null);
                    }}
                    className="ml-4 p-1 hover:bg-stone-100 rounded-full transition-colors text-stone-400"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                {showInput && (
                  <div className="space-y-4 bg-stone-50 p-6 border border-stone-200 animate-in fade-in slide-in-from-top-2 duration-300">
                    <p className="text-[10px] text-stone-400 tracking-widest uppercase font-bold">{replyingTo ? '回复评阅' : '发表评阅'}</p>
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="意在笔先..."
                      className="w-full bg-transparent border-none focus:ring-0 p-0 text-sm font-serif min-h-[80px] resize-none"
                      autoFocus
                    />
                    <div className="flex justify-end gap-4">
                      <button type="button" onClick={() => setShowInput(false)} className="text-[10px] font-bold tracking-widest text-stone-400 hover:text-ink-black transition-colors">
                        取消
                      </button>
                      <button type="button" onClick={() => void handleAddComment()} className="text-[10px] font-bold tracking-widest text-ink-black hover:opacity-70 transition-opacity">
                        提交
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-8">
                  {comments.map((comment) => (
                    <div key={comment.id} className="space-y-4 w-full max-w-md">
                      <div className="bg-stone-50 p-6 shadow-sm transform -rotate-1 relative group/comment border border-stone-100">
                        <p className="text-sm text-stone-600 font-serif leading-relaxed">{comment.text}</p>
                        <div className="flex justify-between items-center mt-4">
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => {
                                setShowInput(true);
                                setReplyingTo(comment.id);
                              }}
                              className="text-[10px] text-stone-400 hover:text-ink-black opacity-0 group-hover/comment:opacity-100 transition-opacity font-bold tracking-widest"
                            >
                              回复
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleLikeComment(comment.id)}
                              className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-seal-red transition-colors font-bold"
                            >
                              <Heart size={10} className={comment.likedByMe ? 'fill-seal-red text-seal-red' : ''} />
                              <span>{comment.likes}</span>
                            </button>
                          </div>
                          <p className="text-[10px] text-stone-300 text-right">— {comment.author}</p>
                        </div>
                      </div>

                      {comment.replies.length > 0 && (
                        <div className="pl-8 space-y-4 border-l border-stone-100 ml-4">
                          {comment.replies.map((reply) => (
                            <div key={reply.id} className="bg-stone-100/30 p-4 shadow-sm transform rotate-1 border border-stone-100 group/reply">
                              <p className="text-xs text-stone-500 font-serif leading-relaxed">{reply.text}</p>
                              <div className="flex justify-between items-center mt-2">
                                <button
                                  type="button"
                                  onClick={() => void handleLikeReply(reply.id)}
                                  className="flex items-center gap-1 text-[10px] text-stone-300 hover:text-seal-red transition-colors font-bold opacity-0 group-hover/reply:opacity-100"
                                >
                                  <Heart size={8} className={reply.likedByMe ? 'fill-seal-red text-seal-red' : ''} />
                                  <span>{reply.likes}</span>
                                </button>
                                <p className="text-[10px] text-stone-300 text-right">— {reply.author}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};

const SealWorkshopScreen = ({
  sealImageUrl,
  onSealImageChange,
  onFinish,
}: {
  sealImageUrl: string | null;
  onSealImageChange: (url: string | null) => void;
  onFinish: () => void;
}) => {
  const [inkDensity, setInkDensity] = useState(50);
  const [cinnabarIntensity, setCinnabarIntensity] = useState(50);
  const [isInkConverted, setIsInkConverted] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const applyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file?.type.startsWith('image/')) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, 512);
      onSealImageChange(dataUrl);
    } catch {
      /* ignore */
    }
  };

  const imgFilterStyle: React.CSSProperties = sealImageUrl
    ? {
        filter: isInkConverted
          ? `contrast(${150 + inkDensity}%) brightness(${120 - inkDensity}%) sepia(${cinnabarIntensity / 100}) hue-rotate(${cinnabarIntensity > 50 ? 0 : -30}deg) saturate(${isInkConverted ? 0 : 1}) blur(${isInkConverted ? 0.5 : 0}px)`
          : `contrast(${100 + inkDensity}%) brightness(${150 - inkDensity}%) sepia(${cinnabarIntensity / 100}) hue-rotate(${cinnabarIntensity > 50 ? 0 : -30}deg) saturate(${1 + cinnabarIntensity / 50})`,
        opacity: isInkConverted ? 0.9 : 0.75 + inkDensity / 400,
        backgroundColor:
          cinnabarIntensity > 50
            ? `rgba(255, 100, 0, ${(cinnabarIntensity - 50) / 200})`
            : `rgba(0, 100, 255, ${(50 - cinnabarIntensity) / 200})`,
        transform: isInkConverted ? 'scale(1.02)' : 'scale(1)',
      }
    : {};

  return (
    <div className="min-h-screen pt-24 pb-32 px-6 paper-texture">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={applyFile}
      />
      <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={applyFile} />

      <div className="max-w-3xl mx-auto space-y-12">
        <section className="relative flex flex-col items-center">
          <div className="relative group mt-8">
            <div className="border-[4px] border-seal-red p-2 bg-white w-64 h-64 md:w-80 md:h-80 flex items-center justify-center overflow-hidden relative shadow-lg">
              {sealImageUrl ? (
                <>
                  <img
                    src={sealImageUrl}
                    alt="印章底图"
                    className="w-full h-full object-cover grayscale mix-blend-multiply transition-all duration-700"
                    style={imgFilterStyle}
                  />
                  {isInkConverted && (
                    <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')] opacity-20 pointer-events-none" />
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full h-full flex flex-col items-center justify-center gap-3 text-stone-400 border-2 border-dashed border-stone-200 bg-stone-50/50 hover:border-seal-red/40 hover:text-stone-500 transition-colors"
                >
                  <ImageIcon size={40} strokeWidth={1.25} />
                  <span className="text-xs tracking-widest font-bold">点击添加照片</span>
                  <span className="text-[10px] tracking-wider opacity-70 px-4 text-center leading-relaxed">
                    支持相册、本地文件；手机可用下方「拍照」
                  </span>
                </button>
              )}
              <div className="absolute inset-0 border-[12px] border-seal-red/5 pointer-events-none" />
            </div>
            <div className="absolute -bottom-4 -right-4 bg-seal-red text-white p-2 text-[10px] font-bold writing-vertical flex items-center tracking-widest leading-none shadow-md">
              庚子年制
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 border border-ink-black text-xs font-bold tracking-widest hover:bg-ink-black hover:text-white transition-colors"
            >
              <Camera size={16} />
              拍照
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 border border-stone-300 text-xs font-bold tracking-widest text-stone-600 hover:border-ink-black transition-colors"
            >
              <ImageIcon size={16} />
              相册 / 文件
            </button>
            {sealImageUrl && (
              <button
                type="button"
                onClick={() => onSealImageChange(null)}
                className="px-4 py-2 text-xs font-bold tracking-widest text-stone-400 hover:text-seal-red transition-colors"
              >
                清除照片
              </button>
            )}
          </div>

          <div className="mt-10 w-full flex flex-col items-center">
            <button
              type="button"
              disabled={!sealImageUrl}
              onClick={() => sealImageUrl && setIsInkConverted(!isInkConverted)}
              className={`${isInkConverted ? 'bg-ink-black' : 'bg-seal-red'} disabled:opacity-40 disabled:cursor-not-allowed text-white px-10 py-4 font-bold text-lg tracking-widest shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-500`}
            >
              {isInkConverted ? '还原真容' : '一键转化水墨'}
            </button>
            <p className="mt-4 text-stone-400 text-sm italic font-light">
              {sealImageUrl
                ? isInkConverted
                  ? 'Ink soul manifested'
                  : 'Transforming soul into ink strokes'
                : '请先添加照片再调节水墨效果'}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-stone-50 p-8 border-l-4 border-ink-black shadow-sm space-y-10">
            <h3 className="font-bold text-xl flex items-center gap-2">
              <Sliders size={16} />
              丹青调息
            </h3>
            <div className="space-y-8">
              <div className="space-y-4">
                <div className="flex justify-between items-end">
                  <span className="font-bold tracking-widest">墨感 (Ink Density)</span>
                  <span className="text-[10px] opacity-60">浓淡相宜</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={inkDensity}
                  onChange={(e) => setInkDensity(parseInt(e.target.value))}
                  className="w-full h-1 bg-stone-200 appearance-none accent-ink-black cursor-pointer" 
                />
              </div>
              <div className="space-y-4">
                <div className="flex justify-between items-end">
                  <span className="font-bold tracking-widest">朱砂 (Cinnabar Intensity)</span>
                  <span className="text-[10px] opacity-60">冷暖调和</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={cinnabarIntensity}
                  onChange={(e) => setCinnabarIntensity(parseInt(e.target.value))}
                  className="w-full h-1 bg-stone-200 appearance-none accent-seal-red cursor-pointer" 
                />
              </div>
            </div>
          </div>

          <div className="bg-stone-100/50 p-8 flex flex-col items-center justify-center relative overflow-hidden shadow-sm">
            <div className="absolute top-0 right-0 p-4 opacity-5">
              <BookOpen size={48} />
            </div>
            <h3 className="font-bold text-xl mb-6 self-start">预览 (Preview)</h3>
            <div className="relative w-48 h-32 bg-white shadow-md flex items-center justify-center rotate-[-2deg] border border-stone-100">
              <div
                className="w-12 h-12 border-2 flex items-center justify-center transition-all duration-300 overflow-hidden bg-white"
                style={{
                  borderColor:
                    cinnabarIntensity > 50
                      ? `rgba(${181 + (cinnabarIntensity - 50) * 1.4}, ${36 - (cinnabarIntensity - 50) * 0.5}, ${36 - (cinnabarIntensity - 50) * 0.5}, 0.6)`
                      : `rgba(${181 - (50 - cinnabarIntensity) * 2}, ${36 + (50 - cinnabarIntensity) * 2}, ${36 + (50 - cinnabarIntensity) * 4}, 0.6)`,
                  backgroundColor: sealImageUrl
                    ? undefined
                    : cinnabarIntensity > 50
                      ? `rgba(255, 50, 0, ${(cinnabarIntensity - 50) / 500})`
                      : `rgba(0, 100, 255, ${(50 - cinnabarIntensity) / 500})`,
                }}
              >
                {sealImageUrl ? (
                  <img
                    src={sealImageUrl}
                    alt=""
                    className="w-full h-full object-cover grayscale mix-blend-multiply"
                    style={imgFilterStyle}
                  />
                ) : (
                  <span
                    className="writing-vertical font-bold transition-all duration-300 text-stone-300"
                    style={{
                      color:
                        cinnabarIntensity > 50
                          ? `rgba(${181 + (cinnabarIntensity - 50) * 1.4}, ${36 - (cinnabarIntensity - 50) * 0.5}, ${36 - (cinnabarIntensity - 50) * 0.5}, 1)`
                          : `rgba(${181 - (50 - cinnabarIntensity) * 2}, ${36 + (50 - cinnabarIntensity) * 2}, ${36 + (50 - cinnabarIntensity) * 4}, 1)`,
                      fontSize: `${10}px`,
                    }}
                  >
                    印
                  </span>
                )}
              </div>
              <div className="absolute bottom-4 right-4 text-[8px] text-stone-400 leading-tight">
                谨启<br />
                二零二四
              </div>
            </div>
            <p className="mt-6 text-[10px] text-stone-400 tracking-widest">应用于信笺效果</p>
          </div>
        </div>

        <div className="flex flex-col items-center pb-12">
          <button 
            onClick={onFinish}
            className="group flex flex-col items-center gap-4"
          >
            <div className="w-20 h-24 bg-ink-black text-white flex flex-col items-center justify-center transition-transform group-hover:-translate-y-2 active:translate-y-1 shadow-xl">
              <span className="writing-vertical tracking-[0.5em] text-lg py-2 font-bold">保存</span>
            </div>
            <span className="text-[10px] tracking-widest uppercase opacity-40 group-hover:opacity-100 transition-opacity">Save Draft</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [screen, setScreen] = useState<Screen>('login');
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null);
  const [sealImageUrl, setSealImageUrl] = useState<string | null>(null);
  const [userName, setUserName] = useState('雅士');
  const [letters, setLetters] = useState<LetterRow[]>([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const [editorContent, setEditorContent] = useState('');
  const [editorAddressee, setEditorAddressee] = useState('');
  const [draftLetterId, setDraftLetterId] = useState<string | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const accessToken = session?.access_token ?? null;
  const currentUserId = session?.user?.id ?? '';

  const refreshProfile = useCallback(async (uid: string) => {
    const db = getSupabase();
    if (!db) return;
    const { data } = await db.from('profiles').select('display_name').eq('id', uid).maybeSingle();
    if (data?.display_name) setUserName(data.display_name);
  }, []);

  const loadLetters = useCallback(async () => {
    if (!accessToken) return;
    setLettersLoading(true);
    try {
      const { letters: rows } = await apiFetch<{ letters: LetterRow[] }>('/api/letters', accessToken);
      setLetters(rows);
    } catch {
      setLetters([]);
    } finally {
      setLettersLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    const db = getSupabase();
    if (!db) return;
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) void refreshProfile(data.session.user.id);
    });
    const { data: sub } = db.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s?.user) void refreshProfile(s.user.id);
      else setUserName('雅士');
    });
    return () => sub.subscription.unsubscribe();
  }, [refreshProfile]);

  useEffect(() => {
    if (session?.access_token && screen === 'login') {
      setScreen('inbox');
    }
  }, [session, screen]);

  useEffect(() => {
    if (session && (screen === 'inbox' || screen === 'detail')) {
      void loadLetters();
    }
  }, [session, screen, loadLetters]);

  const handleSealImageFromFile = useCallback(async (file: File) => {
    try {
      setSealImageUrl(await readFileAsResizedDataUrl(file, 512));
    } catch {
      /* ignore */
    }
  }, []);

  const openCompose = () => {
    setDraftLetterId(null);
    setEditorContent('');
    setEditorAddressee('');
    setSealImageUrl(null);
    setEditorError(null);
    setScreen('editor');
  };

  const replyLetter = (letter: LetterRow) => {
    setDraftLetterId(null);
    setEditorAddressee(letter.author_name || letter.addressee || '雅士');
    setEditorContent(`\n\n---\n回${letter.author_name || '雅友'}：\n`);
    setScreen('editor');
  };

  const handleSealFinish = () => {
    setScreen('editor');
  };

  const saveDraft = async () => {
    if (!accessToken) {
      setEditorError('登录已失效，请点击「登」重新登录');
      return;
    }
    setEditorSaving(true);
    setEditorError(null);
    try {
      const tag = '赤印';
      const title = editorContent.trim().split(/\n/)[0]?.slice(0, 40) || '新札';
      const sealPayload = { seal_image_url: sealImageUrl };
      if (draftLetterId) {
        await apiFetch(`/api/letters/${draftLetterId}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({
            content: editorContent,
            title,
            tag,
            preview: editorContent.replace(/\s+/g, ' ').trim().slice(0, 120),
            status: 'draft',
            addressee: editorAddressee.trim() || '幽兰居士',
            ...sealPayload,
          }),
        });
      } else {
        const { letter } = await apiFetch<{ letter: LetterRow }>('/api/letters', accessToken, {
          method: 'POST',
          body: JSON.stringify({
            content: editorContent,
            title,
            tag,
            preview: editorContent.replace(/\s+/g, ' ').trim().slice(0, 120),
            status: 'draft',
            addressee: editorAddressee.trim() || '幽兰居士',
            ...sealPayload,
          }),
        });
        setDraftLetterId(letter.id);
      }
      setScreen('inbox');
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setEditorError(
        raw.includes('Failed to fetch') || raw.includes('NetworkError')
          ? '无法连接后端：请在本机同时运行 API（例如 npm run dev:full），并确认 Vite 代理端口与 API_PORT 一致'
          : raw,
      );
      console.error('[saveDraft]', e);
    } finally {
      setEditorSaving(false);
    }
  };

  const sendLetter = async () => {
    if (!accessToken) {
      setEditorError('登录已失效，请点击「登」重新登录');
      return;
    }
    setEditorSaving(true);
    setEditorError(null);
    try {
      if (!editorAddressee.trim()) {
        setEditorError('请先填写收件人雅号，再点击【寄】');
        return;
      }
      const tag = '赤印';
      const title = editorContent.trim().split(/\n/)[0]?.slice(0, 40) || '新札';
      const body = {
        content: editorContent,
        title,
        tag,
        preview: editorContent.replace(/\s+/g, ' ').trim().slice(0, 120),
        status: 'sent' as const,
        addressee: editorAddressee.trim(),
        seal_image_url: sealImageUrl,
      };
      if (draftLetterId) {
        await apiFetch(`/api/letters/${draftLetterId}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      } else {
        await apiFetch<{ letter: LetterRow }>('/api/letters', accessToken, {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      setDraftLetterId(null);
      setEditorContent('');
      setEditorAddressee('');
      setSealImageUrl(null);
      setScreen('inbox');
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setEditorError(
        raw.includes('Failed to fetch') || raw.includes('NetworkError')
          ? '无法连接后端：请在本机同时运行 API（例如 npm run dev:full）'
          : raw,
      );
      console.error('[sendLetter]', e);
    } finally {
      setEditorSaving(false);
    }
  };

  const signOutAndLogin = async () => {
    await getSupabase()?.auth.signOut();
    setScreen('login');
    setLetters([]);
    setSelectedLetter(null);
  };

  const renderScreen = () => {
    if (!accessToken && screen !== 'login' && screen !== 'register' && screen !== 'forgot') {
      return (
        <LoginScreen
          onForgot={() => setScreen('forgot')}
          onRegister={() => setScreen('register')}
          onSuccess={() => setScreen('inbox')}
        />
      );
    }

    switch (screen) {
      case 'login':
        return (
          <LoginScreen
            onForgot={() => setScreen('forgot')}
            onRegister={() => setScreen('register')}
            onSuccess={() => setScreen('inbox')}
          />
        );
      case 'forgot':
        return <ForgotScreen onBack={() => setScreen('login')} />;
      case 'register':
        return (
          <RegisterScreen
            onBack={() => setScreen('login')}
            onRegistered={(name) => {
              setUserName(name);
              setScreen('inbox');
            }}
          />
        );
      case 'inbox':
        return (
          <>
            <Header title="墨香" onLogin={() => void signOutAndLogin()} />
            <InboxScreen
              letters={letters}
              loading={lettersLoading}
              onSelect={(id) => {
                setSelectedLetter(id);
                setScreen('detail');
              }}
              onCompose={openCompose}
            />
          </>
        );
      case 'detail':
        if (!accessToken) return null;
        if (!selectedLetter) {
          return (
            <div className="min-h-screen pt-24 flex flex-col items-center gap-4 paper-texture">
              <p className="text-stone-400 text-sm">未选择书信</p>
              <button type="button" onClick={() => setScreen('inbox')} className="text-xs tracking-widest border px-4 py-2">
                返回书卷
              </button>
            </div>
          );
        }
        return (
          <>
            <Header
              title="墨香"
              onBack={() => setScreen('inbox')}
              onLogin={() => void signOutAndLogin()}
              rightElement={<div className="px-2 py-1 border border-ink-black/20 text-xs font-bold">赤印</div>}
            />
            <DetailScreen
              id={selectedLetter}
              accessToken={accessToken}
              userName={userName}
              currentUserId={currentUserId}
              onBack={() => setScreen('inbox')}
              onRefreshList={() => void loadLetters()}
              onReply={replyLetter}
            />
          </>
        );
      case 'editor':
        return accessToken ? (
          <>
            <Header
              title="挥毫"
              onBack={() => setScreen('inbox')}
              onLogin={() => void signOutAndLogin()}
              rightElement={
                <button
                  type="button"
                  disabled={editorSaving}
                  onClick={() => void sendLetter()}
                  className="bg-seal-red text-white px-6 py-1 font-bold disabled:opacity-50"
                >
                  寄
                </button>
              }
            />
            <EditorScreen
              userName={userName}
              sealImageUrl={sealImageUrl}
              addressee={editorAddressee}
              content={editorContent}
              onContentChange={(v) => {
                setEditorContent(v);
                setEditorError(null);
              }}
              onAddresseeChange={(v) => {
                setEditorAddressee(v);
                setEditorError(null);
              }}
              onNavigateToSealWorkshop={() => setScreen('seal-workshop')}
              onSealImageFromFile={(f) => void handleSealImageFromFile(f)}
              onSaveDraft={() => void saveDraft()}
              saving={editorSaving}
              actionError={editorError}
            />
          </>
        ) : null;
      case 'community':
        return accessToken ? (
          <>
            <Header title="雅玩" onLogin={() => void signOutAndLogin()} />
            <CommunityScreen accessToken={accessToken} />
          </>
        ) : null;
      case 'seal-workshop':
        return (
          <>
            <Header
              title="印章工坊"
              onBack={() => setScreen('inbox')}
              onLogin={() => void signOutAndLogin()}
              rightElement={<History size={20} className="text-ink-grey cursor-pointer" />}
            />
            <SealWorkshopScreen
              sealImageUrl={sealImageUrl}
              onSealImageChange={setSealImageUrl}
              onFinish={handleSealFinish}
            />
          </>
        );
      default:
        return (
          <LoginScreen
            onForgot={() => setScreen('forgot')}
            onRegister={() => setScreen('register')}
            onSuccess={() => setScreen('inbox')}
          />
        );
    }
  };

  if (!getSupabase()) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-paper-white text-ink-black">
        <h1 className="text-3xl font-bold tracking-widest mb-4">墨香</h1>
        <p className="text-stone-600 text-sm max-w-md text-center leading-relaxed mb-6">
          未检测到 <code className="text-xs bg-stone-100 px-1">VITE_SUPABASE_URL</code> 或{' '}
          <code className="text-xs bg-stone-100 px-1">VITE_SUPABASE_ANON_KEY</code>。
          请在项目根目录创建 <code className="text-xs bg-stone-100 px-1">.env.local</code>（参考{' '}
          <code className="text-xs bg-stone-100 px-1">.env.example</code>
          ），填写后<strong className="font-bold">重启</strong>
          <code className="text-xs bg-stone-100 px-1">npm run dev</code> 或{' '}
          <code className="text-xs bg-stone-100 px-1">npm run dev:full</code>。
        </p>
        <p className="text-stone-400 text-xs tracking-widest">Supabase 控制台 → Settings → API 可复制 URL 与 anon public key</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AnimatePresence mode="wait">
        <motion.div
          key={screen}
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
        >
          {renderScreen()}
        </motion.div>
      </AnimatePresence>

      {session &&
        screen !== 'login' &&
        screen !== 'detail' &&
        screen !== 'forgot' &&
        screen !== 'register' && (
          <Navigation
            active={screen}
            onChange={(s) => {
              if (s === 'editor') openCompose();
              else setScreen(s);
            }}
          />
        )}
    </div>
  );
}
