import React from "react";
import { ArticleItem } from "../../types/wiki";
import { colors, fonts, getCategoryColor, getCategoryLabel } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { SidebarLayout, SidebarSearch, SidebarEmpty, SidebarItem } from "../common/SidebarLayout";
import { Button } from "../common/Button";
import { CompendiumIcon } from "../common/icons/CompendiumIcon";

interface SidebarProps {
  articles: ArticleItem[];
  searchQuery: string;
  selectedId: string;
  onSearch: (query: string) => void;
  onSelectArticle: (id: string) => void;
  onNewArticle: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  articles,
  searchQuery,
  selectedId,
  onSearch,
  onSelectArticle,
  onNewArticle,
}) => {
  const { t } = useLocalization();

  return (
    <SidebarLayout
      icon={<CompendiumIcon />}
      title={t("wiki.sidebar.title")}
      subtitle={t("wiki.sidebar.subtitle")}
    >
      <Button
        variant="primary"
        onClick={onNewArticle}
        style={{
          width: "100%",
          letterSpacing: "0.01em",
          marginBottom: "1.1rem",
        }}
      >
        {t("wiki.sidebar.newWiki")}
      </Button>

      <SidebarSearch
        value={searchQuery}
        onChange={onSearch}
        placeholder={t("wiki.sidebar.searchPlaceholder")}
      />

      <div style={{ flex: 1, overflowY: "auto" }}>
        {articles.length === 0 ? (
          <SidebarEmpty>{t("wiki.sidebar.noResults")}</SidebarEmpty>
        ) : (
          articles.map((item) => {
            const isSelected = selectedId === item.id;
            const catColor = getCategoryColor(item.category);
            return (
              <SidebarItem
                key={item.id}
                selected={isSelected}
                accent={catColor}
                onClick={() => onSelectArticle(item.id)}
              >
                <div
                  style={{
                    fontFamily: fonts.display,
                    fontWeight: 600,
                    fontSize: "1rem",
                    color: colors.textPrimary,
                  }}
                >
                  {item.title}
                </div>
                <div
                  style={{
                    fontSize: "0.68rem",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: catColor,
                    margin: "3px 0 4px",
                    fontWeight: 600,
                  }}
                >
                  {getCategoryLabel(t, item.category)}
                </div>
                <div
                  style={{
                    fontSize: "0.8rem",
                    color: colors.textSecondary,
                    lineHeight: 1.4,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                  dangerouslySetInnerHTML={{ __html: item.snippet || t("wiki.sidebar.noSnippet") }}
                />
              </SidebarItem>
            );
          })
        )}
      </div>
    </SidebarLayout>
  );
};
