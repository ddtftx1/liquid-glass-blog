import raw from "../generated/posts.json";

export interface Post {
  slug: string;
  title: string;
  date: string;
  updated?: string;
  summary: string;
  tags: string[];
  html: string;
  readingMinutes: number;
  words: number;
}

export interface PostsData {
  posts: Post[];
  tags: string[];
}

const data = raw as unknown as PostsData;

/** 按日期倒序（构建脚本已排好，这里再兜一次底） */
export const posts: Post[] = [...(data.posts ?? [])].sort((a, b) => b.date.localeCompare(a.date));

export function postUrl(slug: string): string {
  return `/post.html?slug=${encodeURIComponent(slug)}`;
}
