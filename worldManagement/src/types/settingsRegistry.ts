export type SettingType = "boolean" | "select" | "text" | "number" | "color";

// Definizione di un'impostazione. Etichette, descrizioni e opzioni vengono
// tradotte in UI da settings.registry.<key>.{label,description,options.<opt>}.
export interface SettingDefinition {
  key: string; // chiave univoca, usata anche come chiave nel DB
  categoryKey: string; // raggruppamento nella UI (chiave di traduzione)
  type: SettingType;
  defaultValue: boolean | number | string;
  optionKeys?: readonly string[]; // solo per type: "select"
  min?: number; // solo per type: "number"
  max?: number;
}

export const settingsRegistry = [
  {
    key: "confirm_before_delete",
    categoryKey: "settings.categories.general",
    type: "boolean",
    defaultValue: true,
  },
  {
    key: "default_wiki_category",
    categoryKey: "settings.categories.wiki",
    type: "select",
    defaultValue: "Lore",
    optionKeys: ["Lore", "Personaggio", "Luogo", "Fazione"],
  },
  {
    key: "general_search_case_sensitive",
    categoryKey: "settings.categories.wiki",
    type: "boolean",
    defaultValue: false,
  },
  {
    key: "general_search_fuzzy",
    categoryKey: "settings.categories.wiki",
    type: "boolean",
    defaultValue: false,
  },
  {
    key: "general_search_include_content",
    categoryKey: "settings.categories.wiki",
    type: "boolean",
    defaultValue: true,
  },
  {
    key: "timeline_default_precision",
    categoryKey: "settings.categories.timeline",
    type: "select",
    defaultValue: "year",
    optionKeys: ["year", "month", "day"],
  },
  {
    key: "timeline_days_per_month",
    categoryKey: "settings.categories.timeline",
    type: "number",
    defaultValue: 30,
    min: 1,
    max: 100,
  },
  {
    key: "timeline_days_per_year",
    categoryKey: "settings.categories.timeline",
    type: "number",
    defaultValue: 360,
    min: 1,
    max: 40000,
  },
  {
    key: "timeline_start_year",
    categoryKey: "settings.categories.timeline",
    type: "number",
    defaultValue: 0,
  },
  {
    key: "timeline_end_year",
    categoryKey: "settings.categories.timeline",
    type: "number",
    defaultValue: 1000,
  },
  {
    key: "timeline_category_default_icon",
    categoryKey: "settings.categories.timeline",
    type: "text",
    defaultValue: "📌",
  },
  {
    key: "timeline_category_default_color",
    categoryKey: "settings.categories.timeline",
    type: "color",
    defaultValue: "#c9a15a",
  },
  {
    key: "maps_default_width",
    categoryKey: "settings.categories.maps",
    type: "number",
    defaultValue: 1920,
    min: 1,
    max: 8192,
  },
  {
    key: "maps_default_height",
    categoryKey: "settings.categories.maps",
    type: "number",
    defaultValue: 1080,
    min: 1,
    max: 4096,
  },
  {
    key: "maps_portal_default_label",
    categoryKey: "settings.categories.maps",
    type: "text",
    defaultValue: "Portale",
  },
  {
    key: "maps_portal_snap_to_grid",
    categoryKey: "settings.categories.maps",
    type: "boolean",
    defaultValue: false,
  },
  {
    key: "maps_portal_grid_size",
    categoryKey: "settings.categories.maps",
    type: "number",
    defaultValue: 100,
    min: 10,
    max: 500,
  },
  {
    key: "characters_default_sheet_variant",
    categoryKey: "settings.categories.characters",
    type: "select",
    defaultValue: "pg",
    optionKeys: ["pg", "png"],
  },
  {
    key: "characters_default_markdown_template",
    categoryKey: "settings.categories.characters",
    type: "text",
    defaultValue: "# {{name}}\n\nScheda personaggio per {{name}}",
  },
  {
    key: "localization_language",
    categoryKey: "settings.categories.localization",
    type: "select",
    defaultValue: "it",
    optionKeys: ["it", "en"],
  },
] as const satisfies readonly SettingDefinition[];

// Mappa il `type` di ogni setting al tipo TS del suo valore effettivo.
type SettingValueOf<T extends SettingType> = T extends "boolean"
  ? boolean
  : T extends "number"
    ? number
    : T extends "select" | "text" | "color"
      ? string
      : never;

export type AppSettingsValues = {
  [D in (typeof settingsRegistry)[number] as D["key"]]: SettingValueOf<D["type"]>;
};

export type SettingKey = keyof AppSettingsValues;
