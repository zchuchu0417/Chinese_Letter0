-- 书信落款印章图（可为 data URL 或外链）
alter table public.letters add column if not exists seal_image_url text;
