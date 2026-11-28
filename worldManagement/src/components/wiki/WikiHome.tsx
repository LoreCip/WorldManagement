import React, { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { ArticleItem, WikiCategory } from "../../types/wiki";
import { colors, fonts, radii, getCategoryColor, getCategoryLabel } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { ViewHeader } from "../common/ViewHeader";
import { SidebarSearch, SidebarEmpty } from "../common/SidebarLayout";
import { Button } from "../common/Button";
import { CompendiumIcon } from "../common/icons/CompendiumIcon";
import { WikiCategoryManager } from "./WikiCategoryManager";

interface WikiHomeProps {
  articles: ArticleItem[];
  categories: WikiCategory[];
  onSaveCategory: (name: string, color: string) => void;
  onDeleteCategory: (name: string) => void;
  searchQuery: string;
  onSearch: (query: string) => void;
  selectedTags: string[];
  onSelectedTagsChange: (tags: string[]) => void;
  collapsedCategories: string[];
  onCollapsedCategoriesChange: (categories: string[]) => void;
  onSelectArticle: (id: string) => void;
  onNewArticle: () => void;
}

// Tag mostrati senza filtro: oltre si cerca col campo "Filtra tag".
const TAG_LIMIT = 12;

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

// Indice del compendio: ricerca testuale, filtro per tag (un articolo deve
// averli tutti) e articoli raggruppati per categoria, in ordine alfabetico.
export const WikiHome: React.FC<WikiHomeProps> = ({
  articles,
  categories,
  onSaveCategory,
  onDeleteCategory,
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
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [tagFilter, setTagFilter] = useState("");

  // Tag presenti negli articoli trovati dalla ricerca, con quanti articoli li usano.
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    articles.forEach((a) => a.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)));
    return counts;
  }, [articles]);

  // Chip visibili: i tag selezionati sempre (anche se la ricerca li ha esclusi, cosi
  // si possono togliere), poi i piu usati tra quelli che corrispondono al filtro.
  const q = tagFilter.trim().toLowerCase();
  const matching = [...tagCounts]
    .filter(([tag]) => !selectedTags.includes(tag) && tag.includes(q))
    .sort(([a, ca], [b, cb]) => cb - ca || byName(a, b));
  const visibleTags: [string, number][] = [
    ...selectedTags.map((tag): [string, number] => [tag, tagCounts.get(tag) ?? 0]),
    ...matching.slice(0, TAG_LIMIT),
  ];
  const hiddenTagCount = matching.length - Math.min(matching.length, TAG_LIMIT);

  const groups = useMemo(() => {
    const filtered = articles.filter((a) => selectedTags.every((tag) => a.tags.includes(tag)));
    const byCategory = new Map<string, ArticleItem[]>();
    [...filtered]
      .sort((a, b) => byName(a.title, b.title))
      .forEach((a) => byCategory.set(a.category, [...(byCategory.get(a.category) ?? []), a]));
    return [...byCategory].sort(([a], [b]) =>
      byName(getCategoryLabel(t, a), getCategoryLabel(t, b)),
    );
  }, [articles, selectedTags, t]);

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
          <>
            <Button variant="secondary" onClick={() => setShowCategoryManager(true)}>
              {t("wiki.home.manageCategories")}
            </Button>
            <Button variant="primary" onClick={onNewArticle}>
              {t("wiki.home.newWiki")}
            </Button>
          </>
        }
      />

      <div style={{ flex: 1, overflowY: "auto", padding: "1.6rem 2.5rem 2.25rem" }}>
        <div style={{ maxWidth: "860px", margin: "0 auto" }}>
          <SidebarSearch
            value={searchQuery}
            onChange={onSearch}
            placeholder={t("wiki.home.searchPlaceholder")}
          />

          {(tagCounts.size > 0 || selectedTags.length > 0) && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "0.4rem",
                marginBottom: "1.4rem",
              }}
            >
              {tagCounts.size > TAG_LIMIT && (
                <input
                  type="text"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  placeholder={t("wiki.home.filterTags")}
                  className="underline-input"
                  style={{ width: "9rem", padding: "0.25rem 0.2rem", fontSize: "0.8rem" }}
                />
              )}
              {visibleTags.map(([tag, count]) => (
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
              {hiddenTagCount > 0 && (
                <span style={{ fontSize: "0.78rem", color: colors.textFaint }}>
                  {t("wiki.home.moreTags", { count: hiddenTagCount })}
                </span>
              )}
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
              const color = getCategoryColor(categories, category);
              const isOpen = !collapsedCategories.includes(category);
              return (
                <section key={category} style={{ marginBottom: "1rem" }}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      onCollapsedCategoriesChange(toggle(collapsedCategories, category))
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      width: "100%",
                      padding: "0.4rem 0",
                      background: "none",
                      border: "none",
                      borderBottom: `1px solid ${colors.borderSubtle}`,
                      borderRadius: 0,
                      justifyContent: "flex-start",
                      fontFamily: fonts.display,
                      fontSize: "1.15rem",
                      fontWeight: 600,
                      color,
                    }}
                  >
                    <ChevronRight
                      size={16}
                      className="collapsible-chevron"
                      style={{ transform: isOpen ? "rotate(90deg)" : "none" }}
                    />
                    {getCategoryLabel(t, category)}
                    <span style={{ fontSize: "0.85rem", color: colors.textFaint }}>
                      ({items.length})
                    </span>
                  </button>

                  <div className={isOpen ? "collapsible" : "collapsible closed"} inert={!isOpen}>
                    <div>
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
                              style={{
                                fontFamily: fonts.display,
                                fontWeight: 600,
                                fontSize: "1rem",
                              }}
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
                    </div>
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>

      {showCategoryManager && (
        <WikiCategoryManager
          categories={categories}
          onSave={onSaveCategory}
          onDelete={onDeleteCategory}
          onClose={() => setShowCategoryManager(false)}
        />
      )}
    </main>
  );
};
