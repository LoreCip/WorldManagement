import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTimeline } from "../hooks/useTimeline";
import { TimelineCanvas } from "../components/timeline/TimelineCanvas";
import { TimelineViewport, clampZoom, findGaps, fitEvents } from "../components/timeline/timeScale";
import { TimelineMinimap } from "../components/timeline/TimelineMinimap";
import { TimelineHeader } from "../components/timeline/TimelineHeader";
import { TimelineEventBalloon } from "../components/timeline/TimelineEventBalloon";
import { TimelineCategoryManager } from "../components/timeline/TimelineCategoryManager";
import { TimelineEraManager } from "../components/timeline/TimelineEraManager";
import { TimelineSavedView } from "../types/timeline";

interface TimelineViewProps {
  onNavigateToArticle?: (articleId: string) => void;
  onNavigateToMap?: (mapId: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  onNavigateToArticle,
  onNavigateToMap,
}) => {
  const areaRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<TimelineViewport>({ center: 0, pixelsPerDay: 2 });
  const [newEventPoint, setNewEventPoint] = useState<{ x: number; y: number } | null>(null);
  const hasFramedOnce = useRef(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showEraManager, setShowEraManager] = useState(false);

  const {
    visibleEvents,
    categories,
    activeCategoryIds,
    toggleCategoryFilter,
    clearCategoryFilters,
    searchQuery,
    setSearchQuery,
    savedViews,
    campaignSettings,
    setCampaignToday,
    eras,
    saveEra,
    deleteEra,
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
  } = useTimeline();

  // L'area della timeline (canvas + balloon) e larga quanto la minimappa.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Vuoti lunghi da comprimere: tra le date di eventi, ere e "oggi".
  const todayValue = campaignSettings.current_date_value;
  const gaps = useMemo(
    () =>
      findGaps([
        ...visibleEvents.flatMap((e) => [e.time_value, e.end_time_value ?? e.time_value]),
        ...eras.flatMap((e) => [e.start_value, e.end_value]),
        ...(todayValue != null ? [todayValue] : []),
      ]),
    [visibleEvents, eras, todayValue],
  );

  const fitAll = () => {
    const fitted = fitEvents(visibleEvents, gaps, size.width);
    if (fitted) setViewport(fitted);
  };
  const zoomBy = (factor: number) =>
    setViewport((v) => ({ ...v, pixelsPerDay: clampZoom(v.pixelsPerDay * factor) }));

  // Al primo caricamento inquadra tutti gli eventi.
  useEffect(() => {
    if (hasFramedOnce.current || size.width === 0) return;
    const fitted = fitEvents(visibleEvents, gaps, size.width);
    if (!fitted) return;
    setViewport(fitted);
    hasFramedOnce.current = true;
  }, [visibleEvents, gaps, size.width]);

  const handleCreateEvent = (value: number, x: number, y: number) => {
    handleNewEvent(value);
    setNewEventPoint({ x, y });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%" }}>
      <TimelineHeader
        onFitAll={fitAll}
        onZoomIn={() => zoomBy(1.4)}
        onZoomOut={() => zoomBy(1 / 1.4)}
        onNewEvent={() => handleCreateEvent(viewport.center, size.width / 2, size.height / 2)}
        categories={categories}
        activeCategoryIds={activeCategoryIds}
        onToggleCategory={toggleCategoryFilter}
        onClearCategoryFilters={clearCategoryFilters}
        onOpenCategoryManager={() => setShowCategoryManager(true)}
        savedViews={savedViews}
        onApplySavedView={(view: TimelineSavedView) =>
          setViewport({ center: view.center_value, pixelsPerDay: clampZoom(view.pixels_per_day) })
        }
        onDeleteSavedView={deleteSavedView}
        onSaveCurrentView={(name) => saveCurrentView(name, viewport.center, viewport.pixelsPerDay)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenEraManager={() => setShowEraManager(true)}
        todayValue={campaignSettings.current_date_value}
        onSetToday={setCampaignToday}
      />

      {/* position:relative — il balloon si ancora dentro questo contenitore */}
      <div ref={areaRef} style={{ flex: 1, minHeight: 0, position: "relative" }}>
        <TimelineCanvas
          events={visibleEvents}
          eras={eras}
          gaps={gaps}
          todayValue={todayValue}
          selectedId={isModalOpen ? currentEvent.id || null : null}
          onSelectEvent={handleSelectEvent}
          onCreateEvent={handleCreateEvent}
          viewport={viewport}
          onViewportChange={setViewport}
          width={size.width}
          height={size.height}
          newEventPoint={newEventPoint}
          renderBalloon={
            isModalOpen
              ? (anchor) => (
                  <TimelineEventBalloon
                    event={currentEvent}
                    anchor={anchor}
                    isEditing={isEditing}
                    categories={categories}
                    onChange={setCurrentEvent}
                    onSave={handleSave}
                    onEdit={() => setIsEditing(true)}
                    onDelete={() => handleDeleteEvent(currentEvent.id)}
                    onClose={closeModal}
                    onNavigateToArticle={onNavigateToArticle}
                    onNavigateToMap={onNavigateToMap}
                  />
                )
              : undefined
          }
        />
      </div>

      <TimelineMinimap
        events={visibleEvents}
        viewport={viewport}
        width={size.width}
        gaps={gaps}
        onJumpTo={(center) => setViewport((v) => ({ ...v, center }))}
        onShowAll={fitAll}
      />

      {showCategoryManager && (
        <TimelineCategoryManager
          categories={categories}
          onSave={saveCategory}
          onDelete={deleteCategory}
          onClose={() => setShowCategoryManager(false)}
        />
      )}

      {showEraManager && (
        <TimelineEraManager
          eras={eras}
          onSave={saveEra}
          onDelete={deleteEra}
          onClose={() => setShowEraManager(false)}
        />
      )}
    </div>
  );
};
