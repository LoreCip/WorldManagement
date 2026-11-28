import React, { useState } from "react";
import { Plus } from "lucide-react";
import { WikiCategory } from "../../types/wiki";
import { colors, fonts, radii, inputStyle, getCategoryLabel } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";

interface WikiCategoryManagerProps {
  categories: WikiCategory[];
  /** Crea la categoria o ne cambia il colore. */
  onSave: (name: string, color: string) => void;
  onDelete: (name: string) => void;
  onClose: () => void;
}

const swatchStyle: React.CSSProperties = {
  width: "32px",
  height: "28px",
  padding: 0,
  border: "none",
  background: "none",
  cursor: "pointer",
  flexShrink: 0,
};

// Categorie degli articoli: colore modificabile, nuove categorie, eliminazione
// solo di quelle che nessun articolo usa.
export const WikiCategoryManager: React.FC<WikiCategoryManagerProps> = ({
  categories,
  onSave,
  onDelete,
  onClose,
}) => {
  const { t } = useLocalization();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(colors.gold);

  const handleAdd = () => {
    if (!name.trim()) return;
    onSave(name.trim(), color);
    setName("");
  };

  return (
    <Modal isOpen onClose={onClose} width="440px" title={t("wiki.categoryManager.title")}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.4rem",
          marginBottom: "1.2rem",
          maxHeight: "min(320px, 45vh)",
          overflowY: "auto",
        }}
      >
        {categories.map((cat) => (
          <div
            key={cat.name}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.6rem",
              padding: "0.3rem 0.5rem",
              borderRadius: radii.sm,
              backgroundColor: colors.bgManuscript,
            }}
          >
            <input
              type="color"
              value={cat.color}
              onChange={(e) => onSave(cat.name, e.target.value)}
              title={t("wiki.categoryManager.changeColor")}
              style={swatchStyle}
            />
            <span style={{ flex: 1, color: cat.color, fontFamily: fonts.body, fontWeight: 600 }}>
              {getCategoryLabel(t, cat.name)}
            </span>
            <span style={{ color: colors.textFaint, fontSize: "0.8rem" }}>{cat.count}</span>
            <Button
              variant="danger"
              size="sm"
              disabled={cat.count > 0}
              title={cat.count > 0 ? t("wiki.categoryManager.inUse") : undefined}
              onClick={() => onDelete(cat.name)}
              style={{ border: "none", background: "none" }}
            >
              {t("common.delete")}
            </Button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          style={swatchStyle}
        />
        <input
          type="text"
          placeholder={t("wiki.categoryManager.namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          style={{ ...inputStyle, flex: 1, minWidth: 0 }}
        />
        <Button variant="primary" size="sm" icon={Plus} onClick={handleAdd} disabled={!name.trim()}>
          {t("common.add")}
        </Button>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button variant="secondary" size="sm" onClick={onClose}>
          {t("common.close")}
        </Button>
      </div>
    </Modal>
  );
};
