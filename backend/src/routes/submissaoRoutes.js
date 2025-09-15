// src/routes/submissaoRoutes.js
const express = require("express");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const crypto = require("crypto");
const PizZip = require("pizzip");
const DocxTemplater = require("docxtemplater");
const db = require("../db");
const { pathToFileURL } = require("url");

const router = express.Router();

/* =========================
 * Pastas & utilitários
 * ========================= */
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
const SUBMISSOES_DIR = path.join(UPLOADS_DIR, "submissoes");
const DEBUG_DIR = path.join(UPLOADS_DIR, "debug");
const DRAFTS_DIR = path.join(UPLOADS_DIR, "drafts");

const INLINE_IMAGES = (process.env.INLINE_IMAGES || "1") !== "0";

for (const dir of [UPLOADS_DIR, SUBMISSOES_DIR, DEBUG_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    "-" +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

function newErrorId() {
  return crypto.randomBytes(6).toString("hex");
}

function ensureWithinBaseDir(absPath, baseDir) {
  const abs = path.resolve(absPath);
  const base = path.resolve(baseDir);
  if (!abs.startsWith(base + path.sep)) {
    throw new Error("Caminho fora do diretório permitido");
  }
  return abs;
}

function toPublicUrl(absPath) {
  const abs = ensureWithinBaseDir(absPath, UPLOADS_DIR);
  const rel = abs.replace(path.resolve(UPLOADS_DIR), "").replace(/\\/g, "/");
  return `/uploads${rel}`;
}

/* =========================
 * Binários externos
 * ========================= */
function resolveSofficeBin() {
  if (process.env.LIBREOFFICE_BIN) return process.env.LIBREOFFICE_BIN;
  const candidates = [];
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
      "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe"
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/LibreOffice.app/Contents/MacOS/soffice",
      "/usr/local/bin/soffice",
      "/opt/homebrew/bin/soffice"
    );
  } else {
    candidates.push("/usr/bin/soffice", "/usr/local/bin/soffice");
  }
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return "soffice";
}

function resolveChromeExecutable() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const candidates = [];
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium"
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium"
    );
  }
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return null;
}

/* =========================
 * HTML templating helpers
 * ========================= */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getByPath(obj, key) {
  if (!key) return "";
  return key.split(".").reduce((acc, k) => {
    if (acc == null) return "";
    if (Object.prototype.hasOwnProperty.call(acc, k)) return acc[k];
    return "";
  }, obj);
}

const RAW_KEYS_WHITELIST = new Set(
  (process.env.RAW_HTML_KEYS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

function applyTemplate(html, data) {
  if (!html) return { html: "", unresolvedKeys: [] };

  const triple = /{{{\s*([\w.$]+)\s*}}}/g;
  const double = /{{\s*([\w.$]+)\s*}}/g;

  html = html.replace(triple, (_m, k) => {
    const v = getByPath(data, k);
    if (v == null) return "";
    if (!RAW_KEYS_WHITELIST.has(k)) return escapeHtml(String(v));
    return String(v);
  });

  html = html.replace(double, (_m, k) => {
    const v = getByPath(data, k);
    return v == null ? "" : escapeHtml(String(v));
  });

  const unresolved = [];
  const leftover = html.match(/{{{?\s*([\w.$]+)\s*}}}?/g);
  if (leftover) {
    for (const m of leftover) {
      const key = (m.match(/([\w.$]+)/) || [])[1];
      if (key) unresolved.push(key);
    }
  }
  return { html, unresolvedKeys: Array.from(new Set(unresolved)) };
}

/* =========================
 * Imagens helpers
 * ========================= */
function parseDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    throw new Error("dataUrl inválido");
  }
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) throw new Error("dataUrl malformado");
  const mime = m[1];
  const b64 = m[2];
  const buf = Buffer.from(b64, "base64");
  return { mime, buffer: buf };
}

function extFromMime(mime) {
  if (!mime) return "bin";
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  return "bin";
}

function toFileUrl(absPath) {
  return pathToFileURL(path.resolve(absPath)).href;
}

function mimeFromPath(p) {
  const ext = (path.extname(p) || "").toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "application/octet-stream";
}

function fileToDataUrl(abs) {
  const buf = fs.readFileSync(abs);
  const mime = mimeFromPath(abs);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

/** Caminho absoluto -> src (data: ou file://) */
function absToSrc(abs) {
  try {
    if (!fs.existsSync(abs)) {
      console.warn("[img] arquivo não encontrado:", abs);
      return "";
    }
    if (INLINE_IMAGES) return fileToDataUrl(abs);
    return toFileUrl(abs);
  } catch (e) {
    console.warn("[img] falha ao preparar src:", abs, e.message);
    return "";
  }
}

function injectImageSlots(html, savedImages) {
  if (!html || !savedImages?.length) return html;
  return html.replace(/{{\s*img:([\w\-]+)\s*}}/g, (_m, slot) => {
    const it = savedImages.find((x) => x.slot === slot || x.name === slot);
    if (!it) return "";
    const src = absToSrc(it.abs);
    return src ? `<img src="${src}" alt="${escapeHtml(slot)}" />` : "";
  });
}

function renderGalleryHTML(savedImages) {
  if (!savedImages?.length) return "";
  const items = savedImages
    .map((img) => {
      const src = absToSrc(img.abs);
      if (!src) return "";
      const cap = img.caption
        ? `<figcaption>${escapeHtml(img.caption)}</figcaption>`
        : "";
      return `<figure><img src="${src}" />${cap}</figure>`;
    })
    .filter(Boolean)
    .join("");
  return `<div class="evidence-grid">${items}</div>`;
}

function injectAnexos(html, anexosHTML) {
  if (!anexosHTML) return html.replace("{{anexos}}", "");
  return html.includes("{{anexos}}")
    ? html.replace("{{anexos}}", anexosHTML)
    : html + anexosHTML;
}

function loadDraftJson(draftId) {
  const dir = path.join(DRAFTS_DIR, draftId);
  const jsonPath = path.join(dir, "draft.json");
  if (!fs.existsSync(jsonPath)) return null;
  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const draft = JSON.parse(raw);
    draft._dir = dir;
    return draft;
  } catch {
    return null;
  }
}

/* =========================
 * Puppeteer (singleton)
 * ========================= */
let browserSingleton = null;
async function getBrowser() {
  let puppeteer;
  try {
    puppeteer = require("puppeteer");
  } catch {
    try {
      puppeteer = require("puppeteer-core");
    } catch {
      const e = new Error(
        "Puppeteer não está instalado. Instale 'puppeteer' ou 'puppeteer-core' e configure PUPPETEER_EXECUTABLE_PATH."
      );
      e.code = "PUPPETEER_MISSING";
      throw e;
    }
  }

  if (browserSingleton && browserSingleton.process()?.pid)
    return browserSingleton;

  const executablePath = resolveChromeExecutable() || undefined;
  browserSingleton = await puppeteer.launch({
    headless: "new",
    executablePath,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--allow-file-access-from-files",
      "--disable-web-security",
    ],
  });
  return browserSingleton;
}

// warmup para reduzir cold-start
(async () => {
  try {
    await getBrowser();
    console.log("[pdf] browser pronto");
  } catch (e) {
    console.warn("[pdf] warmup falhou:", e.message);
  }
})();

/* =========================
 * HTML → PDF
 * ========================= */
async function htmlToPdfFile({
  html,
  css = "",
  pdfOptions = {},
  timeoutMs = 45_000,
  outputDir,
}) {
  const t0 = Date.now();
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setDefaultNavigationTimeout(timeoutMs);
    await page.setDefaultTimeout(timeoutMs);

    const fullHtml = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <style>
            @page { size: A4; margin: 20mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            ${css || ""}
          </style>
        </head>
        <body>${html}</body>
      </html>
    `;

    await page.setContent(fullHtml, { waitUntil: "domcontentloaded" });

    await page.evaluate(async (maxWaitMs) => {
      const imgs = Array.from(document.images);
      const wait = (img) =>
        new Promise((res) => {
          if (img.complete && img.naturalWidth > 0) return res(null);
          const t = setTimeout(() => res(null), maxWaitMs);
          img.onload = () => {
            clearTimeout(t);
            res(null);
          };
          img.onerror = () => {
            clearTimeout(t);
            res(null);
          };
        });
      await Promise.all(imgs.map(wait));
    }, 8000);

    const outPath = path.join(
      outputDir || SUBMISSOES_DIR,
      `html-${nowStamp()}-${Math.random().toString(36).slice(2)}.pdf`
    );

    await page.pdf({
      path: outPath,
      format: "A4",
      printBackground: true,
      ...pdfOptions,
    });

    console.log("[pdf] gerado em", Date.now() - t0, "ms:", outPath);
    return outPath;
  } finally {
    try {
      await page.close();
    } catch {}
  }
}

/* =========================
 * DOCX helpers
 * ========================= */
function tryOpenDocxOrThrow(docxPath) {
  if (!docxPath || !fs.existsSync(docxPath)) {
    const err = new Error(`Arquivo inexistente: ${docxPath || "(vazio)"}`);
    err.code = "ENOENT";
    throw err;
  }
  const bin = fs.readFileSync(docxPath, "binary");
  let zip;
  try {
    zip = new PizZip(bin);
  } catch (e) {
    const err = new Error(
      `DOCX inválido/corrompido em "${docxPath}": ${e.message}`
    );
    err.cause = e;
    throw err;
  }
  const docXml = zip.file("word/document.xml");
  if (!docXml) {
    const err = new Error(`word/document.xml ausente em "${docxPath}"`);
    err.code = "MISSING_PART";
    throw err;
  }
  try {
    docXml.asText();
  } catch (e) {
    const err = new Error(
      `Malformed xml ao ler "word/document.xml" de "${docxPath}": ${e.message}`
    );
    err.cause = e;
    throw err;
  }
  return { zip };
}

async function renderDocxChecked(docxPath, data) {
  const { zip } = tryOpenDocxOrThrow(docxPath);

  let doc;
  try {
    doc = new DocxTemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => "",
    });
  } catch (e) {
    const err = new Error(`Falha ao inicializar Docxtemplater: ${e.message}`);
    err.cause = e;
    throw err;
  }

  const safeData = {};
  for (const [k, v] of Object.entries(data || {})) {
    safeData[k] = v == null ? "" : typeof v === "object" ? String(v) : v;
  }

  try {
    doc.render(safeData);
  } catch (e) {
    try {
      const xml = doc.getZip().file("word/document.xml").asText();
      const debugFile = path.join(
        DEBUG_DIR,
        `document-${nowStamp()}-${path.basename(docxPath)}.xml`
      );
      fs.writeFileSync(debugFile, xml, "utf8");
      console.warn("[templating] Salvou XML de debug em:", debugFile);
    } catch {}
    const details =
      (e?.properties?.errors || []).map(
        (er) => er?.properties?.explanation || er?.message
      ) || [];
    const err = new Error(`Falha ao preencher DOCX: ${e.message}`);
    err.details = details;
    err.cause = e;
    throw err;
  }

  const buf = doc.getZip().generate({ type: "nodebuffer" });
  const outPath = docxPath.replace(/\.docx$/i, `.${Date.now()}.filled.docx`);
  fs.writeFileSync(outPath, buf);
  return outPath;
}

function docxToPdf(docxPath, { timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const outDir = path.dirname(docxPath);
    const soffice = resolveSofficeBin();
    const p = spawn(
      soffice,
      ["--headless", "--convert-to", "pdf", "--outdir", outDir, docxPath],
      { stdio: "ignore" }
    );

    let killed = false;
    const to = setTimeout(() => {
      killed = true;
      try {
        p.kill("SIGKILL");
      } catch {}
      reject(new Error("LibreOffice timeout"));
    }, timeoutMs);

    p.on("error", (err) => {
      clearTimeout(to);
      reject(err);
    });
    p.on("exit", (code) => {
      clearTimeout(to);
      if (killed) return;
      if (code !== 0) return reject(new Error(`LibreOffice exit code ${code}`));
      const pdfPath = docxPath.replace(/\.docx$/i, ".pdf");
      if (!fs.existsSync(pdfPath)) return reject(new Error("PDF não gerado"));
      resolve(pdfPath);
    });
  });
}

/* =========================
 * HTML de anexos (com caption + link)
 * ========================= */
function buildAnexosHTMLFromItems(items) {
  if (!items?.length) return "";

  const figs = items
    .map((it) => {
      const src = absToSrc(it.abs);
      if (!src) return "";
      const link = it.linkHref
        ? `<a class="link-chip" href="${escapeHtml(
            it.linkHref
          )}" target="_blank" rel="noopener">
             ${escapeHtml(it.linkText || "abrir")}
           </a>`
        : "";
      const cap = it.caption
        ? `<figcaption>${escapeHtml(it.caption)}</figcaption>`
        : "";

      return `
      <figure class="anexo">
        ${link}
        <img src="${src}" alt="" />
        ${cap}
      </figure>`;
    })
    .filter(Boolean)
    .join("\n");

  if (!figs) return "";

  return `
<section class="anexos" style="page-break-before:always">
  <div class="anexos-list">
    ${figs}
  </div>
</section>
<style>
  .anexos-list{ display:flex; flex-direction:column; gap:14px; }
  .anexo{ position:relative; margin:0; break-inside:avoid; page-break-inside:avoid; }
  .anexo img{ display:block; width:100%; height:auto; object-fit:contain; max-height:257mm; }
  .anexo figcaption{ font-size:12px; color:#555; margin-top:6px; }
  .link-chip{
    position:absolute; top:8px; left:8px;
    background:rgba(0,0,0,.65); color:#fff; padding:4px 8px;
    border-radius:6px; font-size:12px; text-decoration:none;
  }
</style>`;
}

/* =========================
 * POST /api/submissoes
 * ========================= */
router.post("/", async (req, res) => {
  res.setTimeout(120_000);

  const errorId = newErrorId();
  const t0 = Date.now();

  try {
    const {
      formularioId,
      respostas,
      motoristaId,
      motoristaNome,
      imagens, // dataURLs (opcional)
      draftId, // integra anexos do draft
    } = req.body;

    if (!formularioId || !Array.isArray(respostas)) {
      return res.status(400).json({
        error: "formularioId e respostas são obrigatórios",
        errorId,
      });
    }

    const form = await db.getAsync(`SELECT * FROM formularios WHERE id = ?`, [
      formularioId,
    ]);
    if (!form) {
      return res
        .status(404)
        .json({ error: "Formulário não encontrado", errorId });
    }

    // dados para placeholders
    const data = {};
    for (const r of respostas) {
      if (!r || !r.name) continue;
      const v = r.value;
      data[r.name] =
        v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    }
    data.driver = { id: motoristaId || "", nome: motoristaNome || "" };

    // diretório de trabalho
    const runDir = path.join(
      SUBMISSOES_DIR,
      `${nowStamp()}-${Math.random().toString(36).slice(2, 6)}`
    );
    if (!fs.existsSync(runDir)) fs.mkdirSync(runDir, { recursive: true });

    // imagens enviadas nesta submissão
    const savedImages = [];
    if (Array.isArray(imagens)) {
      for (let i = 0; i < imagens.length; i++) {
        const img = imagens[i] || {};
        if (!img.dataUrl) continue;
        try {
          const { mime, buffer } = parseDataUrl(img.dataUrl);
          const ext = extFromMime(img.mime || mime);
          const baseName = (img.name || `img-${i}`).replace(/[^\w\-]+/g, "_");
          const filename = `${baseName}.${ext}`;
          const abs = path.join(runDir, filename);
          fs.writeFileSync(abs, buffer);
          savedImages.push({
            abs,
            publicUrl: toPublicUrl(abs),
            name: baseName,
            slot: img.slot || null,
            caption: img.caption || "",
          });
        } catch (e) {
          console.warn(`[${errorId}] Ignorando imagem ${i}:`, e.message);
        }
      }
    }

    // ======= FLUXO HTML =======
    let finalAbsPath;
    if (form.template_type === "html" && form.html_template_id) {
      const tpl = await db.getAsync(
        `SELECT * FROM html_templates WHERE id = ?`,
        [form.html_template_id]
      );
      if (!tpl) {
        return res
          .status(400)
          .json({ error: "Template HTML não vinculado/encontrado", errorId });
      }

      let htmlSource = (tpl.html || "").trim();
      let css = tpl.css || "";
      if (!htmlSource) {
        return res.status(400).json({ error: "Template HTML vazio", errorId });
      }

      // anexos do draft (com meta)
      let anexosItems = [];
      if (draftId) {
        const draft = loadDraftJson(String(draftId));
        if (!draft) {
          return res
            .status(404)
            .json({ error: "Draft não encontrado", errorId });
        }
        const atts = Array.isArray(draft.attachments) ? draft.attachments : [];
        anexosItems = atts.map((a) => ({
          abs: path.join(draft._dir, a.file),
          caption: a.caption || "",
          linkHref: a.linkHref || "",
          linkText: a.linkText || "",
        }));
      }

      // também incluir imagens desta submissão (sem link por padrão)
      anexosItems.push(
        ...savedImages.map((x) => ({
          abs: x.abs,
          caption: x.caption || "",
          linkHref: "",
          linkText: "",
        }))
      );

      // monta bloco de anexos e injeta
      const anexosHTML = buildAnexosHTMLFromItems(anexosItems);
      htmlSource = injectAnexos(htmlSource, anexosHTML);

      // slots posicionados {{img:slot}}
      htmlSource = injectImageSlots(htmlSource, savedImages);

      // galeria auxiliar
      const galleryHtml = renderGalleryHTML(savedImages);
      const dataPlus = { ...data, imgs: { gallery: galleryHtml } };

      // css auxiliar
      css += `
        .evidence-grid {
          display: grid; grid-template-columns: repeat(2, 1fr);
          gap: 12px; margin-top: 12px;
        }
        .evidence-grid figure { margin: 0; }
        .evidence-grid img { width: 100%; height: auto; display: block; }
        .evidence-grid figcaption { font-size: 12px; color: #555; margin-top: 4px; }
      `;

      const { html: htmlFilled, unresolvedKeys } = applyTemplate(
        htmlSource,
        dataPlus
      );

      const missing = unresolvedKeys.filter((k) => k !== "anexos");
      if (missing.length) {
        return res.status(400).json({
          error: "Existem variáveis não resolvidas no template HTML",
          missing,
          errorId,
        });
      }

      try {
        const pdfPath = await htmlToPdfFile({
          html: htmlFilled,
          css,
          timeoutMs: 45_000,
          outputDir: runDir,
        });
        finalAbsPath = ensureWithinBaseDir(pdfPath, UPLOADS_DIR);
      } catch (e) {
        console.error(`[${errorId}] Falha HTML→PDF:`, e.message);
        return res.status(500).json({
          error:
            "Falha ao gerar PDF via HTML. Garanta 'puppeteer' (ou 'puppeteer-core' + PUPPETEER_EXECUTABLE_PATH) instalado e acessível.",
          message: e.message,
          errorId,
        });
      }
    }
    // ======= FLUXO DOCX =======
    else {
      const tpl = await db.getAsync(`SELECT * FROM templates WHERE id = ?`, [
        form.template_id,
      ]);
      if (!tpl) {
        return res.status(400).json({
          error: "Template DOCX não vinculado ao formulário",
          errorId,
        });
      }

      const primaryPath = tpl.path_marked || tpl.path;
      const fallbackPath = tpl.path;

      let filledDocx;
      try {
        filledDocx = await renderDocxChecked(primaryPath, data);
      } catch (e) {
        const sameAsOriginal =
          primaryPath &&
          fallbackPath &&
          path.resolve(primaryPath) === path.resolve(fallbackPath);
        if (!sameAsOriginal && fallbackPath) {
          console.warn(
            `[${errorId}] Falha primário, tentando fallback no original:`,
            e.message
          );
          try {
            filledDocx = await renderDocxChecked(fallbackPath, data);
          } catch (e2) {
            const payload = {
              error: "Falha ao preencher DOCX",
              message: e2.message,
              errorId,
            };
            if (Array.isArray(e2.details) && e2.details.length) {
              payload.details = e2.details;
            }
            return res.status(400).json(payload);
          }
        } else {
          const payload = {
            error: "Falha ao preencher DOCX",
            message: e.message,
            errorId,
          };
          if (Array.isArray(e.details) && e.details.length) {
            payload.details = e.details;
          }
          return res.status(400).json(payload);
        }
      }

      try {
        const pdfPath = await docxToPdf(filledDocx, { timeoutMs: 30_000 });
        const dest = path.join(
          runDir,
          `${Date.now()}-${path.basename(pdfPath)}`
        );
        fs.copyFileSync(pdfPath, dest);
        finalAbsPath = ensureWithinBaseDir(dest, UPLOADS_DIR);
      } catch (e) {
        console.warn(`[${errorId}] Erro ao converter para PDF:`, e.message);
        const dest = path.join(
          runDir,
          `${Date.now()}-${path.basename(filledDocx)}`
        );
        fs.copyFileSync(filledDocx, dest);
        finalAbsPath = ensureWithinBaseDir(dest, UPLOADS_DIR);
      }
    }

    if (!finalAbsPath || !fs.existsSync(finalAbsPath)) {
      return res.status(500).json({ error: "PDF não foi gerado", errorId });
    }

    const publicUrl = toPublicUrl(finalAbsPath);
    const r = await db.runAsync(
      `INSERT INTO submissoes (formulario_id, respostas, arquivo_pdf)
       VALUES (?, ?, ?)`,
      [formularioId, JSON.stringify(respostas || []), publicUrl]
    );
    const saved = await db.getAsync(`SELECT * FROM submissoes WHERE id = ?`, [
      r.lastID,
    ]);

    console.log(
      `[submissao] ok em ${Date.now() - t0}ms → id=${saved.id} ${publicUrl}`
    );
    return res.status(201).json({ id: saved.id, arquivo_pdf: publicUrl });
  } catch (e) {
    const id = newErrorId();
    console.error(`[${id}]`, e);
    return res.status(500).json({ error: e.message, errorId: id });
  }
});

/* =========================
 * GET /api/submissoes/:id/pdf
 * ========================= */
router.get("/:id/pdf", async (req, res) => {
  const errorId = newErrorId();
  try {
    const s = await db.getAsync(
      `SELECT arquivo_pdf FROM submissoes WHERE id = ?`,
      [req.params.id]
    );
    if (!s || !s.arquivo_pdf)
      return res.status(404).json({ error: "Arquivo não encontrado", errorId });

    const abs = ensureWithinBaseDir(
      path.resolve(__dirname, "../../", s.arquivo_pdf.replace(/^\//, "")),
      UPLOADS_DIR
    );
    if (!fs.existsSync(abs))
      return res.status(404).json({ error: "Arquivo não existe", errorId });

    const lower = abs.toLowerCase();
    let type = "application/octet-stream";
    if (lower.endsWith(".pdf")) type = "application/pdf";
    else if (lower.endsWith(".docx"))
      type =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    else if (lower.endsWith(".html")) type = "text/html; charset=utf-8";

    res.setHeader("Content-Type", type);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${path.basename(abs)}"`
    );
    fs.createReadStream(abs).pipe(res);
  } catch (e) {
    console.error(`[${errorId}]`, e);
    res.status(500).json({ error: e.message, errorId });
  }
});

module.exports = router;
