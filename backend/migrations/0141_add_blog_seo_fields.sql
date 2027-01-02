ALTER TABLE website_blog_posts
  ADD COLUMN slug VARCHAR(220),
  ADD COLUMN seo_title VARCHAR(180),
  ADD COLUMN meta_description VARCHAR(320);

UPDATE website_blog_posts
SET slug = COALESCE(
      NULLIF(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), ''),
      'article'
    ) || '-' || substring(id::text from 1 for 8),
    seo_title = title,
    meta_description = left(regexp_replace(content, '\s+', ' ', 'g'), 160);

ALTER TABLE website_blog_posts
  ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX website_blog_posts_slug_unique_idx
  ON website_blog_posts (slug);
