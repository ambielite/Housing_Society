ALTER TABLE website_blog_posts
  ADD COLUMN social_title VARCHAR(180) NOT NULL DEFAULT '',
  ADD COLUMN social_description VARCHAR(320) NOT NULL DEFAULT '';
