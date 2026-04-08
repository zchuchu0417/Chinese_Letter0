-- 支持“寄给指定用户 + 收到他人来信 + 回信”
alter table public.letters
  add column if not exists recipient_id uuid references auth.users (id) on delete set null;

create index if not exists letters_recipient_id_idx on public.letters (recipient_id);

-- 重建 RLS：发件人与收件人都可读；仅发件人可创建/删除；双方可更新部分状态（由应用层约束）
drop policy if exists "letters_select_own" on public.letters;
create policy "letters_select_sender_or_recipient"
  on public.letters for select
  using (author_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "letters_insert_own" on public.letters;
create policy "letters_insert_sender"
  on public.letters for insert
  with check (author_id = auth.uid());

drop policy if exists "letters_update_own" on public.letters;
create policy "letters_update_sender_or_recipient"
  on public.letters for update
  using (author_id = auth.uid() or recipient_id = auth.uid());

