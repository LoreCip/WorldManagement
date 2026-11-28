import React, { useMemo } from "react";
import { ArticleItem } from "../../types/wiki";
import {
  colors,
  fonts,
  radii,
  categories,
  getCategoryColor,
  getCategoryLabel,
} from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { ViewHeader } from "../common/ViewHeader";
import { SidebarSearch, SidebarEmpty } from "../common/SidebarLayout";
import { Button } from "../common/Button";
import { CompendiumIcon } from "../common/icons/CompendiumIcon";

interface WikiHomeProps {
  articles: ArticleItem[];
  searchQuery: string;
  onSearch: (query: string) => void;
  selectedTags: string[];
  onSelectedTagsChange: (tags: string[]) => void;
  collapsedCategories: string[];
  onCollapsedCategoriesChange: (categories: string[]) => void;
  onSelectArticle: (id: string) => void;
  onNewArticle: () => void;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

// Prima le categorie predefinite nel loro ordine, poi quelle personalizzate in ordine alfabetico.
const KNOWN_CATEGORIES = Object.keys(categories);
const categoryRank = (c: string) => {
  const i = KNOWN_CATEGORIES.indexOf(c);
  return i === -1 ? KNOWN_CATEGORIES.length : i;
};

// Indice del compendio: ricerca testuale, filtro per tag (un articolo deve
// averli tutti) e articoli raggruppati per categoria, in ordine alfabetico.
export const WikiHome: React.FC<WikiHomeProps> = ({
  articles,
  searchQuery,
  onSearch,
  selectedTags,
  onSelectedTagsChange,
  collapsedCategories,
  onCollapsedCategoriesChange,
  onSelectArticle,
  onNewArticle,
}) => {
  const { t } = useLocalization();

  // Tag presenti negli articoli trovati dalla ricerca, con quanti articoli li usano.
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    articles.forEach((a) => a.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)));
    return [...counts].sort(([a], [b]) => byName(a, b));
  }, [articles]);

  const groups = useMemo(() => {
    const filtered = articles.filter((a) => selectedTags.every((tag) => a.tags.includes(tag)));
    const byCategory = new Map<string, ArticleItem[]>();
    [...filtered]
      .sort((a, b) => byName(a.title, b.title))
      .forEach((a) => byCategory.set(a.category, [...(byCategory.get(a.category) ?? []), a]));
    return [...byCategory].sort(([a], [b]) => categoryRank(a) - categoryRank(b) || byName(a, b));
  }, [articles, selectedTags]);

  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  return (
    <main
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        backgroundColor: colors.bgVoid,
        color: colors.textPrimary,
        fontFamily: fonts.body,
      }}
    >
      <ViewHeader
        icon={<CompendiumIcon />}
        title={t("wiki.home.title")}
        actions={
          <Button variant="primary" onClick={onNewArticle}>
            {t("wiki.home.newWiki")}
          </Button>
        }
      />

      <div style={{ flex: 1, overflowY: "auto", padding: "1.6rem 2.5rem 2.25rem" }}>
        <div style={{ maxWidth: "860px", margin: "0 auto" }}>
          <SidebarSearch
            value={searchQuery}
            onChange={onSearch}
            placeholder={t("wiki.home.searchPlaceholder")}
          />

          {tagCounts.length > 0 && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "0.4rem",
                marginBottom: "1.4rem",
              }}
            >
              {tagCounts.map(([tag, count]) => (
                <Button
                  key={tag}
                  variant="ghost"
                  size="sm"
                  pill
                  active={selectedTags.includes(tag)}
                  onClick={() => onSelectedTagsChange(toggle(selectedTags, tag))}
                >
                  #{tag} <span style={{ color: colors.textFaint }}>{count}</span>
                </Button>
              ))}
              {selectedTags.length > 0 && (
                <Button variant="secondary" size="sm" pill onClick={() => onSelectedTagsChange([])}>
                  {t("wiki.home.clearTags")}
                </Button>
              )}
            </div>
          )}

          {groups.length === 0 ? (
            <SidebarEmpty>
              {articles.length === 0 && !searchQuery
                ? t("wiki.home.empty")
                : t("wiki.home.noResults")}
            </SidebarEmpty>
          ) : (
            groups.map(([category, items]) => {
              const color = getCategoryColor(category);
              return (
                <details
                  key={category}
                  open={!collapsedCategories.includes(category)}
                  onToggle={(e) => {
                    const isOpen = e.currentTarget.open;
                    if (isOpen === collapsedCategories.includes(category)) {
                      onCollapsedCategoriesChange(toggle(collapsedCategories, category));
                    }
                  }}
                  style={{ marginBottom: "1rem" }}
                >
                  <summary
                    style={{
                      cursor: "pointer",
                      padding: "0.4rem 0",
                      borderBottom: `1px solid ${colors.borderSubtle}`,
                      fontFamily: fonts.display,
                      fontSize: "1.15rem",
                      fontWeight: 600,
                      color,
                    }}
                  >
                    {getCategoryLabel(t, category)}{" "}
                    <span style={{ fontSize: "0.85rem", color: colors.textFaint }}>
                      ({items.length})
                    </span>
                  </summary>

                  {items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => onSelectArticle(item.id)}
                      className="hover-row"
                      style={{
                        padding: "0.55rem 0.75rem",
                        borderRadius: radii.sm,
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem" }}>
                        <span
                          style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: "1rem" }}
                        >
                          {item.title}
                        </span>
                        {item.tags.length > 0 && (
                          <span style={{ fontSize: "0.72rem", color: colors.textFaint }}>
                            {item.tags.map((tag) => `#${tag}`).join(" ")}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: "0.8rem",
                          color: colors.textSecondary,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                        dangerouslySetInnerHTML={{
                          __html: item.snippet || t("wiki.home.noSnippet"),
                        }}
                      />
                    </div>
                  ))}
                </details>
              );
            })
          )}
        </div>
      </div>
    </main>
  );
};
