import { useCallback, useEffect, useRef, useState } from "react";
import { invokeSafe, invokeOk } from "../lib/ipc";
import { useLocalization } from "../context/LocalizationContext";
import { useConfirm, useConfirmDelete } from "../components/common/ConfirmDialog";
import { useSettings } from "../context/SettingsContext";
import { Article, ArticleItem, WikiCategory } from "../types/wiki";

const EMPTY_ARTICLE: Article = { id: "", title: "", content: "", category: "Lore", tags: [] };

export function useWiki() {
  const { t } = useLocalization();
  const confirm = useConfirm();
  const confirmDelete = useConfirmDelete();
  const { getSetting } = useSettings();
  const defaultCategory = getSetting("default_wiki_category") || EMPTY_ARTICLE.category;
  const includeContent = getSetting("general_search_include_content") !== false;
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [categories, setCategories] = useState<WikiCategory[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  // Stato della home (filtro tag, categorie chiuse): sopravvive all'apertura di un articolo.
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [collapsedCategories, setCollapsedCategories] = useState<string[]>([]);
  const [currentArticle, setCurrentArticle] = useState<Article>(EMPTY_ARTICLE);
  const [isEditing, setIsEditing] = useState(false);
  const [linkedSheetId, setLinkedSheetId] = useState<string | null>(null);
  const [linkedMapId, setLinkedMapId] = useState<string | null>(null);

  // Snapshot dell'ultima versione caricata/salvata: confrontandolo con
  // currentArticle sappiamo se ci sono modifiche non salvate prima di
  // scartarle (cambio articolo, "nuovo articolo", chiusura finestra).
  const savedSnapshotRef = useRef<string>(JSON.stringify(EMPTY_ARTICLE));
  const isDirty = isEditing && JSON.stringify(currentArticle) !== savedSnapshotRef.current;

  // Mostra `article` nell'editor e lo marca come versione salvata.
  const loadIntoEditor = useCallback((article: Article, editing: boolean) => {
    setCurrentArticle(article);
    savedSnapshotRef.current = JSON.stringify(article);
    setIsEditing(editing);
  }, []);

  const confirmDiscardChanges = useCallback(async () => {
    if (!isDirty) return true;
    return confirm(t("wiki.hook.unsavedChangesConfirm"));
  }, [isDirty, confirm, t]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const loadArticles = useCallback(async () => {
    const res = await invokeSafe<ArticleItem[]>("get_all_articles");
    setArticles(res ?? []);
  }, []);

  // I conteggi per categoria cambiano con gli articoli: si ricaricano insieme.
  // Anche i tag esistenti (suggerimenti dell'editor) cambiano solo salvando/eliminando.
  const loadCategories = useCallback(async () => {
    const [cats, tags] = await Promise.all([
      invokeSafe<WikiCategory[]>("get_wiki_categories"),
      invokeSafe<string[]>("get_all_tags"),
    ]);
    setCategories(cats ?? []);
    setAllTags(tags ?? []);
  }, []);

  useEffect(() => {
    loadArticles();
    loadCategories();
  }, [loadArticles, loadCategories]);

  const saveCategory = useCallback(
    async (name: string, color: string) => {
      if (await invokeOk("save_wiki_category", { name, color })) await loadCategories();
    },
    [loadCategories],
  );

  const deleteCategory = useCallback(
    async (name: string) => {
      if (await invokeOk("delete_wiki_category", { name })) await loadCategories();
    },
    [loadCategories],
  );

  useEffect(() => {
    if (!currentArticle.id) {
      setLinkedSheetId(null);
      setLinkedMapId(null);
      return;
    }

    let cancelled = false;
    (async () => {
      const [sheetId, mapId] = await Promise.all([
        invokeSafe<string | null>("get_character_sheet_id_by_article", {
          articleId: currentArticle.id,
        }),
        invokeSafe<string | null>("get_map_id_by_article", { articleId: currentArticle.id }),
      ]);
      if (!cancelled) {
        setLinkedSheetId(sheetId ?? null);
        setLinkedMapId(mapId ?? null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentArticle.id]);

  const handleSearch = useCallback(
    async (query: string) => {
      setSearchQuery(query);
      if (query.trim().length === 0) {
        await loadArticles();
        return;
      }
      const res = await invokeSafe<ArticleItem[]>("search_wiki", { query, includeContent });
      if (res) setArticles(res);
    },
    [loadArticles, includeContent],
  );

  const handleSelectArticle = useCallback(
    async (id: string) => {
      if (!(await confirmDiscardChanges())) return;

      const res = await invokeSafe<Article>("get_article_by_id", { id });
      if (res) {
        loadIntoEditor(res, false);
      }
    },
    [confirmDiscardChanges, loadIntoEditor],
  );

  const handleSave = useCallback(async () => {
    if (!currentArticle.title.trim()) return;

    const savedId = await invokeSafe<string>("save_article", { article: currentArticle });
    if (savedId === null) return;

    const saved = { ...currentArticle, id: savedId };
    loadIntoEditor(saved, false);
    await Promise.all([loadArticles(), loadCategories()]);
  }, [currentArticle, loadArticles, loadCategories, loadIntoEditor]);

  const handleNewArticle = useCallback(async () => {
    if (!(await confirmDiscardChanges())) return;

    loadIntoEditor({ ...EMPTY_ARTICLE, category: defaultCategory }, true);
  }, [confirmDiscardChanges, loadIntoEditor, defaultCategory]);

  const handleGoHome = useCallback(async () => {
    if (!(await confirmDiscardChanges())) return false;
    loadIntoEditor(EMPTY_ARTICLE, false);
    return true;
  }, [confirmDiscardChanges, loadIntoEditor]);

  const handleDeleteArticle = useCallback(async () => {
    if (!currentArticle.id) return;

    const confirmed = await confirmDelete(t("wiki.hook.deleteArticleConfirm"));
    if (!confirmed) return;

    if (!(await invokeOk("delete_article", { id: currentArticle.id }))) return;

    loadIntoEditor(EMPTY_ARTICLE, false);
    await Promise.all([loadArticles(), loadCategories()]);
  }, [currentArticle.id, loadArticles, loadCategories, t, confirmDelete, loadIntoEditor]);

  const handleNavigateToTitle = useCallback(
    async (title: string) => {
      const cleanTitle = title.trim().toLowerCase();

      // 1. Cerca prima tra gli articoli gia caricati in memoria
      let target = articles.find((a) => a.title.trim().toLowerCase() === cleanTitle);

      if (!target) {
        const allArticles = await invokeSafe<ArticleItem[]>("get_all_articles");
        target = allArticles?.find((a) => a.title.trim().toLowerCase() === cleanTitle);
      }

      if (target) {
        await handleSelectArticle(target.id);
        return;
      }

      const createNew = await confirm(t("wiki.hook.createFromTitleConfirm", { title }));
      if (!createNew) return;

      if (!(await confirmDiscardChanges())) return;

      const draft: Article = {
        id: "",
        title,
        content: `# ${title}\n\nScrivi qui la descrizione di ${title}...`,
        category: defaultCategory,
        tags: [],
      };
      loadIntoEditor(draft, true);
    },
    [
      articles,
      handleSelectArticle,
      t,
      confirm,
      confirmDiscardChanges,
      loadIntoEditor,
      defaultCategory,
    ],
  );

  return {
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
  };
}
