import { useState, useEffect, useCallback, useMemo } from "react";
import { invokeSafe, invokeOk } from "../lib/ipc";
import { useLocalization } from "../context/LocalizationContext";
import { useSettings } from "../context/SettingsContext";
import { useConfirmDelete } from "../components/common/ConfirmDialog";
import {
  TimelineEvent,
  TimelineEventListItem,
  TimelineCategory,
  TimelineSavedView,
  CampaignSettings,
  TimelineEra,
  TimePrecision,
} from "../types/timeline";

const emptyEvent = (): TimelineEvent => ({
  id: "",
  title: "",
  description: "",
  time_value: 0,
  end_time_value: null,
  precision: "year",
  article_id: null,
  map_id: null,
  category_id: null,
});

export function useTimeline() {
  const { t } = useLocalization();
  const confirm = useConfirmDelete(); // qui si conferma solo per eliminare
  const defaultPrecision = useSettings().getSetting("timeline_default_precision") as TimePrecision;
  const [events, setEvents] = useState<TimelineEventListItem[]>([]);
  const [categories, setCategories] = useState<TimelineCategory[]>([]);
  const [savedViews, setSavedViews] = useState<TimelineSavedView[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [campaignSettings, setCampaignSettings] = useState<CampaignSettings>({
    current_date_value: null,
  });
  const [eras, setEras] = useState<TimelineEra[]>([]);
  const [activeCategoryIds, setActiveCategoryIds] = useState<Set<string> | null>(null); // null = tutte
  const [currentEvent, setCurrentEvent] = useState<TimelineEvent>(emptyEvent());
  const [isEditing, setIsEditing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Ricaricatori delle liste ([] se la chiamata fallisce). I setter sono
  // stabili, quindi bastano una volta sola.
  const { loadEvents, loadCategories, loadSavedViews, loadEras } = useMemo(() => {
    const load =
      <T>(cmd: string, set: (v: T[]) => void) =>
      async () =>
        set((await invokeSafe<T[]>(cmd)) ?? []);
    return {
      loadEvents: load<TimelineEventListItem>("get_all_timeline_events", setEvents),
      loadCategories: load<TimelineCategory>("get_timeline_categories", setCategories),
      loadSavedViews: load<TimelineSavedView>("get_timeline_views", setSavedViews),
      loadEras: load<TimelineEra>("get_timeline_eras", setEras),
    };
  }, []);

  useEffect(() => {
    loadEvents();
    loadCategories();
    loadSavedViews();
    loadEras();
    invokeSafe<CampaignSettings>("get_campaign_settings").then((res) => {
      if (res) setCampaignSettings(res);
    });
  }, [loadEvents, loadCategories, loadSavedViews, loadEras]);

  const toggleCategoryFilter = useCallback((categoryId: string) => {
    setActiveCategoryIds((prev) => {
      const next = new Set(prev ?? []);
      if (prev?.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next.size === 0 ? null : next;
    });
  }, []);

  const clearCategoryFilters = useCallback(() => setActiveCategoryIds(null), []);

  const handleSelectEvent = useCallback(async (id: string) => {
    const res = await invokeSafe<TimelineEvent>("get_timeline_event_by_id", { id });
    if (res === null) return;
    setCurrentEvent(res);
    setIsEditing(false);
    setIsModalOpen(true);
  }, []);

  const handleNewEvent = useCallback(
    (timeValue: number) => {
      setCurrentEvent({
        ...emptyEvent(),
        precision: defaultPrecision ?? "year",
        time_value: Math.round(timeValue),
      });
      setIsEditing(true);
      setIsModalOpen(true);
    },
    [defaultPrecision],
  );

  const handleSave = useCallback(async () => {
    if (!currentEvent.title.trim()) return;

    const savedId = await invokeSafe<string>("save_timeline_event", { event: currentEvent });
    if (savedId === null) return;

    setIsEditing(false);
    setIsModalOpen(false);
    await loadEvents();
  }, [currentEvent, loadEvents]);

  const handleDeleteEvent = useCallback(
    async (id: string) => {
      if (!id) return;
      if (!(await confirm(t("timeline.hook.deleteEventConfirm")))) return;

      if (!(await invokeOk("delete_timeline_event", { id }))) return;

      setCurrentEvent(emptyEvent());
      setIsEditing(false);
      setIsModalOpen(false);
      await loadEvents();
    },
    [loadEvents, t, confirm],
  );

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setIsEditing(false);
  }, []);

  // --- Categorie ---
  const saveCategory = useCallback(
    async (category: TimelineCategory) => {
      const result = await invokeSafe<string>("save_timeline_category", { category });
      if (result === null) return;
      await loadCategories();
      await loadEvents(); // i marker già disegnati potrebbero cambiare colore/icona
    },
    [loadCategories, loadEvents],
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (!(await confirm(t("timeline.hook.deleteCategoryConfirm")))) return;

      if (!(await invokeOk("delete_timeline_category", { id }))) return;
      await loadCategories();
      await loadEvents();
    },
    [loadCategories, loadEvents, t, confirm],
  );

  // --- Viste salvate ---
  const saveCurrentView = useCallback(
    async (name: string, centerValue: number, pixelsPerDay: number) => {
      const result = await invokeSafe<string>("save_timeline_view", {
        view: { id: "", name, center_value: Math.round(centerValue), pixels_per_day: pixelsPerDay },
      });
      if (result === null) return;
      await loadSavedViews();
    },
    [loadSavedViews],
  );

  const deleteSavedView = useCallback(
    async (id: string) => {
      if (!(await invokeOk("delete_timeline_view", { id }))) return;
      await loadSavedViews();
    },
    [loadSavedViews],
  );

  // Combina filtro categoria + ricerca testuale.
  const visibleEvents = useMemo(() => {
    return events
      .filter((e) => !activeCategoryIds || (e.category_id && activeCategoryIds.has(e.category_id)))
      .filter((e) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.trim().toLowerCase();
        return e.title.toLowerCase().includes(q);
      });
  }, [events, activeCategoryIds, searchQuery]);

  // --- Ere / campagna ---
  const setCampaignToday = useCallback(async (timeValue: number | null) => {
    if (!(await invokeOk("save_campaign_settings", { currentDateValue: timeValue }))) return;
    setCampaignSettings({ current_date_value: timeValue });
  }, []);

  const saveEra = useCallback(
    async (era: TimelineEra) => {
      const result = await invokeSafe<string>("save_timeline_era", { era });
      if (result === null) return;
      await loadEras();
    },
    [loadEras],
  );

  const deleteEra = useCallback(
    async (id: string) => {
      if (!(await confirm(t("timeline.hook.deleteEraConfirm")))) return;

      if (!(await invokeOk("delete_timeline_era", { id }))) return;
      await loadEras();
    },
    [loadEras, t, confirm],
  );

  return {
    visibleEvents,
    categories,
    activeCategoryIds,
    toggleCategoryFilter,
    clearCategoryFilters,
    savedViews,
    currentEvent,
    isEditing,
    isModalOpen,
    setIsEditing,
    setCurrentEvent,
    handleSelectEvent,
    handleNewEvent,
    handleSave,
    handleDeleteEvent,
    closeModal,
    saveCategory,
    deleteCategory,
    saveCurrentView,
    deleteSavedView,
    searchQuery,
    setSearchQuery,
    campaignSettings,
    setCampaignToday,
    eras,
    saveEra,
    deleteEra,
  };
}
