import { DEFAULT_CALENDAR } from "../utils/timeConversion";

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
  /** "app": vale per tutta l'app (localStorage); altrimenti per il mondo attivo (world.db). */
  scope?: "app";
  /** Non mostrata nella pagina Impostazioni: si modifica altrove. */
  hidden?: true;
}

export const settingsRegistry = [
  {
    key: "localization_language",
    categoryKey: "settings.categories.app",
    scope: "app",
    type: "select",
    defaultValue: "it",
    optionKeys: ["it", "en"],
  },
  {
    key: "updates_check_on_startup",
    categoryKey: "settings.categories.app",
    scope: "app",
    type: "boolean",
    defaultValue: true,
  },
  {
    key: "confirm_before_delete",
    categoryKey: "settings.categories.general",
    type: "boolean",
    defaultValue: true,
  },
  {
    key: "default_wiki_category", // scelta dal gestore categorie della wiki
    categoryKey: "settings.categories.wiki",
    hidden: true,
    type: "text",
    defaultValue: "Lore",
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
    categoryKey: "settings.categories.calendar",
    type: "number",
    defaultValue: DEFAULT_CALENDAR.daysPerMonth,
    min: 1,
    max: 1000,
  },
  {
    key: "timeline_days_per_year",
    categoryKey: "settings.categories.calendar",
    type: "number",
    defaultValue: DEFAULT_CALENDAR.daysPerYear,
    min: 1,
    max: 40000,
  },
  {
    key: "timeline_month_names",
    categoryKey: "settings.categories.calendar",
    type: "text",
    defaultValue: DEFAULT_CALENDAR.monthNames.join(", "),
  },
  {
    key: "characters_default_sheet_variant",
    categoryKey: "settings.categories.characters",
    type: "select",
    defaultValue: "pg",
    optionKeys: ["pg", "png"],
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

export const isAppScoped = (key: string) =>
  settingsRegistry.some((d) => d.key === key && "scope" in d && d.scope === "app");
