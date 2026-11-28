import React, { useState, useRef } from "react";
import { invokeSafe } from "../../lib/ipc";
import { SaveGameSystemPayload } from "../../types/character";
import { colors, radii } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { useToast } from "../common/Toast";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";

interface SystemModalProps {
  onClose: () => void;
  onSave: (payload: SaveGameSystemPayload) => Promise<boolean>;
}

const systemFieldLabelStyle: React.CSSProperties = {
  fontSize: "0.85rem",
  color: colors.textSecondary,
  display: "block",
  marginBottom: "0.3rem",
};

const systemFieldStyle: React.CSSProperties = {
  padding: "0.5rem",
  backgroundColor: colors.bgVoid,
  border: `1px solid ${colors.border}`,
  borderRadius: radii.sm,
};

// Montato solo quando aperto: lo stato parte sempre pulito, niente reset.
export const SystemModal: React.FC<SystemModalProps> = ({ onClose, onSave }) => {
  const { t } = useLocalization();
  const showToast = useToast();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pdfPgFile, setPdfPgFile] = useState("");
  const [pdfPngFile, setPdfPngFile] = useState("");

  const pgFileInputRef = useRef<HTMLInputElement | null>(null);
  const pngFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    variant: "pg" | "png",
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const uploadedFilename = await invokeSafe<string>("upload_pdf_template", {
      filename: file.name,
      pdfBytes: Array.from(new Uint8Array(await file.arrayBuffer())),
    });
    if (uploadedFilename === null) {
      showToast(t("characters.systemModal.loadError"), "error");
      return;
    }

    if (variant === "pg") setPdfPgFile(uploadedFilename);
    else setPdfPngFile(uploadedFilename);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      showToast(t("characters.systemModal.nameError"), "error");
      return;
    }
    if (!pdfPgFile) {
      showToast(t("characters.systemModal.pgError"), "error");
      return;
    }

    const schemaJson = JSON.stringify({
      pdf_template_pg: pdfPgFile,
      pdf_template_png: pdfPngFile || undefined,
      fields: [],
    });

    const payload: SaveGameSystemPayload = {
      name: name.trim(),
      description: description.trim() || undefined,
      schema_json: schemaJson,
      markdown_template: t("characters.systemModal.markdownTemplate"),
    };

    const success = await onSave(payload);
    if (success) onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      width="500px"
      title={t("characters.systemModal.newSystem")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {t("characters.systemModal.saveSystem")}
          </Button>
        </>
      }
    >
      {/* Input nascosti per la selezione dei file */}
      <input
        type="file"
        ref={pgFileInputRef}
        accept=".pdf"
        style={{ display: "none" }}
        onChange={(e) => handleFileUpload(e, "pg")}
      />
      <input
        type="file"
        ref={pngFileInputRef}
        accept=".pdf"
        style={{ display: "none" }}
        onChange={(e) => handleFileUpload(e, "png")}
      />

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div>
          <label style={systemFieldLabelStyle}>
            {t("characters.systemModal.gameName")}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("common.example") + "Fabula Ultima, Cyberpunk RED..."}
            style={{ ...systemFieldStyle, width: "100%", color: "#fff" }}
          />
        </div>

        <div>
          <label style={systemFieldLabelStyle}>
            {t("common.description")}
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            style={{ ...systemFieldStyle, width: "100%", color: "#fff" }}
          />
        </div>

        <div>
          <label style={systemFieldLabelStyle}>
            {t("characters.systemModal.pdfPg")}
          </label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input
              type="text"
              readOnly
              value={pdfPgFile}
              placeholder={t("characters.systemModal.noLoadedPdf")}
              style={{ ...systemFieldStyle, flex: 1, color: colors.gold }}
            />
            <Button variant="primary" size="sm" onClick={() => pgFileInputRef.current?.click()}>
              {t("common.browse")}
            </Button>
          </div>
        </div>

        <div>
          <label style={systemFieldLabelStyle}>
            {t("characters.systemModal.pdfPng")}
          </label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input
              type="text"
              readOnly
              value={pdfPngFile}
              placeholder={t("common.optional")}
              style={{ ...systemFieldStyle, flex: 1, color: colors.gold }}
            />
            <Button variant="secondary" size="sm" onClick={() => pngFileInputRef.current?.click()}>
              {t("common.browse")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
