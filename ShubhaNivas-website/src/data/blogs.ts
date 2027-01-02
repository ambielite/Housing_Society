export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  publishedAt?: string;
};

export const blogs: BlogPost[] = [];
