// src/components/Attachments/Attachments.tsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Box,
  TopRow,
  Counter,
  DropArea,
  ErrorBanner,
  ActionsRow,
  UploadButton,
  Hint,
  EmptyState,
  Grid,
  Card,
  Thumb,
  CaptionInput,
  RemoveBtn,
} from "./styles";

type AttachmentItem = {
  file: string;
  url: string;
  mime: string;
  size: number;
  width?: number | null;
  height?: number | null;
  caption?: string | null;
  created_at?: string;
  linkHref?: string | null;
  linkText?: string | null;
};

type Props = {
  apiUrl: string;
  draftId: number | string;
  maxFiles?: number;
  maxPerFileMB?: number;
  maxTotalMB?: number;
  onChange?: (items: AttachmentItem[]) => void;
};

function formatBytes(b: number) {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(1)} ${u[i]}`;
}

const UPLOAD_FIELD_NAME = "files"; // <- backend espera 'files'

const Attachments: React.FC<Props> = ({
  apiUrl,
  draftId,
  maxFiles = 30,
  maxPerFileMB = 8,
  maxTotalMB = 40,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const [queue, setQueue] = useState<File[]>([]);
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalBytesPersisted = useMemo(
    () => items.reduce((acc, it) => acc + (it.size || 0), 0),
    [items]
  );
  const totalBytesQueued = useMemo(
    () => queue.reduce((a, f) => a + f.size, 0),
    [queue]
  );

  // ----- carregar anexos existentes -----
  const loadFromServer = useCallback(async (): Promise<AttachmentItem[]> => {
    if (!draftId) return [];
    try {
      const r = await fetch(
        `${apiUrl}/drafts/${encodeURIComponent(String(draftId))}/attachments`,
        {
          headers: { Accept: "application/json" },
          cache: "no-store",
          credentials: "include",
        }
      );
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      const j = await r.json();
      const arr: AttachmentItem[] = Array.isArray(j) ? j : j.items || [];
      setItems(arr);
      onChange?.(arr);
      return arr;
    } catch (e) {
      console.error("[attachments] list error:", e);
      setItems([]);
      onChange?.([]);
      return [];
    }
  }, [apiUrl, draftId, onChange]);

  useEffect(() => {
    loadFromServer();
  }, [loadFromServer]);

  // ----- escolher arquivos -----
  const chooseFiles = () => inputRef.current?.click();

  const onFilesChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const list = Array.from(e.target.files || []);
    e.currentTarget.value = ""; // permite re-escolher o mesmo arquivo depois
    if (list.length === 0) return;

    const next: File[] = [];
    let err: string | null = null;

    const perFileLimit = maxPerFileMB * 1024 * 1024;
    const totalLimit = maxTotalMB * 1024 * 1024;

    let projectedTotal =
      totalBytesPersisted + queue.reduce((a, f) => a + f.size, 0);

    for (const f of list) {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) {
        err = "Apenas PNG, JPEG ou WEBP são permitidos.";
        continue;
      }
      if (f.size > perFileLimit) {
        err = `Arquivo acima do limite de ${maxPerFileMB} MB: ${f.name}`;
        continue;
      }
      if (items.length + queue.length + next.length >= maxFiles) {
        err = `Limite de ${maxFiles} imagens atingido.`;
        break;
      }
      if (projectedTotal + f.size > totalLimit) {
        err = `Limite total de ${maxTotalMB} MB excedido.`;
        break;
      }
      projectedTotal += f.size;
      next.push(f);
    }

    setQueue((prev) => [...prev, ...next]);
    setError(err);
  };

  // ----- upload -----
  const doUpload = async () => {
    if (!draftId) {
      setError("Rascunho ainda não inicializado.");
      return;
    }
    if (queue.length === 0) {
      setError("Nenhum arquivo selecionado.");
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      const beforeCount = items.length;

      const fd = new FormData();
      for (const f of queue) {
        fd.append(UPLOAD_FIELD_NAME, f); // apenas 'files'
      }

      const r = await fetch(
        `${apiUrl}/drafts/${encodeURIComponent(String(draftId))}/attachments`,
        { method: "POST", body: fd, credentials: "include" }
      );

      if (r.status === 413) {
        let msg = "Limite de anexos ultrapassado.";
        try {
          const j = await r.json();
          if (j?.error)
            msg = `${j.error} (max ${j.maxFiles} arquivos / ${j.maxTotalMB} MB)`;
        } catch {}
        throw new Error(msg);
      }

      if (!r.ok) {
        // backend pode devolver JSON {error: "..."} ou texto simples
        let msg = await r.text();
        try {
          const j = JSON.parse(msg);
          msg = j?.error || msg;
        } catch {}
        throw new Error(msg || "Falha ao enviar imagens.");
      }

      const after = await loadFromServer();
      if (after.length <= beforeCount) {
        throw new Error(
          'Envio concluído, mas nenhum anexo foi salvo. Confirme se o backend usa upload.array("files") e se os cookies/sessão estão válidos.'
        );
      }

      setQueue([]); // sucesso confirmado -> limpa fila
    } catch (e: any) {
      console.error("[attachments] upload error:", e);
      setError(e?.message || "Falha ao enviar imagens.");
    } finally {
      setIsUploading(false);
    }
  };

  // ----- remover -----
  const removeItem = async (file: string) => {
    try {
      const r = await fetch(
        `${apiUrl}/drafts/${encodeURIComponent(
          String(draftId)
        )}/attachments/${encodeURIComponent(file)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (!r.ok) throw new Error(await r.text());
      setItems((prev) => {
        const next = prev.filter((it) => it.file !== file);
        onChange?.(next);
        return next;
      });
    } catch (e: any) {
      console.error("[attachments] delete error:", e);
      setError(e?.message || "Falha ao remover anexo.");
    }
  };

  // ----- UI -----
  const selectedInfo =
    queue.length > 0
      ? `${queue.length} arquivo(s) selecionado(s).`
      : "Nenhum arquivo selecionado.";

  const updateMeta = async (
    file: string,
    patch: Partial<{ caption: string; linkHref: string; linkText: string }>
  ) => {
    try {
      const r = await fetch(
        `${apiUrl}/drafts/${encodeURIComponent(
          String(draftId)
        )}/attachments/${encodeURIComponent(file)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      if (!r.ok) throw new Error(await r.text());
      const updated: AttachmentItem = await r.json();
      setItems((prev) =>
        prev.map((it) => (it.file === file ? { ...it, ...updated } : it))
      );
      onChange?.(items);
    } catch (e: any) {
      setError(e?.message || "Falha ao atualizar metadados.");
    }
  };

  return (
    <Box>
      <TopRow>
        <strong>Anexos (imagens)</strong>
        <Counter title="Persistidos / Limite • Bytes persistidos / Limite">
          {items.length}/{maxFiles} • {formatBytes(totalBytesPersisted)}/
          {maxTotalMB} MB
          {queue.length > 0 && (
            <>
              {" "}
              (+{queue.length} pendente • +{formatBytes(totalBytesQueued)})
            </>
          )}
        </Counter>
      </TopRow>

      <Hint>PNG, JPEG ou WEBP. Eles aparecerão abaixo do texto no PDF.</Hint>

      <DropArea
        role="button"
        onClick={chooseFiles}
        title="Clique para escolher imagens"
      >
        {selectedInfo}
      </DropArea>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <ActionsRow>
        <UploadButton
          disabled={queue.length === 0 || isUploading}
          onClick={doUpload}
          title="Enviar arquivos selecionados"
        >
          {isUploading ? "Enviando..." : "Enviar imagens"}
        </UploadButton>
        <span>
          Limites: até {maxFiles} arquivos • {maxPerFileMB} MB por arquivo •{" "}
          {maxTotalMB} MB no total
        </span>
      </ActionsRow>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={onFilesChosen}
        style={{ display: "none" }}
      />

      {items.length === 0 ? (
        <EmptyState>
          Nenhuma imagem anexada ainda.
          <br />
          Clique em <strong>Enviar imagens</strong> para começar.
        </EmptyState>
      ) : (
        <Grid>
          {items.map((it) => (
            <Card key={it.file}>
              <Thumb src={it.url} alt={it.file} />

              <CaptionInput
                placeholder="Legenda (opcional)"
                defaultValue={it.caption ?? ""}
                onBlur={(e) => updateMeta(it.file, { caption: e.target.value })}
              />

              {/* NOVO: URL do link */}
              <CaptionInput
                placeholder="Link (opcional) — https://exemplo.com"
                defaultValue={it.linkHref ?? ""}
                onBlur={(e) =>
                  updateMeta(it.file, { linkHref: e.target.value.trim() })
                }
              />

              {/* NOVO: texto que aparece sobre a imagem no PDF */}
              <CaptionInput
                placeholder='Texto do link (ex.: "abrir laudo")'
                defaultValue={it.linkText ?? ""}
                onBlur={(e) =>
                  updateMeta(it.file, { linkText: e.target.value })
                }
              />

              <RemoveBtn onClick={() => removeItem(it.file)}>Remover</RemoveBtn>
            </Card>
          ))}
        </Grid>
      )}
    </Box>
  );
};

export default Attachments;
