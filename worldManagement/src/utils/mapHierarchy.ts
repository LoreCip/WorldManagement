import { MapItem } from "../types/map";

const isRoot = (m: MapItem) => !m.parent_map_id?.trim();

export const getTopLevelMap = (maps: MapItem[]): MapItem | null =>
  maps.find(isRoot) ?? maps[0] ?? null;

/** Mappe in ordine ad albero (genitore prima dei figli), con livello di annidamento. */
export const flattenMapHierarchy = (
  maps: MapItem[],
  parentId: string | null = null,
  level = 0,
): { map: MapItem; level: number }[] =>
  maps
    .filter((m) => (parentId === null ? isRoot(m) : m.parent_map_id === parentId))
    .flatMap((map) => [{ map, level }, ...flattenMapHierarchy(maps, map.id, level + 1)]);
