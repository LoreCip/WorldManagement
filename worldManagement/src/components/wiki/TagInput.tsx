import React, { useState } from "react";
import { X } from "lucide-react";
import { colors, fonts, radii } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { Button } from "../common/Button";

interface TagInputProps {
  tags: string[];
  /** Tag esistenti, dal piu usato. */
  suggestions: string[];
  isEditing: boolean;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
}

export const TagInput: React.FC<TagInputProps> = ({
  tags,
  suggestions,
  isEditing,
  onAddTag,
  onRemoveTag,
}) => {
  const { t } = useLocalization();
  const [input, setInput] = useState("");

  const add = (tag: string) => {
    onAddTag(tag);
    setInput("");
  };

  // Tag esistenti che contengono quanto scritto (i primi 6, dai piu usati).
  const query = input.trim().toLowerCase();
  const matches = query
    ? suggestions.filter((s) => s.includes(query) && !tags.includes(s)).slice(0, 6)
    : [];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "Enter" || e.key === ",") && query) {
      e.preventDefault();
      add(query.replace(",", ""));
    } else if (e.key === "Tab" && matches.length > 0) {
      e.preventDefault();
      add(matches[0]);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        gap: "0.5rem",
        flexWrap: "wrap",
        alignItems: "center",
        margin: "0.85rem 0",
      }}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          style={{
            backgroundColor: colors.goldWash,
            color: colors.goldBright,
            border: `1px solid rgba(201, 161, 90, 0.35)`,
            padding: "3px 10px",
            borderRadius: radii.pill,
            fontFamily: fonts.body,
            fontSize: "0.8rem",
            fontWeight: 500,
            display: "flex",
            alignItems: "center",
            gap: "6px",
            letterSpacing: "0.01em",
          }}
        >
          <span style={{ opacity: 0.65 }}>#</span>
          {tag}
          {isEditing && (
            <Button
              variant="danger"
              iconOnly
              icon={X}
              iconSize={12}
              onClick={() => onRemoveTag(tag)}
              aria-label={`Rimuovi tag ${tag}`}
              style={{ width: "16px", height: "16px", border: "none", background: "none" }}
            />
          )}
        </span>
      ))}

      {isEditing && (
        <input
          type="text"
          placeholder={t("wiki.tag.placeholder")}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          className="underline-input"
          style={{
            padding: "3px 2px",
            fontFamily: fonts.body,
            fontSize: "0.8rem",
            minWidth: "160px",
          }}
        />
      )}

      {matches.map((tag, i) => (
        <Button
          key={tag}
          variant="ghost"
          size="sm"
          pill
          onClick={() => add(tag)}
          title={i === 0 ? t("wiki.tag.tabHint") : undefined}
        >
          #{tag}
        </Button>
      ))}
    </div>
  );
};
