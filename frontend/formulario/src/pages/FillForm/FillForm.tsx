// src/pages/FillForm/FillForm.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Container,
  Title,
  Form as StyledForm,
  FormGroup,
  Label,
  Input,
} from "./styles";
import Button from "../../components/Button/Button";
import type { Page, Driver, PreviewPdfItem } from "../../types";
import Attachments from "../../components/Attachments/Attachments";

interface FillFormProps {
  setCurrentPage: (page: Page) => void;
  formId: string | number;
  drivers: Driver[];
  setPreviewItems: (items: PreviewPdfItem[]) => void;
}

type BackendField = {
  id: string;
  name: string;
  label?: string;
  type: "text" | "number" | "date" | "email" | "select" | "image";
  required: boolean;
  defaultValue?: string | number | null;
  options?: Array<{ value: string; label: string }>;
  validation?: { regex?: string; message?: string };
};

type BackendForm = {
  id: number;
  nome: string;
  campos: BackendField[] | string; // pode vir string do back
};

const API_URL = (
  import.meta.env.VITE_API_URL || `${window.location.origin}/api`
).replace(/\/+$/, "");

/* ================= utils ================= */
const safeParseJSON = <T,>(maybeJSON: unknown, fallback: T): T => {
  try {
    if (typeof maybeJSON === "string") return JSON.parse(maybeJSON) as T;
    return (maybeJSON ?? fallback) as T;
  } catch {
    return fallback;
  }
};

// timeout helper p/ fetch
async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  ms = 15000
) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// base64 -> blob URL (para fallback de PDFs)
const blobUrlFromBase64 = (b64: string, mime = "application/pdf") => {
  try {
    const byteChars = atob(b64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++)
      byteNums[i] = byteChars.charCodeAt(i);
    const byteArray = new Uint8Array(byteNums);
    const blob = new Blob([byteArray], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return "";
  }
};

const fetchPdfAsBlobUrl = async (pdfEndpoint: string): Promise<string> => {
  const resp = await fetchWithTimeout(
    pdfEndpoint,
    {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/pdf" },
    },
    15000
  );
  if (!resp.ok) throw new Error(`Falha ao obter PDF (${resp.status})`);
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
};

// File -> DataURL
const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = reject;
    r.readAsDataURL(file);
  });

/* ============== imagens (evidências) ============== */
type ImageItem = {
  id: string;
  file: File;
  name: string;
  size: number;
  mime: string;
  previewUrl: string;
  caption?: string;
};

const MAX_IMAGES = 20;
const ACCEPTED_MIME = /^image\//;

/* ================= component ================= */
const FillForm: React.FC<FillFormProps> = ({
  setCurrentPage,
  formId,
  drivers,
  setPreviewItems,
}) => {
  const [loading, setLoading] = useState(true);
  const [formDef, setFormDef] = useState<BackendForm | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ✅ correção aqui
  const [draftId, setDraftId] = useState<string | null>(null);

  const [values, setValues] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [images, setImages] = useState<ImageItem[]>([]);
  const dropRef = useRef<HTMLDivElement>(null);

  // carregar definição do formulário
  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);

      // guarda de segurança
      if (
        formId === undefined ||
        formId === null ||
        String(formId).trim() === ""
      ) {
        setError("formId inválido ao carregar formulário.");
        setLoading(false);
        return;
      }

      try {
        const res = await fetchWithTimeout(
          `${API_URL}/formularios/${formId}`,
          { credentials: "include" },
          15000
        );

        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          if (res.status === 404)
            throw new Error("Formulário não encontrado (404).");
          throw new Error(
            txt ||
              `Falha ao carregar formulário (${res.status}). Verifique CORS/origem e o ID.`
          );
        }

        const data: BackendForm = await res.json();

        const campos = safeParseJSON<BackendField[]>(
          (data as any).campos,
          (data as any).campos || []
        );
        const normalized: BackendForm = { ...data, campos };
        setFormDef(normalized);

        // valores iniciais
        const initial: Record<string, string> = {};
        for (const f of campos) {
          initial[f.id] = f.required
            ? ""
            : f.defaultValue != null
            ? String(f.defaultValue)
            : "";
        }
        setValues(initial);
      } catch (e: any) {
        const msg =
          e?.name === "AbortError"
            ? "Tempo esgotado ao carregar o formulário."
            : e?.message || "Falha ao carregar formulário";
        setError(msg);
      } finally {
        setLoading(false);
      }
    })();
  }, [formId]);

  // cria draft no início (para anexos)
  useEffect(() => {
    (async () => {
      try {
        const res = await fetchWithTimeout(
          `${API_URL}/drafts`,
          { method: "POST" },
          15000
        );
        if (!res.ok)
          throw new Error(await res.text().catch(() => "Falha ao criar draft"));
        const j = await res.json();
        setDraftId(String(j.draftId));

        // opcional: já grava o formId no draft
        await fetchWithTimeout(
          `${API_URL}/drafts/${j.draftId}/fields`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ formId }),
          },
          10000
        ).catch(() => {});
      } catch (e: any) {
        console.error("[draft] create failed:", e?.message || e);
        setError("Falha ao preparar rascunho (draft).");
      }
    })();
  }, [formId]);

  // resumo dos motoristas
  const driverSummary = useMemo(() => {
    if (!drivers || drivers.length === 0) return "Nenhum motorista";
    if (drivers.length === 1) return `${drivers[0].name} (${drivers[0].id})`;
    return `${drivers.length} motoristas selecionados`;
  }, [drivers]);

  /* ============== validação ============== */
  const validate = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!formDef) return errs;

    for (const f of formDef.campos as BackendField[]) {
      const vRaw = values[f.id];
      const v = (vRaw ?? "").trim();
      if (f.required && !v && f.type !== "image") {
        errs[f.id] = "Campo obrigatório.";
        continue;
      }
      if (!v && f.type !== "image") continue;

      if (f.type === "email" && v) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!re.test(v)) errs[f.id] = "Email inválido.";
      }
      if (f.type === "number" && v) {
        const n = Number(String(v).replace(",", "."));
        if (Number.isNaN(n)) errs[f.id] = "Informe um número válido.";
      }
      if (f.validation?.regex && v) {
        try {
          const re = new RegExp(f.validation.regex);
          if (!re.test(v))
            errs[f.id] = f.validation.message || "Valor inválido.";
        } catch {
          /* ignora regex inválida do back */
        }
      }
    }
    return errs;
  };

  /* ============== imagens: handlers mínimos ============== */
  const addFilesAsImages = (files: FileList | File[]) => {
    const toAdd: ImageItem[] = [];
    for (const f of Array.from(files)) {
      if (!ACCEPTED_MIME.test(f.type)) continue;
      toAdd.push({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        name: f.name || "imagem",
        size: f.size,
        mime: f.type,
        previewUrl: URL.createObjectURL(f),
      });
    }
    if (!toAdd.length) return;
    setImages((prev) => [...prev, ...toAdd].slice(0, MAX_IMAGES));
  };

  useEffect(() => {
    const el = dropRef.current;
    if (!el) return;
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      (el as HTMLElement).classList.add("dragging");
    };
    const onDragLeave = () => {
      (el as HTMLElement).classList.remove("dragging");
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      (el as HTMLElement).classList.remove("dragging");
      if (!e.dataTransfer) return;
      const files = Array.from(e.dataTransfer.files).filter((f) =>
        ACCEPTED_MIME.test(f.type)
      );
      if (files.length) addFilesAsImages(files);
    };
    el.addEventListener("dragover", onDragOver);
    el.addEventListener("dragleave", onDragLeave);
    el.addEventListener("drop", onDrop);
    return () => {
      el.removeEventListener("dragover", onDragOver);
      el.removeEventListener("dragleave", onDragLeave);
      el.removeEventListener("drop", onDrop);
    };
  }, []);

  useEffect(() => {
    return () => {
      images.forEach((i) => {
        if (i.previewUrl?.startsWith("blob:"))
          URL.revokeObjectURL(i.previewUrl);
      });
    };
  }, [images]);

  /* ============== submit ============== */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDef) return;

    const v = validate();
    setErrors(v);
    setSubmitting(true);
    if (Object.keys(v).length > 0) {
      setSubmitting(false);
      return;
    }

    const respostas = (formDef.campos as BackendField[]).map((f) => ({
      fieldId: f.id,
      name: f.name,
      value: values[f.id] ?? "",
      type: f.type,
    }));

    const imagensPayload = await Promise.all(
      images.map(async (img) => ({
        name: img.name,
        mime: img.mime,
        dataUrl: await fileToDataUrl(img.file),
        caption: img.caption || null,
      }))
    );

    try {
      const previewList: PreviewPdfItem[] = [];
      for (const d of drivers) {
        const res = await fetchWithTimeout(
          `${API_URL}/submissoes`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              formularioId: Number(formDef.id),
              respostas,
              motoristaId: d.id,
              motoristaNome: d.name,
              draftId, // usa o draft criado
              imagens: imagensPayload, // opcional (compat)
            }),
          },
          45000
        );

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(text || `Falha ao enviar submissão (${res.status})`);
        }

        const saved = await res.json();
        let url: string = saved.arquivo_pdf || saved.pdfUrl || "";

        if (!url && saved.arquivo_pdf_base64)
          url = blobUrlFromBase64(saved.arquivo_pdf_base64);
        if (!url && saved.id)
          url = await fetchPdfAsBlobUrl(
            `${API_URL}/submissoes/${saved.id}/pdf`
          );

        if (url) {
          previewList.push({
            driver: d,
            url,
            submissaoId: saved.id,
            formName: (formDef as any).nome,
          });
        }
      }
      if (previewList.length > 0) {
        setPreviewItems(previewList);
        setCurrentPage("preview");
      } else {
        setCurrentPage("history");
      }
    } catch (err: any) {
      setError(err?.message || "Erro ao enviar");
    } finally {
      setSubmitting(false);
    }
  };

  /* ============== render ============== */
  if (loading) {
    return (
      <Container>
        <Title>Carregando formulário...</Title>
      </Container>
    );
  }

  if (error) {
    return (
      <Container>
        <Title>Erro</Title>
        <p style={{ color: "#e53935" }}>{error}</p>
        <Button
          label="Voltar"
          variant="secondary"
          onClick={() => setCurrentPage("add-form")}
        />
      </Container>
    );
  }

  if (!formDef) {
    return (
      <Container>
        <Title>Formulário não encontrado</Title>
        <Button
          label="Voltar"
          variant="secondary"
          onClick={() => setCurrentPage("add-form")}
        />
      </Container>
    );
  }

  return (
    <Container>
      <Title>
        Preencher: {(formDef as any).nome} — <small>{driverSummary}</small>
      </Title>

      <StyledForm onSubmit={handleSubmit}>
        {(formDef.campos as BackendField[]).map((f) => {
          const label = f.label || f.name;
          const val = values[f.id] ?? "";
          const err = errors[f.id];
          const showErr = !!err && (touched[f.id] || submitting);

          if (f.type === "select" && f.options?.length) {
            return (
              <FormGroup key={f.id} className={showErr ? "has-error" : ""}>
                <Label htmlFor={f.id}>
                  {label}{" "}
                  {f.required && <span style={{ color: "#e53935" }}>*</span>}
                </Label>
                <select
                  id={f.id}
                  value={val}
                  onChange={(e) =>
                    setValues((p) => ({ ...p, [f.id]: e.target.value }))
                  }
                  onBlur={() => setTouched((p) => ({ ...p, [f.id]: true }))}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                  }}
                >
                  <option value="">Selecione...</option>
                  {f.options.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
                {showErr && <small style={{ color: "#e53935" }}>{err}</small>}
              </FormGroup>
            );
          }

          if (f.type === "image") {
            return (
              <FormGroup key={f.id}>
                <Label>
                  {label}{" "}
                  {f.required && <span style={{ color: "#e53935" }}>*</span>}
                </Label>
                <div
                  style={{
                    border: "1px dashed #d1d5db",
                    borderRadius: 10,
                    padding: 12,
                    background: "#fafafa",
                    color: "#6b7280",
                  }}
                >
                  (Este slot de imagem será suportado em breve)
                </div>
              </FormGroup>
            );
          }

          const inputType = ["text", "email", "date", "number"].includes(f.type)
            ? f.type
            : "text";
          return (
            <FormGroup key={f.id} className={showErr ? "has-error" : ""}>
              <Label htmlFor={f.id}>
                {label}{" "}
                {f.required && <span style={{ color: "#e53935" }}>*</span>}
              </Label>
              <Input
                id={f.id}
                type={inputType as any}
                value={val}
                onChange={(e) =>
                  setValues((p) => ({ ...p, [f.id]: e.target.value }))
                }
                onBlur={() => setTouched((p) => ({ ...p, [f.id]: true }))}
                placeholder={f.required ? "" : String(f.defaultValue ?? "")}
              />
              {showErr && <small style={{ color: "#e53935" }}>{err}</small>}
            </FormGroup>
          );
        })}

        {/* Evidências (imagens) — via Drafts */}
        <FormGroup>
          <Label>Evidências (imagens)</Label>
          {draftId ? (
            <Attachments
              apiUrl={API_URL}
              draftId={draftId}
              maxFiles={30}
              maxPerFileMB={8}
              maxTotalMB={40}
              onChange={(imgs) => console.log("anexos:", imgs)}
            />
          ) : (
            <div style={{ padding: 12, color: "#6b7280" }}>
              Preparando área de anexos...
            </div>
          )}
        </FormGroup>

        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          <Button
            label="Cancelar"
            variant="secondary"
            onClick={() => setCurrentPage("add-form")}
          />
          <Button
            label={
              submitting
                ? "Gerando PDFs..."
                : `Enviar para ${drivers.length} motorista(s)`
            }
            variant="primary"
            type="submit"
            disabled={submitting || !draftId}
          />
        </div>
      </StyledForm>
    </Container>
  );
};

export default FillForm;
