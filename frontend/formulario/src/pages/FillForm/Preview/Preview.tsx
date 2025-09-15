// src/pages/Preview/Preview.tsx
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  Container,
  Title,
  Toolbar,
  Tabs,
  TabButton,
  ViewerBox,
  Actions,
} from "./styles";
import Button from "../../../components/Button/Button";
import type { Page, PreviewPdfItem } from "../../../types";

interface PreviewProps {
  setCurrentPage: (page: Page) => void;
  items: PreviewPdfItem[]; // [{ url, driver:{id,name}, formName? }]
  clearPreview: () => void;
}

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const API_ORIGIN = (() => {
  try {
    const u = new URL(API_URL);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "http://localhost:4000";
  }
})();

// normaliza /uploads/... para absoluto
function normalizeUrl(u?: string): string {
  if (!u) return "";
  if (
    u.startsWith("http://") ||
    u.startsWith("https://") ||
    u.startsWith("blob:")
  )
    return u;
  // assume caminho do backend
  return `${API_ORIGIN}${u.startsWith("/") ? "" : "/"}${u}`;
}

// nome de arquivo seguro
function safeFilename(s: string, fallback = "arquivo") {
  const base = (s || fallback).replace(/[\\/:*?"<>|]+/g, "_").trim();
  return base.length ? base : fallback;
}

const Preview: React.FC<PreviewProps> = ({
  setCurrentPage,
  items,
  clearPreview,
}) => {
  const [active, setActive] = useState(0);

  // itens com URLs absolutas
  const normalizedItems = useMemo(
    () =>
      (items || []).map((it) => ({
        ...it,
        url: normalizeUrl(it.url),
      })),
    [items]
  );

  // se items mudar e o índice sair do range, reseta
  useEffect(() => {
    if (active >= normalizedItems.length) setActive(0);
  }, [normalizedItems, active]);

  // limpa blob URLs de origem externa (criados por você) ao desmontar
  useEffect(() => {
    return () => {
      normalizedItems.forEach((i) => {
        if (i.url?.startsWith("blob:")) URL.revokeObjectURL(i.url);
      });
    };
  }, [normalizedItems]);

  const current = normalizedItems[active];
  const formName = normalizedItems[0]?.formName || "Formulário";

  const handleOpenNewTab = useCallback(() => {
    if (!current?.url) return;
    // #view=FitH é suportado na maioria dos viewers built-in
    window.open(`${current.url}#view=FitH`, "_blank", "noopener,noreferrer");
  }, [current]);

  const handleDownload = useCallback(async () => {
    if (!current?.url) return;

    // Se já é blob: baixa direto
    if (current.url.startsWith("blob:")) {
      const a = document.createElement("a");
      a.href = current.url;
      a.download = safeFilename(
        `${formName} - ${current.driver.name}.pdf`,
        "documento.pdf"
      );
      a.rel = "noopener";
      a.click();
      return;
    }

    // Cross-origin: baixa via fetch → blob
    try {
      const resp = await fetch(current.url, { credentials: "omit" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = safeFilename(
        `${formName} - ${current.driver.name}.pdf`,
        "documento.pdf"
      );
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    } catch (e) {
      // fallback: tenta abrir em nova aba; usuário pode salvar pelo viewer
      window.open(current.url, "_blank", "noopener,noreferrer");
    }
  }, [current, formName]);

  // Acessibilidade: navegação por teclado nas abas
  const onTabsKeyDown = (e: React.KeyboardEvent) => {
    if (!normalizedItems.length) return;
    if (e.key === "ArrowRight") {
      setActive((i) => (i + 1) % normalizedItems.length);
    } else if (e.key === "ArrowLeft") {
      setActive(
        (i) => (i - 1 + normalizedItems.length) % normalizedItems.length
      );
    }
  };

  if (!normalizedItems.length) {
    return (
      <Container>
        <Title>Nenhum PDF para pré-visualizar</Title>
        <Button
          label="Voltar ao início"
          variant="secondary"
          onClick={() => setCurrentPage("home")}
        />
      </Container>
    );
  }

  return (
    <Container>
      <Title>
        Prévia de PDF — {formName}{" "}
        <small>• {normalizedItems.length} motorista(s)</small>
      </Title>

      <Toolbar>
        <Tabs role="tablist" aria-label="Motoristas" onKeyDown={onTabsKeyDown}>
          {normalizedItems.map((p, idx) => (
            <TabButton
              role="tab"
              aria-selected={idx === active}
              aria-controls={`pdf-panel-${idx}`}
              id={`pdf-tab-${idx}`}
              key={`${p.driver.id}-${idx}`}
              className={idx === active ? "active" : ""}
              onClick={() => setActive(idx)}
              title={`${p.driver.name} (${p.driver.id})`}
            >
              {p.driver.name}
            </TabButton>
          ))}
        </Tabs>

        <Actions>
          <Button
            label="Abrir em nova aba"
            variant="secondary"
            onClick={handleOpenNewTab}
          />
          <Button
            label="Baixar PDF"
            variant="secondary"
            onClick={handleDownload}
          />
          <Button
            label="Concluir"
            variant="primary"
            onClick={() => {
              clearPreview();
              setCurrentPage("history");
            }}
          />
        </Actions>
      </Toolbar>

      <ViewerBox
        id={`pdf-panel-${active}`}
        role="tabpanel"
        aria-labelledby={`pdf-tab-${active}`}
      >
        {/* Alguns navegadores preferem <embed>; manter os dois fallbacks ajuda */}
        {current?.url ? (
          <object data={`${current.url}#view=FitH`} type="application/pdf">
            <iframe
              src={`${current.url}#view=FitH`}
              title="Prévia do PDF"
              style={{ width: "100%", height: "100%", border: 0 }}
            />
          </object>
        ) : (
          <div style={{ padding: 16 }}>Arquivo indisponível.</div>
        )}
      </ViewerBox>
    </Container>
  );
};

export default Preview;
