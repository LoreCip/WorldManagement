import { ArticleId } from "./core";
import { CategoryKey } from "../components/theme/theme";

export interface ArticleMeta {
  id: ArticleId;
  title: string;
  category: CategoryKey;
}

export interface ArticleItem extends ArticleMeta {
  snippet: string;
  tags: string[];
}

export interface Article extends ArticleMeta {
  content: string;
  tags: string[];
}
