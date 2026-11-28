import React, { useState, useMemo } from "react";
import { Plus } from "lucide-react";
import { MapItem } from "../../types/map";
import { flattenMapHierarchy } from "../../utils/mapHierarchy";
import { colors, fonts } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { SidebarLayout, SidebarSearch, SidebarEmpty, SidebarItem } from "../common/SidebarLayout";
import { Button } from "../common/Button";
import { CompendiumIcon as MapMarkIcon } from "../common/icons/CompendiumIcon";

interface MapSidebarProps {
  maps: MapItem[];
  currentMapId?: string;
  onSelectMap: (mapId: string) => void;
  onNewMap: () => void;
}

export const MapSidebar: React.FC<MapSidebarProps> = ({
  maps,
  currentMapId,
  onSelectMap,
  onNewMap,
}) => {
  const { t } = useLocalization();
  const [searchQuery, setSearchQuery] = useState("");

  const flatHierarchy = useMemo(() => {
    return flattenMapHierarchy(maps);
  }, [maps]);

  const filteredHierarchy = useMemo(() => {
    if (!searchQuery.trim()) return flatHierarchy;
    const q = searchQuery.toLowerCase();
    return flatHierarchy.filter((item) => item.map.title.toLowerCase().includes(q));
  }, [flatHierarchy, searchQuery]);

  return (
    <SidebarLayout
      icon={<MapMarkIcon />}
      title={t("maps.sidebar.title")}
      subtitle={t("maps.sidebar.subtitle")}
    >
      {/* Pulsante Nuova Mappa */}
      <Button
        variant="primary"
        icon={Plus}
        onClick={onNewMap}
        style={{ width: "100%", letterSpacing: "0.01em", marginBottom: "1.1rem" }}
      >
        {t("maps.form.newMap")}
      </Button>

      <SidebarSearch
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder={t("maps.sidebar.searchPlaceholder")}
      />

      {/* Lista Mappe in Albero Gerarchico */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {filteredHierarchy.length === 0 ? (
          <SidebarEmpty>{t("maps.sidebar.noResults")}</SidebarEmpty>
        ) : (
          filteredHierarchy.map(({ map, level }) => {
            const isSelected = currentMapId === map.id;
            return (
              <SidebarItem
                key={map.id}
                selected={isSelected}
                accent={colors.gold}
                indent={level}
                onClick={() => onSelectMap(map.id)}
              >
                <div
                  style={{
                    fontFamily: fonts.display,
                    fontWeight: 600,
                    fontSize: "1rem",
                    color: isSelected ? colors.gold : colors.textPrimary,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {level > 0 ? "↳ " : ""}
                  {map.title}
                </div>
                <div
                  style={{
                    fontSize: "0.68rem",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: level === 0 ? colors.gold : colors.textFaint,
                    margin: "3px 0 2px",
                    fontWeight: 600,
                  }}
                >
                  {level === 0 ? t("maps.sidebar.mainMap") : t("maps.sidebar.subMap") + ` ${level}`}
                </div>
              </SidebarItem>
            );
          })
        )}
      </div>
    </SidebarLayout>
  );
};
