CREATE TABLE website_blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  image_url TEXT,
  author VARCHAR(120) NOT NULL DEFAULT 'ShubhaNivas Team',
  content TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  published_at TIMESTAMPTZ,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX website_blog_posts_publication_idx
  ON website_blog_posts (published_at DESC, updated_at DESC)
  WHERE status = 'published';

CREATE TABLE website_demo_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(10) NOT NULL CHECK (phone ~ '^[0-9]{10}$'),
  society VARCHAR(180) NOT NULL,
  city VARCHAR(120) NOT NULL,
  reason VARCHAR(100) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'New'
    CHECK (status IN ('New', 'Contacted', 'Closed')),
  notes TEXT NOT NULL DEFAULT '',
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX website_demo_enquiries_received_idx
  ON website_demo_enquiries (received_at DESC);
CREATE INDEX website_demo_enquiries_status_idx
  ON website_demo_enquiries (status, received_at DESC);
