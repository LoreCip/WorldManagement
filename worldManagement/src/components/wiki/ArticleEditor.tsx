import React from "react";
import { Drama, Map as MapIcon } from "lucide-react";
import { Article, WikiCategory } from "../../types/wiki";
import { TagInput } from "./TagInput";
import { MarkdownEditor } from "./MarkdownEditor";
import { MarkdownPreview } from "./MarkdownPreview";
import { ViewHeader } from "../common/ViewHeader";
import { Button } from "../common/Button";
import { colors, fonts, radii, getCategoryColor, getCategoryLabel } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";

interface ArticleEditorProps {
  article: Article;
  categories: WikiCategory[];
  /** Tutti i tag esistenti, dal piu usato: suggerimenti per TagInput. */
  allTags: string[];
  isEditing: boolean;
  linkedSheetId: string | null;
  linkedMapId: string | null;
  onChange: (updated: Article) => void;
  onSave: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onNavigateToTitle?: (title: string) => void;
  onNavigateToCharacterSheet?: (sheetId: string) => void;
  onNavigateToMap?: (mapId: string) => void;
  /** Torna all'indice del compendio. */
  onBack: () => void;
}

// Orchestratore della vista articolo: possiede solo la composizione UI e
// inoltra gli eventi. Il markdown (MarkdownEditor/MarkdownPreview), i tag
// (TagInput) e le entita collegate (linkedSheetId/linkedMapId, calcolate
// in useWiki) sono tutti responsabilita di componenti/hook separati.
export const ArticleEditor: React.FC<ArticleEditorProps> = ({
  article,
  categories,
  allTags,
  isEditing,
  linkedSheetId,
  linkedMapId,
  onChange,
  onSave,
  onEdit,
  onDelete,
  onNavigateToTitle,
  onNavigateToCharacterSheet,
  onNavigateToMap,
  onBack,
}) => {
  const { t } = useLocalization();

  const handleAddTag = (newTag: string) => {
    if (!article.tags.includes(newTag)) onChange({ ...article, tags: [...article.tags, newTag] });
  };
  const handleRemoveTag = (tagToRemove: string) => {
    onChange({ ...article, tags: article.tags.filter((tag) => tag !== tagToRemove) });
  };

  const categoryColor = getCategoryColor(categories, article.category);
  // La categoria corrente resta selezionabile anche se non e (piu) tra quelle caricate.
  const categoryNames = [...new Set([...categories.map((c) => c.name), article.category])];

  // In modifica il "titolo" del ViewHeader e un vero form (input + select
  // categoria); in lettura e semplice testo. ViewHeader accetta un
  // ReactNode qualsiasi in `title`, quindi entrambe le forme si adattano
  // senza bisogno di due componenti diversi.
  const headerTitle = isEditing ? (
    <div style={{ display: "flex", gap: "1rem", flex: 1 }}>
      <input
        type="text"
        value={article.title || ""}
        onChange={(e) => onChange({ ...article, title: e.target.value })}
        placeholder={t("wiki.editor.titlePlaceholder")}
        style={{
          fontFamily: fonts.display,
          fontSize: "1.7rem",
          fontWeight: 600,
          padding: "0.4rem 0.1rem",
          flex: 1,
        }}
        className="underline-input"
      />
      <select
        value={article.category || "Lore"}
        onChange={(e) => onChange({ ...article, category: e.target.value })}
        style={{
          backgroundColor: colors.bgPanelRaised,
          color: colors.textPrimary,
          border: `1px solid ${colors.border}`,
          padding: "0.5rem 0.75rem",
          borderRadius: radii.sm,
          fontFamily: fonts.body,
          fontSize: "0.88rem",
          alignSelf: "center",
          colorScheme: "dark",
        }}
      >
        {categoryNames.map((name) => (
          <option key={name} value={name}>
            {getCategoryLabel(t, name)}
          </option>
        ))}
      </select>
    </div>
  ) : (
    article.title
  );

  const editActions = isEditing ? (
    <>
      <Button variant="primary" onClick={onSave}>
        {t("common.save")}
      </Button>

      {article.id && (
        <Button variant="danger" onClick={onDelete} title={t("wiki.editor.confirmDelete")}>
          {t("common.delete")}
        </Button>
      )}
    </>
  ) : (
    <Button variant="secondary" onClick={onEdit}>
      {t("common.edit")}
    </Button>
  );

  return (
    <main
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
        backgroundColor: colors.bgVoid,
        color: colors.textPrimary,
        fontFamily: fonts.body,
        colorScheme: "dark",
      }}
    >
      <ViewHeader
        title={headerTitle}
        actions={editActions}
        onBack={onBack}
        backLabel={t("wiki.home.back")}
      >
        {/* Il badge categoria e colorato per categoria (rosso/verde/oro...),
            diversamente dal badge fisso oro di ViewHeader: resta qui come
            markup dedicato invece di forzarlo nello slot `badge`. */}
        {!isEditing && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.72rem",
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: categoryColor,
                backgroundColor: `${categoryColor}1f`,
                border: `1px solid ${categoryColor}59`,
                padding: "3px 10px",
                borderRadius: radii.pill,
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  backgroundColor: categoryColor,
                }}
              />
              {getCategoryLabel(t, article.category)}
            </span>

            {linkedSheetId && onNavigateToCharacterSheet && (
              <Button
                variant="secondary"
                size="sm"
                pill
                icon={Drama}
                onClick={() => onNavigateToCharacterSheet(linkedSheetId)}
                style={{
                  backgroundColor: `${colors.gold}1f`,
                  color: colors.gold,
                  borderColor: `${colors.gold}59`,
                }}
              >
                Apri Scheda PG →
              </Button>
            )}

            {linkedMapId && onNavigateToMap && (
              <Button
                variant="secondary"
                size="sm"
                pill
                icon={MapIcon}
                onClick={() => onNavigateToMap(linkedMapId)}
                style={{
                  backgroundColor: `${colors.gold}1f`,
                  color: colors.gold,
                  borderColor: `${colors.gold}59`,
                }}
              >
                {t("wiki.editor.openMapButton")}
              </Button>
            )}
          </div>
        )}
      </ViewHeader>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          padding: "1.6rem 2.5rem 2.25rem",
        }}
      >
        <TagInput
          tags={article.tags || []}
          suggestions={allTags}
          isEditing={isEditing}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
        />

        {isEditing ? (
          <MarkdownEditor
            value={article.content || ""}
            onChange={(content) => onChange({ ...article, content })}
          />
        ) : (
          <MarkdownPreview content={article.content || ""} onNavigateToTitle={onNavigateToTitle} />
        )}
      </div>
    </main>
  );
};
