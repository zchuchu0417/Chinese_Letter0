-- 墨香：书信 / 雅玩 评论 — 在 Supabase SQL Editor 中执行本文件，或使用 CLI migrate

-- 用户公开资料（雅号）
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '雅士',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 雅玩评论区需展示他人雅号，登录用户可读所有 profiles.display_name
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- 书信
create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '无题',
  preview text not null default '',
  content text not null default '',
  tag text not null default '赤印',
  image_url text,
  seal_image_url text,
  addressee text default '幽兰居士',
  status text not null default 'draft' check (status in ('draft', 'sent', 'archived')),
  is_read boolean not null default false,
  is_starred boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists letters_author_id_idx on public.letters (author_id);
create index if not exists letters_status_idx on public.letters (author_id, status);

alter table public.letters enable row level security;

create policy "letters_select_own"
  on public.letters for select
  using (author_id = auth.uid());

create policy "letters_insert_own"
  on public.letters for insert
  with check (author_id = auth.uid());

create policy "letters_update_own"
  on public.letters for update
  using (author_id = auth.uid());

create policy "letters_delete_own"
  on public.letters for delete
  using (author_id = auth.uid());

-- 雅玩：固定一篇共赏帖（可改文案）
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text,
  body text not null,
  author_label text not null default '云中寄',
  created_at timestamptz not null default now()
);

alter table public.community_posts enable row level security;

create policy "community_posts_select_auth"
  on public.community_posts for select
  to authenticated
  using (true);

-- 评论（含回复：parent_id 指向同级评论）
create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  parent_id uuid references public.community_comments (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists community_comments_post_idx on public.community_comments (post_id);

alter table public.community_comments enable row level security;

create policy "community_comments_select_auth"
  on public.community_comments for select
  to authenticated
  using (true);

create policy "community_comments_insert_auth"
  on public.community_comments for insert
  to authenticated
  with check (author_id = auth.uid());

-- 点赞（每人每条评论一次）
create table if not exists public.community_comment_likes (
  user_id uuid not null references auth.users (id) on delete cascade,
  comment_id uuid not null references public.community_comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comment_id)
);

alter table public.community_comment_likes enable row level security;

create policy "ccl_select_own"
  on public.community_comment_likes for select
  to authenticated
  using (user_id = auth.uid());

create policy "ccl_insert_own"
  on public.community_comment_likes for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "ccl_delete_own"
  on public.community_comment_likes for delete
  to authenticated
  using (user_id = auth.uid());

create or replace function public.bump_comment_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_comments
    set likes_count = likes_count + 1
    where id = new.comment_id;
  elsif tg_op = 'DELETE' then
    update public.community_comments
    set likes_count = greatest(0, likes_count - 1)
    where id = old.comment_id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_comment_likes_ins on public.community_comment_likes;
create trigger trg_comment_likes_ins
  after insert on public.community_comment_likes
  for each row execute function public.bump_comment_likes_count();

drop trigger if exists trg_comment_likes_del on public.community_comment_likes;
create trigger trg_comment_likes_del
  after delete on public.community_comment_likes
  for each row execute function public.bump_comment_likes_count();

-- 新用户自动建 profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', '雅士')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 默认雅玩帖子（固定 ID 供前后端约定）
insert into public.community_posts (id, slug, title, subtitle, body, author_label)
values (
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'featured',
  '致知行学社诸友',
  '其一 · 远山',
  '近闻江南春雨如酥，想必诸君已于西湖畔赏梅。恨不能同往。唯以此书代笔，愿清风明月常伴左右。',
  '云中寄'
)
on conflict (id) do nothing;

-- updated_at 自动更新
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists letters_updated_at on public.letters;
create trigger letters_updated_at
  before update on public.letters
  for each row execute function public.set_updated_at();
