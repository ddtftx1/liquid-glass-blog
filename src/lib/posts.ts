import raw from "../generated/posts.json";

export interface PostHistory {
  commits: number;
  first: string;
  last: string;
}

export interface Post {
  slug: string;
  title: string;
  date: string;
  updated?: string;
  summary: string;
  tags: string[];
  html: string;
  plain?: string;
  readingMinutes: number;
  words: number;
  history?: PostHistory;
  /** 署名：空 = 博主 AdroitHare8579；「大肥鱼」= 它写的 */
  author?: string;
  /** 每篇文章都必须有封面：front-matter 的 cover，或构建时生成的 /covers/<slug>.svg */
  cover: string;
  coverAlt?: string;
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
