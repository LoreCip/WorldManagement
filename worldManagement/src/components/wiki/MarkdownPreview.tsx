import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { colors, radii } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";

interface MarkdownPreviewProps {
  content: string;
  onNavigateToTitle?: (title: string) => void;
}

const wikiLinkToMarkdown = (content: string) =>
  content
    ? content.replace(/\[\[(.*?)\]\]/g, (_, inner) => {
        const [rawTitle, rawLabel] = inner.split("|");
        const title = rawTitle.trim();
        const label = (rawLabel ?? rawTitle).trim();
        return `[${label}](#wikilink-${encodeURIComponent(title)})`;
      })
    : "";

// Render Markdown in sola lettura: converte i wikilink [[Titolo]] in link
// interni navigabili e gestisce le immagini mancanti. Nessuna logica di
// stato/IPC: riceve il contenuto gia risolto dal chiamante.
export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ content, onNavigateToTitle }) => {
  const { t } = useLocalization();

  return (
    <div
      className="lore-content"
      style={{
        backgroundColor: colors.bgManuscript,
        padding: "1.75rem 2rem",
        borderRadius: radii.lg,
        border: `1px solid ${colors.borderSubtle}`,
        borderLeft: `3px solid ${colors.borderSubtle}`,
        lineHeight: "1.75",
        fontSize: "1.02rem",
        color: colors.textPrimary,
      }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) =>
          url.startsWith("asset:") || url.startsWith("https://asset.localhost")
            ? url
            : /^javascript:/i.test(url)
              ? ""
              : url
        }
        components={{
          img: ({ src, alt, ...props }) =>
            !src ? (
              <span style={{ color: colors.crimsonBright, fontStyle: "italic" }}>
                [{t("common.missingImage")}: {alt || "sconosciuta"}]
              </span>
            ) : (
              <img
                {...props}
                src={src}
                alt={alt || "Immagine lore"}
                style={{
                  maxWidth: "100%",
                  maxHeight: "500px",
                  borderRadius: radii.lg,
                  margin: "1rem 0",
                  border: `1px solid ${colors.borderSubtle}`,
                  display: "block",
                }}
              />
            ),
          a: ({ href, children }) => {
            if (href?.startsWith("#wikilink-")) {
              const targetTitle = decodeURIComponent(href.replace("#wikilink-", ""));
              const go = () => onNavigateToTitle?.(targetTitle);
              return (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    go();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      go();
                    }
                  }}
                  style={{
                    color: colors.gold,
                    textDecoration: "underline",
                    textDecorationColor: `${colors.gold}aa`,
                    textUnderlineOffset: "3px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {children}
                </span>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {wikiLinkToMarkdown(content)}
      </ReactMarkdown>
    </div>
  );
};
