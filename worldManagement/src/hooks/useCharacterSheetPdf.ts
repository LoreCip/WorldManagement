import { useCallback, useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { save } from "@tauri-apps/plugin-dialog";
import { invokeSafe, invokeOk } from "../lib/ipc";
import { useLocalization } from "../context/LocalizationContext";
import { useToast } from "../components/common/Toast";
import { CharacterSheet, SheetVariant } from "../types/character";

type FormFieldValue = string | boolean;
type FormData = Record<string, FormFieldValue>;

interface UseCharacterSheetPdfParams {
  selectedSheet: CharacterSheet | null;
  activeVariant: SheetVariant;
  pdfTemplateFilename: string;
  /** Mutazione centralizzata della scheda (da useCharacters). */
  updateSheet: (partial: Partial<CharacterSheet> & { id: string }) => Promise<boolean>;
  /** Ref del contenitore scrollabile che ospita le pagine PDF renderizzate
   *  (condiviso con usePinchZoom nella view: serve qui solo in lettura,
   *  per interrogare i campi form gia renderizzati nel DOM). */
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const parseFormData = (json?: string | null): FormData => {
  try {
    return json ? JSON.parse(json) : {};
  } catch {
    return {};
  }
};

// Template letti una volta per nome file. Restituisce sempre una copia:
// react-pdf e pdf-lib possono "staccare" l'ArrayBuffer che ricevono.
async function loadTemplate(cache: Map<string, ArrayBuffer>, filename: string) {
  let buffer = cache.get(filename);
  if (!buffer) {
    buffer =
      (await invokeSafe<ArrayBuffer>("load_pdf_template", { templateFilename: filename })) ??
      undefined;
    if (buffer) cache.set(filename, buffer);
  }
  return buffer ? buffer.slice(0) : null;
}

// Compila i campi del template con i valori della scheda (per l'export).
async function fillTemplate(template: ArrayBuffer, values: FormData) {
  const pdfDoc = await PDFDocument.load(template);
  const form = pdfDoc.getForm();
  for (const [name, val] of Object.entries(values)) {
    try {
      if (typeof val === "boolean") {
        const cb = form.getCheckBox(name);
        if (val) cb.check();
        else cb.uncheck();
      } else {
        form.getTextField(name).setText(String(val ?? ""));
      }
    } catch {
      console.warn(`Campo "${name}" non trovato nel PDF.`);
    }
  }
  return pdfDoc.save();
}

// Sottosistema PDF di una scheda. I valori stanno solo in data_json: il PDF
// mostrato e il template del sistema, con i campi ripopolati dal DOM dopo il
// render; all'export il template viene compilato con pdf-lib.
export function useCharacterSheetPdf({
  selectedSheet,
  activeVariant,
  pdfTemplateFilename,
  updateSheet,
  containerRef,
}: UseCharacterSheetPdfParams) {
  const { t } = useLocalization();
  const showToast = useToast();
  const [pdfArrayBuffer, setPdfArrayBuffer] = useState<ArrayBuffer | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [isDirty, setIsDirty] = useState(false);

  const formDataRef = useRef<FormData>({});
  const templateCacheRef = useRef(new Map<string, ArrayBuffer>());

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  useEffect(() => {
    formDataRef.current = parseFormData(selectedSheet?.data_json);
    setIsDirty(false);
    if (!selectedSheet) {
      setPdfArrayBuffer(null);
      return;
    }

    let cancelled = false;
    loadTemplate(templateCacheRef.current, pdfTemplateFilename).then((buffer) => {
      if (cancelled) return;
      if (!buffer) console.error("Template PDF non trovato:", pdfTemplateFilename);
      setPdfArrayBuffer(buffer);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSheet, activeVariant, pdfTemplateFilename]);

  // Ripopola i campi del PDF renderizzato con i valori salvati, dopo ogni
  // render riuscito di una pagina (i nodi input/textarea vengono ricreati
  // da react-pdf ad ogni pagina).
  const populatePageAnnotations = useCallback(() => {
    if (!containerRef.current) return;
    const inputs = containerRef.current.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      "input, textarea, select",
    );

    inputs.forEach((input) => {
      const name = input.name;
      if (!name || !(name in formDataRef.current)) return;

      const val = formDataRef.current[name];
      if (input.type === "checkbox") {
        (input as HTMLInputElement).checked = Boolean(val);
      } else {
        input.value = String(val ?? "");
      }
    });
  }, [containerRef]);

  const handleFormInputChange = useCallback((e: React.FormEvent<HTMLDivElement>) => {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!target?.name) return;

    const value: FormFieldValue =
      target.type === "checkbox" ? (target as HTMLInputElement).checked : target.value;
    formDataRef.current[target.name] = value;
    setIsDirty(true);
  }, []);

  const handleSavePdf = useCallback(async () => {
    if (!selectedSheet) return;
    const saved = await updateSheet({
      id: selectedSheet.id,
      data_json: JSON.stringify(formDataRef.current),
      sheet_variant: activeVariant,
    });
    if (!saved) {
      showToast(t("characters.pdf.sheetSaveError"), "error");
      return;
    }
    setIsDirty(false);
    showToast(t("characters.pdf.saveSuccess"), "success");
  }, [selectedSheet, activeVariant, updateSheet, t, showToast]);

  // Esporta i valori attualmente a schermo (anche se non ancora salvati).
  const handleExportPdf = useCallback(async () => {
    if (!selectedSheet) return;

    const variantSuffix = activeVariant === "png" ? "PNG" : "PG";
    const savePath = await save({
      title: "Esporta copia del PDF",
      filters: [{ name: "Documento PDF", extensions: ["pdf"] }],
      defaultPath: `${selectedSheet.name}_Scheda_${variantSuffix}.pdf`,
    });
    if (!savePath) return;

    let exported = false;
    try {
      const template = await loadTemplate(templateCacheRef.current, pdfTemplateFilename);
      if (template) {
        const pdfBytes = await fillTemplate(template, formDataRef.current);
        exported = await invokeOk("export_character_pdf", {
          outputPath: savePath,
          pdfBytes: Array.from(pdfBytes),
        });
      }
    } catch (err) {
      console.error("Errore durante l'export del PDF:", err);
    }

    showToast(
      t(exported ? "characters.pdf.exportSuccess" : "characters.pdf.exportError"),
      exported ? "success" : "error",
    );
  }, [selectedSheet, activeVariant, pdfTemplateFilename, t, showToast]);

  return {
    pdfArrayBuffer,
    numPages,
    setNumPages,
    isDirty,
    handleFormInputChange,
    populatePageAnnotations,
    handleSavePdf,
    handleExportPdf,
  };
}
