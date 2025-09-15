// src/pages/NewForm/NewForm.tsx
import React, { useEffect, useRef, useState } from "react";
import * as mammoth from "mammoth";
import {
  Container,
  Title,
  FormContainer,
  Section,
  SectionTitle,
  SectionDescription,
  ContentEditor,
  FieldList,
  FieldItem,
  FieldName,
  FieldType,
  FieldActions,
  FormActions,
  EmptyState,
  ProcessingOverlay,
  SelectionModal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  PreviousVariables,
  VariableItem,
  FormGroup,
  SelectField,
  InputField,
  SearchFab,
} from "./NewForm.styles";
import DocxUploader from "../../components/DocxUploader/DocxUploader";
import Button from "../../components/Button/Button";
import type { Page } from "../../types";

interface NewFormProps {
  setCurrentPage: (page: Page) => void;
}

type FieldPrimitiveType =
  | "text"
  | "number"
  | "date"
  | "email"
  | "select"
  // mantidas no tipo apenas por compat — não serão usadas daqui pra frente
  | "image"
  | "gallery";

interface FormField {
  id: string;
  name: string;
  type: FieldPrimitiveType;
  required: boolean;
  originalText: string;
  position: number;
  defaultValue?: string;
  placeholder?: string;
  meta?: any;
}

type BackendFormSummary = {
  id: number;
  nome: string;
  template_type?: "html" | "docx";
  html_template_id?: number | null;
  criado_em?: string;
};

type BackendFormDetail = BackendFormSummary & {
  campos: any[] | string;
  meta?: any;
  _html_id?: number | null;
  _html_meta?: any;
};

type HtmlTemplateDetail = {
  id: number;
  html: string;
  css?: string;
  meta?: any;
};

const API_URL = (
  import.meta.env.VITE_API_URL || `${window.location.origin}/api`
).replace(/\/+$/, "");

// ===== utils
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function replaceFirstOccurrence(html: string, selected: string, token: string) {
  if (!selected) return html;
  const re = new RegExp(escapeRegex(selected), "m");
  return html.replace(re, token);
}
const sanitizeVarName = (s: string) =>
  s
    .trim()
    .replace(/[^\w.-]/g, "_")
    .replace(/_{2,}/g, "_");

const parseMaybeJSON = <T,>(v: any, fallback: T): T => {
  try {
    if (typeof v === "string") return JSON.parse(v) as T;
    if (v == null) return fallback;
    return v as T;
  } catch {
    return fallback;
  }
};

// ===== media → anexos (compat)
const MEDIA_TOKEN_RE = /\{\{\s*(img|gallery)\s*:\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/** Migra tokens {{img:*}}/{{gallery:*}}:
 *  - primeira ocorrência → {{anexos}}
 *  - demais → removidas
 */
function migrateLegacyMediaTokens(html: string) {
  if (!html) return { html, changed: false };
  let count = 0;
  const newHtml = html.replace(MEDIA_TOKEN_RE, () => {
    count += 1;
    return count === 1 ? "{{anexos}}" : "";
  });
  return { html: newHtml, changed: count > 0 };
}

/** Garante que {{anexos}} exista; se não, acrescenta ao final */
function ensureAnexos(html: string) {
  if (!html) return html;
  if (/\{\{\s*anexos\s*\}\}/i.test(html)) return html;
  return `${html}\n{{anexos}}`;
}

const NewForm: React.FC<NewFormProps> = ({ setCurrentPage }) => {
  // ====== Builder state
  const [content, setContent] = useState<string>("");
  const [fields, setFields] = useState<FormField[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [showSelectionModal, setShowSelectionModal] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<number>(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const [formName, setFormName] = useState("");

  // apenas “text” e “driver” a partir de agora
  type FieldKind = "text" | "driver";
  const [fieldKind, setFieldKind] = useState<FieldKind>("text");
  const [isRequired, setIsRequired] = useState(true);
  const [defaultValue, setDefaultValue] = useState("");
  const [newFieldName, setNewFieldName] = useState("");
  const [newFieldType, setNewFieldType] = useState<FieldPrimitiveType>("text");

  // driver token options
  const [driverKey, setDriverKey] = useState<"nome" | "id">("nome");
  const [usesDriver, setUsesDriver] = useState(false);

  // Edição vs criação
  const [editingFormId, setEditingFormId] = useState<number | null>(null);
  const [editingTplId, setEditingTplId] = useState<number | null>(null);

  // ====== Busca/gerenciamento (modal com lupa)
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BackendFormSummary[]>([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // toasts
  const [successInfo, setSuccessInfo] = useState<{
    id: number;
    name: string;
    mode?: "created" | "updated" | "deleted";
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ====== Upload DOCX
  const handleFileUpload = async (file: File, fallbackText: string) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      // migra tokens de mídia, se houver
      const { html } = migrateLegacyMediaTokens(
        result.value || fallbackText || ""
      );
      setContent(html);
      requestAnimationFrame(() => {
        step2Ref.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        setTimeout(() => contentRef.current?.focus(), 250);
      });
    } catch (e: any) {
      console.error("Erro ao processar o DOCX:", e);
      setContent(fallbackText || "");
      setErrorMsg("Não foi possível converter o DOCX. Tente outro arquivo.");
    } finally {
      setIsProcessing(false);
    }
  };

  const openSearch = async () => {
    setSearchTerm("");
    setResults([]);
    setShowSearchModal(true);
    setTimeout(() => searchInputRef.current?.focus(), 0);

    try {
      setSearching(true);
      const r = await fetch(`${API_URL}/formularios?limit=10&offset=0`, {
        headers: { Accept: "application/json" },
        mode: "cors",
      });
      let rows: BackendFormSummary[] = [];
      if (r.ok) {
        const payload = await r.json();
        rows = Array.isArray(payload) ? payload : payload.items || [];
      } else {
        throw new Error(`${r.status} ${r.statusText}`);
      }
      setResults(rows.filter((f) => (f.template_type || "html") === "html"));
    } catch (err: any) {
      console.error("[buscar recentes]", err);
      setErrorMsg(`Falha ao listar formulários: ${err?.message || "erro"}`);
    } finally {
      setSearching(false);
    }
  };

  // ====== Seleção para criar campo
  const handleTextSelection = () => {
    const sel = window.getSelection();
    const txt = sel?.toString()?.trim() ?? "";
    if (!txt || txt.length < 2) {
      setShowSelectionModal(false);
      return;
    }
    setSelectedText(txt);
    setShowSelectionModal(true);
    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setSelectionPosition(rect.top + window.scrollY);
    }
  };

  const nameExists = (name: string) =>
    fields.some((f) => f.name.toLowerCase() === name.toLowerCase());

  const addField = () => {
    if (fieldKind === "driver") {
      const token = `{{driver.${driverKey}}}`;
      setContent((prev) => replaceFirstOccurrence(prev, selectedText, token));
      setUsesDriver(true);
      closeModal();
      return;
    }

    const rawName = (newFieldName || selectedText).trim();
    const safeName = sanitizeVarName(rawName);
    if (!safeName) return;
    if (nameExists(safeName)) {
      setErrorMsg(`Já existe um campo chamado "${safeName}". Use outro nome.`);
      return;
    }

    const token = `{{${safeName}}}`;
    const newField: FormField = {
      id: `field_${Date.now()}`,
      name: safeName,
      type: newFieldType, // text|number|date|email|select
      required: isRequired,
      originalText: selectedText,
      position: selectionPosition,
      defaultValue:
        newFieldType === "text" && !isRequired ? defaultValue : undefined,
      placeholder: token,
      meta: undefined,
    };

    setContent((prev) => replaceFirstOccurrence(prev, selectedText, token));
    setFields((prev) => [...prev, newField]);
    closeModal();
  };

  const closeModal = () => {
    setShowSelectionModal(false);
    setSelectedText("");
    setIsRequired(true);
    setDefaultValue("");
    setNewFieldName("");
    setNewFieldType("text");
    setFieldKind("text");
    window.getSelection()?.removeAllRanges();
  };

  const removeField = (fieldId: string) =>
    setFields((prev) => prev.filter((f) => f.id !== fieldId));

  const updateFieldType = (fieldId: string, newType: string) =>
    setFields((prev) =>
      prev.map((f) =>
        f.id === fieldId ? { ...f, type: newType as FieldPrimitiveType } : f
      )
    );

  const nameIsValid = formName.trim().length >= 3;

  // ====== Atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isCmdK =
        (e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K");
      if (isCmdK) {
        e.preventDefault();
        openSearch();
        return;
      }
      if (e.key === "Escape") {
        if (showSearchModal) setShowSearchModal(false);
        if (showSelectionModal) setShowSelectionModal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSearchModal, showSelectionModal]);

  // ====== BUSCA (executa quando a janela está aberta)
  useEffect(() => {
    if (!showSearchModal) return;
    let aborted = false;

    const t = setTimeout(async () => {
      try {
        setSearching(true);
        let rows: BackendFormSummary[] = [];
        const q = searchTerm.trim();

        const url = q
          ? `${API_URL}/formularios/lookup?q=${encodeURIComponent(q)}`
          : `${API_URL}/formularios?limit=10&offset=0`;

        const r = await fetch(url, {
          headers: { Accept: "application/json" },
          mode: "cors",
        });
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);

        const payload = await r.json();
        rows = Array.isArray(payload) ? payload : payload.items || [];

        if (!aborted) {
          setResults(
            rows.filter((f) => (f.template_type || "html") === "html")
          );
        }
      } catch (err) {
        console.error("[lookup]", err);
        if (!aborted) {
          setResults([]);
          setErrorMsg("Não foi possível buscar os formulários.");
        }
      } finally {
        if (!aborted) setSearching(false);
      }
    }, 300);

    return () => {
      clearTimeout(t);
      aborted = true;
    };
  }, [searchTerm, showSearchModal]);

  const fetchAllForms = async () => {
    try {
      setSearching(true);
      const r = await fetch(`${API_URL}/formularios?limit=100&offset=0`);
      let rows: BackendFormSummary[] = [];
      if (r.ok) {
        const payload = await r.json();
        rows = Array.isArray(payload) ? payload : payload.items || [];
      }
      setResults(rows.filter((f) => (f.template_type || "html") === "html"));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  // carregar um formulário para edição
  const loadForEdit = async (id: number) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_URL}/formularios/${id}`);
      if (!res.ok) throw new Error(await res.text());
      const f: BackendFormDetail = await res.json();

      if ((f.template_type || "html") !== "html" || !f.html_template_id) {
        setErrorMsg("Este formulário não utiliza template HTML.");
        setIsProcessing(false);
        return;
      }

      const tplId = (f._html_id ?? f.html_template_id) as number;
      const r2 = await fetch(`${API_URL}/templates/html/${tplId}?raw=1`);
      if (!r2.ok) throw new Error(await r2.text());
      const tpl: HtmlTemplateDetail = await r2.json();

      // MIGRA tokens de mídia do HTML
      const mig = migrateLegacyMediaTokens(tpl.html || "");
      const html = mig.html;

      const campos = parseMaybeJSON<FormField[]>(
        (f as any).campos,
        Array.isArray(f.campos) ? (f.campos as any) : []
      );

      // Remove campos image/gallery (compat)
      const filtered = (campos || []).filter(
        (c: any) => c.type !== "image" && c.type !== "gallery"
      );

      setEditingFormId(f.id);
      setEditingTplId(tplId);
      setFormName(f.nome || "");
      setContent(html);
      setFields(
        filtered.map((c: any) => ({
          id: c.id || `field_${Math.random().toString(36).slice(2)}`,
          name: c.name,
          type: (c.type as FieldPrimitiveType) || "text",
          required: !!c.required,
          originalText: c.originalText || "",
          position: 0,
          defaultValue: c.defaultValue ?? undefined,
          placeholder: c.placeholder ?? undefined,
          meta: undefined,
        }))
      );
      setUsesDriver(!!parseMaybeJSON<any>(f.meta, {})?.usesDriver);

      setShowSearchModal(false);
      requestAnimationFrame(() => {
        step2Ref.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        setTimeout(() => contentRef.current?.focus(), 250);
      });
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e?.message || "Falha ao carregar para edição.");
    } finally {
      setIsProcessing(false);
    }
  };

  // excluir formulário (com força já tratado no backend com ?force=1 se você quiser)
  const deleteForm = async (id: number) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const r = await fetch(`${API_URL}/formularios/${id}`, {
        method: "DELETE",
      });
      if (!r.ok) {
        let msg = "Falha ao excluir formulário.";
        try {
          const j = await r.json();
          msg = j?.error || msg;
        } catch {
          msg = await r.text();
        }
        throw new Error(msg);
      }
      setResults((prev) => prev.filter((x) => x.id !== id));
      if (editingFormId === id) resetBuilder();
      setDeleteConfirmId(null);
      setSuccessInfo({ id, name: `#${id}`, mode: "deleted" });
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e?.message || "Falha ao excluir formulário.");
    } finally {
      setIsProcessing(false);
    }
  };

  // criar/atualizar
  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessInfo(null);

    if (!content.trim()) {
      setErrorMsg("Faça upload de um DOCX para continuar.");
      return;
    }
    if (fields.length === 0) {
      setErrorMsg("Adicione pelo menos um campo ao formulário.");
      return;
    }
    if (!nameIsValid) {
      setErrorMsg("Informe um nome para o formulário (mínimo 3 caracteres).");
      return;
    }

    try {
      setIsProcessing(true);

      const camposArr = fields.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.type,
        required: f.required,
        defaultValue: f.defaultValue ?? null,
        originalText: f.originalText,
        placeholder: f.placeholder || null,
        meta: null,
      }));

      // Garante {{anexos}} no HTML antes de salvar
      const htmlToSave = ensureAnexos(content);

      // EDIT
      if (editingFormId && editingTplId) {
        const putTpl = await fetch(
          `${API_URL}/templates/html/${editingTplId}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ html: htmlToSave, css: "" }),
          }
        );
        if (!putTpl.ok) throw new Error(await putTpl.text());

        const putForm = await fetch(`${API_URL}/formularios/${editingFormId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome: formName.trim(),
            campos: JSON.stringify(camposArr),
            meta: { version: 1, origin: "html", usesDriver },
          }),
        });
        if (!putForm.ok) throw new Error(await putForm.text());
        const saved = await putForm.json();

        setSuccessInfo({
          id: saved.id,
          name: formName.trim(),
          mode: "updated",
        });
        window.dispatchEvent(new Event("type-added"));
        return;
      }

      // CREATE
      const tplRes = await fetch(`${API_URL}/templates/html`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          html: htmlToSave,
          css: "",
          meta: { origin: "docx", version: 1 },
        }),
      });
      if (!tplRes.ok) throw new Error(await tplRes.text());
      const tplSaved: { id: number } = await tplRes.json();

      const formPayload = {
        nome: formName.trim(),
        descricao: "Formulário baseado em template HTML",
        motoristaId: null,
        motoristaNome: null,
        modeloId: null,
        htmlTemplateId: tplSaved.id,
        campos: JSON.stringify(camposArr),
        meta: { version: 1, origin: "html", usesDriver },
      };

      const res = await fetch(`${API_URL}/formularios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formPayload),
      });
      if (!res.ok) throw new Error(await res.text());
      const saved = await res.json();

      setSuccessInfo({ id: saved.id, name: formName.trim(), mode: "created" });
      window.dispatchEvent(new Event("type-added"));
      resetBuilder();
    } catch (e: any) {
      console.error(e);
      setErrorMsg("Falha ao salvar o formulário. Tente novamente.");
    } finally {
      setIsProcessing(false);
    }
  };

  const resetBuilder = () => {
    setContent("");
    setFields([]);
    setSelectedText("");
    setShowSelectionModal(false);
    setFormName("");
    setUsesDriver(false);
    setEditingFormId(null);
    setEditingTplId(null);
    contentRef.current?.blur();
  };

  const handleCancel = () => {
    resetBuilder();
    setErrorMsg(null);
    setSuccessInfo(null);
  };

  // toasts (inline)
  const toastBase: React.CSSProperties = {
    position: "fixed",
    right: 24,
    bottom: 24,
    maxWidth: 520,
    padding: "14px 16px",
    borderRadius: 12,
    boxShadow: "0 10px 25px rgba(0,0,0,.12)",
    zIndex: 50,
    backdropFilter: "saturate(150%) blur(2px)",
  };
  const successStyle: React.CSSProperties = {
    ...toastBase,
    background: "#ecfdf5",
    border: "1px solid #34d399",
    color: "#065f46",
  };
  const errorStyle: React.CSSProperties = {
    ...toastBase,
    background: "#fef2f2",
    border: "1px solid #fca5a5",
    color: "#7f1d1d",
  };

  return (
    <Container>
      {/* FAB da Lupa */}
      <SearchFab
        aria-label="Pesquisar formulários"
        title="Pesquisar formulários (Ctrl/⌘+K)"
        onClick={openSearch}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M21 21l-4.35-4.35m2.1-5.4a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </SearchFab>

      <Title>
        {editingFormId
          ? "Editar Formulário (HTML)"
          : "Criar Novo Formulário (HTML)"}
      </Title>

      <FormContainer>
        {/* Passo 1 */}
        <Section>
          <SectionTitle>Passo 1: Upload do Documento</SectionTitle>
          <SectionDescription>
            Envie um <strong>.docx</strong> para converter em HTML (somente para
            facilitar a edição). O template salvo conterá placeholders como{" "}
            <code>{"{{nome}}"}</code> e dados do motorista{" "}
            <code>{"{{driver.nome}}"}</code>. As imagens agora são anexadas no
            preenchimento e aparecem em <code>{"{{anexos}}"}</code>.
          </SectionDescription>

          <DocxUploader
            onFileUpload={handleFileUpload}
            onCancel={handleCancel}
          />
        </Section>

        {/* Passo 2 */}
        {content && (
          <Section ref={step2Ref}>
            <SectionTitle>Passo 2: Selecione os Campos</SectionTitle>
            <SectionDescription>
              Selecione um trecho do conteúdo abaixo para transformá-lo em uma
              variável de texto ou inserir o nome/ID do motorista. A primeira
              ocorrência selecionada será substituída.
            </SectionDescription>

            <ContentEditor
              ref={contentRef}
              tabIndex={-1}
              onMouseUp={handleTextSelection}
              dangerouslySetInnerHTML={{ __html: content }}
            />
          </Section>
        )}

        {/* Passo 3 */}
        <Section>
          <SectionTitle>Passo 3: Campos do Formulário</SectionTitle>
          <SectionDescription>Revise e configure os campos.</SectionDescription>

          {fields.length > 0 ? (
            <FieldList>
              {fields.map((field) => (
                <FieldItem key={field.id}>
                  <FieldName>
                    <strong>{field.name}</strong>{" "}
                    <small>
                      {field.type.toUpperCase()} • origem: “{field.originalText}
                      ”
                    </small>
                  </FieldName>

                  <FieldType>
                    <label>Tipo:</label>
                    <SelectField
                      value={field.type}
                      onChange={(e) =>
                        updateFieldType(field.id, e.target.value)
                      }
                    >
                      <option value="text">Texto</option>
                      <option value="number">Número</option>
                      <option value="date">Data</option>
                      <option value="email">Email</option>
                      <option value="select">Seleção</option>
                    </SelectField>
                  </FieldType>

                  <FieldActions>
                    <Button
                      label="Remover"
                      variant="secondary"
                      onClick={() => removeField(field.id)}
                      size="small"
                    />
                  </FieldActions>
                </FieldItem>
              ))}
            </FieldList>
          ) : (
            <EmptyState>
              <p>Nenhum campo adicionado ainda.</p>
              <p>Selecione um trecho do conteúdo para criar um campo.</p>
            </EmptyState>
          )}
        </Section>

        {/* Passo 4 */}
        {fields.length > 0 && (
          <Section>
            <SectionTitle>Passo 4: Finalizar</SectionTitle>
            <SectionDescription>
              {editingFormId
                ? "Atualize o nome e salve as alterações."
                : "Defina um nome e conclua o cadastro."}
            </SectionDescription>

            <FormGroup>
              <label>Nome do formulário:</label>
              <InputField
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ex.: Relatório de Ocorrência"
              />
              {formName.length > 0 && !nameIsValid && (
                <small style={{ color: "#b91c1c" }}>
                  O nome precisa ter pelo menos 3 caracteres.
                </small>
              )}
            </FormGroup>

            <FormActions>
              <Button
                label="Cancelar"
                variant="secondary"
                onClick={handleCancel}
              />
              <Button
                label={
                  isProcessing
                    ? "Salvando..."
                    : editingFormId
                    ? `Atualizar formulário #${editingFormId}`
                    : `Criar Formulário com ${fields.length} Campo(s)`
                }
                variant="primary"
                onClick={handleSave}
                disabled={isProcessing || fields.length === 0 || !nameIsValid}
              />
            </FormActions>
          </Section>
        )}
      </FormContainer>

      {/* Modal: Seleção de Campo */}
      {showSelectionModal && (
        <SelectionModal>
          <ModalContent>
            <ModalHeader>
              <h3>Criar Campo a partir de “{selectedText}”</h3>
            </ModalHeader>

            <ModalBody>
              <FormGroup>
                <label>Tipo de conteúdo:</label>
                <SelectField
                  value={fieldKind}
                  onChange={(e) => setFieldKind(e.target.value as FieldKind)}
                >
                  <option value="text">Texto</option>
                  <option value="driver">Dados do motorista</option>
                </SelectField>
              </FormGroup>

              {fieldKind === "driver" ? (
                <>
                  <FormGroup>
                    <label>Qual dado do motorista?</label>
                    <SelectField
                      value={driverKey}
                      onChange={(e) =>
                        setDriverKey(e.target.value as "nome" | "id")
                      }
                    >
                      <option value="nome">
                        Nome (<code>{"{{driver.nome}}"}</code>)
                      </option>
                      <option value="id">
                        ID (<code>{"{{driver.id}}"}</code>)
                      </option>
                    </SelectField>
                  </FormGroup>
                  <p style={{ fontSize: 12, opacity: 0.8 }}>
                    Este token será preenchido automaticamente quando você
                    escolher o motorista na tela inicial. Não cria um campo para
                    o usuário digitar.
                  </p>
                </>
              ) : (
                <>
                  <FormGroup>
                    <label>Nome da variável:</label>
                    <InputField
                      type="text"
                      value={newFieldName}
                      onChange={(e) => setNewFieldName(e.target.value)}
                      placeholder="ex.: dataNascimento"
                    />
                    <small style={{ opacity: 0.7 }}>
                      Será inserido como {"{{dataNascimento}}"}.
                    </small>
                  </FormGroup>

                  <FormGroup>
                    <label>Tipo de entrada:</label>
                    <SelectField
                      value={newFieldType}
                      onChange={(e) =>
                        setNewFieldType(e.target.value as FieldPrimitiveType)
                      }
                    >
                      <option value="text">Texto</option>
                      <option value="number">Número</option>
                      <option value="date">Data</option>
                      <option value="email">Email</option>
                      <option value="select">Seleção</option>
                    </SelectField>
                  </FormGroup>

                  <FormGroup>
                    <label>
                      <input
                        type="checkbox"
                        checked={isRequired}
                        onChange={(e) => setIsRequired(e.target.checked)}
                      />
                      Campo obrigatório
                    </label>
                  </FormGroup>

                  {newFieldType === "text" && !isRequired && (
                    <FormGroup>
                      <label>Valor padrão (se opcional):</label>
                      <InputField
                        type="text"
                        value={defaultValue}
                        onChange={(e) => setDefaultValue(e.target.value)}
                        placeholder="Ex.: Não informado"
                      />
                    </FormGroup>
                  )}

                  {fields.length > 0 && (
                    <PreviousVariables>
                      <h4>Reutilizar variável existente:</h4>
                      {fields.map((f) => (
                        <VariableItem key={f.id}>
                          <Button
                            label={`Usar "${f.name}" (${f.type})`}
                            variant="secondary"
                            size="small"
                            onClick={() => {
                              setNewFieldName(f.name);
                              setNewFieldType(f.type);
                            }}
                          />
                        </VariableItem>
                      ))}
                    </PreviousVariables>
                  )}
                </>
              )}
            </ModalBody>

            <ModalFooter>
              <div style={{ display: "flex", gap: 8, width: "100%" }}>
                <Button
                  label="Cancelar"
                  variant="secondary"
                  onClick={() => setShowSelectionModal(false)}
                  fullWidth
                />
                <Button
                  label={
                    fieldKind === "driver"
                      ? "Inserir dado do motorista"
                      : "Adicionar variável"
                  }
                  variant="primary"
                  onClick={addField}
                  fullWidth
                />
              </div>
            </ModalFooter>
          </ModalContent>
        </SelectionModal>
      )}

      {/* Modal: Busca de Formulários */}
      {showSearchModal && (
        <SelectionModal>
          <ModalContent>
            <ModalHeader>
              <h3>Pesquisar Formulários</h3>
            </ModalHeader>
            <ModalBody>
              <FormGroup>
                <label>Buscar por ID ou nome:</label>
                <InputField
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Ex.: 12 ou 'Relatório de Ocorrência'"
                />
              </FormGroup>

              <div style={{ display: "flex", gap: 8, margin: "8px 0 16px" }}>
                <Button
                  label="Todos os Formulários"
                  variant="secondary"
                  onClick={fetchAllForms}
                />
                <div
                  style={{
                    marginLeft: "auto",
                    fontSize: 12,
                    alignSelf: "center",
                    opacity: 0.7,
                  }}
                >
                  {searching ? "Buscando..." : `${results.length} item(s)`}
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 12,
                  overflow: "hidden",
                }}
              >
                {results.length === 0 ? (
                  <div style={{ padding: 12, fontSize: 14, opacity: 0.8 }}>
                    Nenhum formulário encontrado.
                  </div>
                ) : (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {results.map((r) => (
                      <li
                        key={r.id}
                        style={{
                          display: "flex",
                          gap: 12,
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "10px 12px",
                          borderTop: "1px solid #f1f5f9",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, lineHeight: 1.2 }}>
                            {r.nome}{" "}
                            <span style={{ opacity: 0.6 }}>· #{r.id}</span>
                          </div>
                          {r.criado_em && (
                            <div style={{ fontSize: 12, opacity: 0.7 }}>
                              Criado em:{" "}
                              {new Date(r.criado_em).toLocaleString()}
                            </div>
                          )}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            gap: 8,
                            alignItems: "center",
                          }}
                        >
                          {deleteConfirmId === r.id ? (
                            <>
                              <Button
                                label="Confirmar"
                                variant="primary"
                                size="small"
                                onClick={() => deleteForm(r.id)}
                              />
                              <Button
                                label="Cancelar"
                                variant="secondary"
                                size="small"
                                onClick={() => setDeleteConfirmId(null)}
                              />
                            </>
                          ) : (
                            <>
                              <Button
                                label="Editar"
                                variant="secondary"
                                size="small"
                                onClick={() => loadForEdit(r.id)}
                              />
                              <Button
                                label="Excluir"
                                variant="secondary"
                                size="small"
                                onClick={() => setDeleteConfirmId(r.id)}
                              />
                            </>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                label="Fechar"
                variant="secondary"
                onClick={() => setShowSearchModal(false)}
                fullWidth
              />
            </ModalFooter>
          </ModalContent>
        </SelectionModal>
      )}

      {/* Avisos */}
      {errorMsg && (
        <div style={errorStyle}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            Algo deu errado
          </div>
          <div>{errorMsg}</div>
          <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
            <Button
              label="Fechar"
              variant="secondary"
              onClick={() => setErrorMsg(null)}
              size="small"
            />
          </div>
        </div>
      )}

      {successInfo && (
        <div style={successStyle}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>
            {successInfo.mode === "updated"
              ? "Formulário atualizado!"
              : successInfo.mode === "deleted"
              ? "Formulário excluído!"
              : "Formulário criado!"}
          </div>
          <div>
            <strong>{successInfo.name}</strong>{" "}
            {successInfo.mode !== "deleted" && (
              <>
                • ID <strong>#{successInfo.id}</strong>
              </>
            )}
          </div>
          <div
            style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}
          >
            <Button
              label="Ir para seleção"
              variant="primary"
              onClick={() => setCurrentPage("add-form")}
              size="small"
            />
            <Button
              label="Fechar"
              variant="secondary"
              onClick={() => setSuccessInfo(null)}
              size="small"
            />
          </div>
        </div>
      )}

      {isProcessing && (
        <ProcessingOverlay>
          <div>Processando…</div>
        </ProcessingOverlay>
      )}
    </Container>
  );
};

export default NewForm;
