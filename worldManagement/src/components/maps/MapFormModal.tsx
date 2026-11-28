import React, { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";

import { colors, radii } from "../theme/theme";
import { MapItem } from "../../types/map";
import { useLocalization } from "../../context/LocalizationContext";
import { useLinkableOptions } from "../../hooks/useLinkableOptions";
import { invokeSafe } from "../../lib/ipc";
import { useToast } from "../common/Toast";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";

interface MapFormModalProps {
  mode: "add" | "edit";
  existingMaps: MapItem[];
  /** Richiesto in modalita "edit": la mappa da modificare. */
  currentMap?: MapItem;
  /** Usato solo in modalita "add": path pre-selezionato (es. drag&drop sul canvas). */
  initialFilePath?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

const mapFieldLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.85rem",
  marginBottom: "0.4rem",
  color: colors.textSecondary,
};

const mapSelectStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.6rem",
  borderRadius: radii.sm,
  backgroundColor: colors.bgPanelRaised,
  color: colors.textPrimary,
  border: `1px solid ${colors.border}`,
  fontSize: "0.9rem",
};

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? "";
const baseName = (path: string) => fileName(path).replace(/\.[^/.]+$/, "");

// Unifica AddMapModal e EditMapModal: i due form erano ~90% identici
// (titolo, file picker, mappa padre, articolo collegato), differendo solo
// nei valori iniziali, nel comando IPC da chiamare (save_map vs update_map)
// e in alcuni dettagli di copy/label. Montato solo quando aperto: lo stato
// iniziale viene dagli useState, senza effetti di reset.
export const MapFormModal: React.FC<MapFormModalProps> = ({
  mode,
  existingMaps,
  currentMap,
  initialFilePath,
  onClose,
  onSaved,
}) => {
  const { t } = useLocalization();
  const showToast = useToast();
  const [title, setTitle] = useState(() =>
    mode === "edit" ? (currentMap?.title ?? "") : baseName(initialFilePath ?? ""),
  );
  // In "edit" e il percorso della NUOVA immagine (vuoto = mantieni quella attuale).
  const [selectedFilePath, setSelectedFilePath] = useState(
    mode === "add" ? (initialFilePath ?? "") : "",
  );
  const [parentMapId, setParentMapId] = useState(currentMap?.parent_map_id ?? "");
  const [associatedArticleId, setAssociatedArticleId] = useState(currentMap?.article_id ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const { articles } = useLinkableOptions({ articles: true });

  const handleSelectFile = async () => {
    try {
      const file = await open({
        multiple: false,
        filters: [{ name: "Immagini", extensions: ["png", "jpg", "jpeg", "webp"] }],
      });
      if (!file) return;

      setSelectedFilePath(file);
      if (mode === "add" && !title) setTitle(baseName(file));
    } catch (err) {
      console.error("Errore nella selezione del file:", err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "add" && (!title.trim() || !selectedFilePath)) return;

    let width: number | null = null;
    let height: number | null = null;

    // In "add" c'e sempre un'immagine da misurare; in "edit" solo se ne e
    // stata scelta una nuova (altrimenti Rust mantiene le dimensioni esistenti).
    if (selectedFilePath) {
      const bytes = await invokeSafe<ArrayBuffer>("read_local_image_bytes", {
        path: selectedFilePath,
      });
      if (bytes) {
        const img = await createImageBitmap(new Blob([bytes])).catch(() => null);
        width = img?.width || 1920;
        height = img?.height || 1080;
      }
    }

    const payload: Record<string, unknown> = {
      title,
      imagePath: mode === "add" ? selectedFilePath : selectedFilePath || null,
      parentMapId: parentMapId || null,
      articleId: associatedArticleId || null,
      width,
      height,
    };
    if (mode === "edit" && currentMap) payload.id = currentMap.id;

    setIsLoading(true);
    const result = await invokeSafe<string>(mode === "add" ? "save_map" : "update_map", payload);
    setIsLoading(false);
    if (result === null) {
      showToast(t(mode === "add" ? "maps.form.saveError" : "maps.form.updateError"), "error");
      return;
    }

    onSaved();
    onClose();
  };

  const articleSelect = (
    <select
      value={associatedArticleId}
      onChange={(e) => setAssociatedArticleId(e.target.value)}
      style={mapSelectStyle}
    >
      <option value="">
        {mode === "add" ? t("maps.form.associatedArticlePlaceholder") : t("maps.form.noLinkWiki")}
      </option>
      {articles.map((art) => (
        <option key={art.id} value={art.id}>
          📖 {art.title}
        </option>
      ))}
    </select>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      width="450px"
      title={mode === "add" ? t("maps.form.newMap") : t("maps.form.modDetails")}
      closeDisabled={isLoading}
    >
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        <div>
          <label style={mapFieldLabelStyle}>
            {t("maps.form.mapTitle")}
            {mode === "add" && " *"}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              mode === "add" ? t("common.example") + t("maps.form.mapNamePlaceholder") : undefined
            }
            required
            style={mapSelectStyle}
          />
        </div>

        <div>
          <label style={mapFieldLabelStyle}>
            {mode === "add" ? `${t("maps.form.imageFile")} *` : t("maps.form.imageFileChange")}
          </label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input
              type="text"
              readOnly
              value={
                mode === "add"
                  ? fileName(selectedFilePath)
                  : selectedFilePath
                    ? `${t("common.newF")}: ${fileName(selectedFilePath)}`
                    : `${t("common.current")}: ${fileName(currentMap?.image_path ?? "")}`
              }
              placeholder={mode === "add" ? t("maps.form.imageFilePlaceholder") : undefined}
              style={{
                ...mapSelectStyle,
                flex: 1,
                fontSize: "0.85rem",
                color: mode === "edit" && selectedFilePath ? colors.gold : colors.textPrimary,
              }}
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleSelectFile}>
              {mode === "add" ? t("common.browse") : t("maps.form.changeFile")}
            </Button>
          </div>
        </div>

        {mode === "edit" && (
          <div>
            <label style={mapFieldLabelStyle}>{t("maps.form.associatedArticle")}</label>
            {articleSelect}
          </div>
        )}

        <div>
          <label style={mapFieldLabelStyle}>
            {mode === "add" ? t("maps.form.parentMapOptional") : t("maps.form.parentMap")}
          </label>
          <select
            value={parentMapId}
            onChange={(e) => setParentMapId(e.target.value)}
            style={mapSelectStyle}
          >
            <option value="">
              {mode === "add" ? t("maps.form.parentMapPlaceholder") : t("maps.form.noParent")}
            </option>
            {existingMaps
              .filter((m) => mode === "add" || m.id !== currentMap?.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
          </select>
        </div>

        {mode === "add" && (
          <div>
            <label style={mapFieldLabelStyle}>{t("maps.form.associatedArticleOptional")}</label>
            {articleSelect}
          </div>
        )}

        <div
          style={{ display: "flex", justifyContent: "flex-end", gap: "0.8rem", marginTop: "1rem" }}
        >
          <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isLoading || (mode === "add" && (!title.trim() || !selectedFilePath))}
          >
            {isLoading
              ? t("common.saving")
              : mode === "add"
                ? t("maps.form.saveMap")
                : t("common.save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
