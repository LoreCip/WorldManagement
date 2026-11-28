import { ArticleId } from "./core";

export interface ArticleMeta {
  id: ArticleId;
  title: string;
  /** Nome di una WikiCategory. */
  category: string;
}

export interface WikiCategory {
  name: string;
  /** #rrggbb */
  color: string;
  /** Articoli che la usano: eliminabile solo se 0. */
  count: number;
}

export interface ArticleItem extends ArticleMeta {
  snippet: string;
  tags: string[];
}

export interface Article extends ArticleMeta {
  content: string;
  tags: string[];
}
