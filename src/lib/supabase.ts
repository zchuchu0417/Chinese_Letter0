import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
let attempted = false;

/**
 * 懒创建客户端：避免在缺少 VITE_ 变量时 createClient 抛错导致整页白屏。
 */
export function getSupabase(): SupabaseClient | null {
  if (attempted) return client;
  attempted = true;

  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

  if (!url || !anon) {
    console.warn(
      '[墨香] 未配置 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY：请在 .env.local 中填写并重启 dev（变量须以 VITE_ 开头）。',
    );
    client = null;
    return null;
  }

  client = createClient(url, anon, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}
