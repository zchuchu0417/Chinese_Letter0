export type LetterRow = {
  id: string;
  author_id: string;
  recipient_id?: string | null;
  author_name?: string;
  recipient_name?: string;
  title: string;
  preview: string;
  content: string;
  tag: string;
  image_url: string | null;
  seal_image_url?: string | null;
  addressee: string | null;
  status: 'draft' | 'sent' | 'archived';
  is_read: boolean;
  is_starred: boolean;
  created_at: string;
  updated_at: string;
};

export type CommunityCommentRow = {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  likes_count: number;
  created_at: string;
  author: string;
  liked_by_me: boolean;
};

export type CommunityPostRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  body: string;
  author_label: string;
  created_at: string;
};

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new Error('Failed to fetch');
  }
  const data = (await parseJson(res)) as T & { error?: string };
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : res.statusText;
    throw new Error(msg || `请求失败 ${res.status}`);
  }
  return data as T;
}

export function formatLetterTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = Date.now();
  const diff = now - d.getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  const day = Math.floor(h / 24);
  if (day < 7) return `${day} 日前`;
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
