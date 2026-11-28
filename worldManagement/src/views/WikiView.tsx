import React, { useEffect, useRef } from "react";
import { WikiHome } from "../components/wiki/WikiHome";
import { ArticleEditor } from "../components/wiki/ArticleEditor";
import { useWiki } from "../hooks/useWiki";

interface WikiViewProps {
  selectedArticleId?: string | null;
  onSelectArticle?: (id: string | null) => void;
  onNavigateToCharacterSheet?: (sheetId: string) => void;
  onNavigateToMap?: (mapId: string) => void;
}

export const WikiView: React.FC<WikiViewProps> = ({
  selectedArticleId,
  onSelectArticle,
  onNavigateToCharacterSheet,
  onNavigateToMap,
}) => {
  const {
    articles,
    categories,
    allTags,
    saveCategory,
    deleteCategory,
    searchQuery,
    selectedTags,
    setSelectedTags,
    collapsedCategories,
    setCollapsedCategories,
    currentArticle,
    isEditing,
    linkedSheetId,
    linkedMapId,
    setIsEditing,
    setCurrentArticle,
    handleSearch,
    handleSelectArticle,
    handleSave,
    handleNewArticle,
    handleGoHome,
    handleDeleteArticle,
    handleNavigateToTitle,
  } = useWiki();

  const syncedExternalId = useRef<string | null | undefined>(null);

  useEffect(() => {
    if (
      selectedArticleId &&
      selectedArticleId !== syncedExternalId.current &&
      articles.length > 0
    ) {
      handleSelectArticle(selectedArticleId);
      syncedExternalId.current = selectedArticleId;
    }
  }, [selectedArticleId, articles, handleSelectArticle]);

  const onSelectArticleWrapper = (id: string) => {
    handleSelectArticle(id);
    onSelectArticle?.(id);
  };

  // Torna all'indice e dimentica la selezione, cosi rientrando nel tab non si riapre l'articolo.
  const goHome = async () => {
    if (await handleGoHome()) onSelectArticle?.(null);
  };

  return (
    <div style={{ display: "flex", width: "100%", height: "100%" }}>
      {!currentArticle.id && !isEditing ? (
        <WikiHome
          articles={articles}
          categories={categories}
          onSaveCategory={saveCategory}
          onDeleteCategory={deleteCategory}
          searchQuery={searchQuery}
          onSearch={handleSearch}
          selectedTags={selectedTags}
          onSelectedTagsChange={setSelectedTags}
          collapsedCategories={collapsedCategories}
          onCollapsedCategoriesChange={setCollapsedCategories}
          onSelectArticle={onSelectArticleWrapper}
          onNewArticle={handleNewArticle}
        />
      ) : (
        <ArticleEditor
          article={currentArticle}
          categories={categories}
          allTags={allTags}
          isEditing={isEditing}
          linkedSheetId={linkedSheetId}
          linkedMapId={linkedMapId}
          onChange={setCurrentArticle}
          onSave={handleSave}
          onEdit={() => setIsEditing(true)}
          onDelete={handleDeleteArticle}
          onNavigateToTitle={handleNavigateToTitle}
          onNavigateToCharacterSheet={onNavigateToCharacterSheet}
          onNavigateToMap={onNavigateToMap}
          onBack={goHome}
        />
      )}
    </div>
  );
};
