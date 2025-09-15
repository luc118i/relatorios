// src/routes/templateRoutes.js
const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const mammoth = require("mammoth");
const db = require("../db");

const router = express.Router();

/* ===================== uploads ===================== */
const UPLOAD_DIR = path.resolve(__dirname, "../../uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ts = Date.now();
    const safe = file.originalname.replace(/[^\w.\-]+/g, "_");
    cb(null, `${ts}__${safe}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (_req, file, cb) => {
    const isHtml =
      /text\/html/i.test(file.mimetype) || /\.html?$/i.test(file.originalname);
    const isDocx =
      /vnd\.openxmlformats-officedocument\.wordprocessingml\.document/i.test(
        file.mimetype
      ) || /\.docx$/i.test(file.originalname);
    if (!isHtml && !isDocx)
      return cb(new Error("Arquivo deve ser .html ou .docx"));
    cb(null, true);
  },
});

/* ===================== utils ===================== */
const newErrorId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const s = (v, def = "") => (v == null ? def : String(v));

function stripScripts(html) {
  return html
    ? html.replace(/<script\b[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    : html;
}

function parseMeta(row) {
  if (!row || row.meta == null) return null;
  if (typeof row.meta !== "string") return row.meta;
  try {
    return JSON.parse(row.meta);
  } catch {
    return row.meta;
  }
}
function normalizeMetaForDb(metaIn) {
  if (metaIn == null) return null;
  if (typeof metaIn === "string") {
    try {
      JSON.parse(metaIn);
      return metaIn;
    } catch {
      return JSON.stringify({ note: metaIn });
    }
  }
  return JSON.stringify(metaIn);
}

const DEFAULT_GALLERY_CSS = `
/* Evidences grid (imagens coladas / {{img:slot}} / {{{imgs.gallery}}}) */
.evidence-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin:12px 0}
.evidence-grid figure{border:1px solid #e5e7eb;border-radius:8px;padding:8px;background:#fff}
.evidence-grid img{max-width:100%;height:auto;display:block;border-radius:4px}
.evidence-grid figcaption{font-size:12px;color:#6b7280;margin-top:4px;word-break:break-word}
`;

/** Extrai placeholders do HTML: {{chave}}, {{{chave}}}, {{img:slot}} */
function detectPlaceholders(html) {
  if (!html) return { textFields: [], imageSlots: [] };

  // Suporta letras, números, underscore, hífen, ponto e dois-pontos (para img:)
  const triple = /{{{\s*([a-zA-Z0-9_.:-]+)\s*}}}/g;
  const double = /{{\s*([a-zA-Z0-9_.:-]+)\s*}}/g;

  const keys = new Set();

  let m;
  while ((m = triple.exec(html))) keys.add(m[1]);
  while ((m = double.exec(html))) keys.add(m[1]);

  const textFields = [];
  const imageSlots = [];

  for (const k of keys) {
    if (k.toLowerCase().startsWith("img:")) {
      const name = k.slice(4).trim();
      if (name) imageSlots.push(name);
    } else {
      textFields.push(k);
    }
  }

  // únicos + ordenados
  const uniq = (arr) =>
    Array.from(new Set(arr)).sort((a, b) => a.localeCompare(b));
  return { textFields: uniq(textFields), imageSlots: uniq(imageSlots) };
}

/** Garante que o CSS tenha, pelo menos, as regras de galeria */
function ensureGalleryCss(cssIn) {
  const css = s(cssIn, "");
  if (!css || !/\.evidence-grid\b/.test(css)) {
    return `${css}\n${DEFAULT_GALLERY_CSS}`.trim();
  }
  return css;
}

/* ===================== LISTAR ===================== */
router.get("/", async (req, res) => {
  const errId = newErrorId();
  try {
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit || "50", 10))
    );
    const offset = Math.max(0, parseInt(req.query.offset || "0", 10));
    const q = s(req.query.q, "").trim();
    const params = [limit, offset];
    const where = [];
    if (q) {
      where.push(`html LIKE ? ESCAPE '\\'`);
      params.unshift(`%${q.replace(/[%_]/g, "\\$&")}%`);
    }

    const rows = await db.allAsync(
      `SELECT id, substr(html,1,200) AS html_preview, css, meta, created_at
         FROM html_templates
        ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY datetime(created_at) DESC
        LIMIT ? OFFSET ?`,
      params
    );

    // inclui um resumo dos placeholders detectados na listagem
    const out = rows.map((r) => {
      const meta = parseMeta(r);
      const detFromMeta = meta && meta.detected ? meta.detected : null;
      const det = detFromMeta || detectPlaceholders(r.html_preview || "");
      return {
        id: r.id,
        created_at: r.created_at,
        html_preview: r.html_preview,
        detected: {
          textFields: det.textFields || [],
          imageSlots: det.imageSlots || [],
        },
      };
    });

    res.json(out);
  } catch (e) {
    console.error(`[templates/html][list][${errId}]`, e);
    res.status(500).json({ error: "Erro interno", errorId: errId });
  }
});

/* ===================== DETALHE ===================== */
router.get("/:id", async (req, res) => {
  const errId = newErrorId();
  try {
    const raw = String(req.query.raw ?? "1");
    const row = await db.getAsync(
      `SELECT id, html, css, meta, created_at FROM html_templates WHERE id = ?`,
      [req.params.id]
    );
    if (!row)
      return res.status(404).json({ error: "Template HTML não encontrado" });

    const meta = parseMeta(row);
    const detected =
      (meta && meta.detected) || detectPlaceholders(row.html || "");

    if (raw === "0" || /^false$/i.test(raw)) {
      return res.json({
        id: row.id,
        created_at: row.created_at,
        detected,
        html_preview: row.html ? row.html.slice(0, 400) : "",
        css_length: row.css ? row.css.length : 0,
        note: "Use ?raw=1 para obter o HTML/CSS completos.",
      });
    }

    res.json({
      id: row.id,
      html: row.html,
      css: row.css,
      detected,
      meta,
      created_at: row.created_at,
    });
  } catch (e) {
    console.error(`[templates/html][detail][${errId}]`, e);
    res.status(500).json({ error: "Erro interno", errorId: errId });
  }
});

/* ===================== CRIAR (HTML ou DOCX) ===================== */
// multipart/form-data: file=<.html|.docx>, css?, meta?
// JSON: { html, css?, meta? }
router.post("/", upload.single("file"), async (req, res) => {
  const errId = newErrorId();
  let tmpPath = null;
  try {
    let html = "";
    let css = "";
    let meta = null;

    if (req.is("multipart/form-data")) {
      if (!req.file && !req.body.html) {
        return res
          .status(400)
          .json({ error: "Envie 'file' (.html/.docx) ou o campo 'html'." });
      }
      if (req.file) {
        tmpPath = req.file.path;
        const isHtml =
          /text\/html/i.test(req.file.mimetype) ||
          /\.html?$/i.test(req.file.originalname);
        const isDocx =
          /vnd\.openxmlformats-officedocument\.wordprocessingml\.document/i.test(
            req.file.mimetype
          ) || /\.docx$/i.test(req.file.originalname);

        if (isHtml) {
          html = fs.readFileSync(req.file.path, "utf8");
        } else if (isDocx) {
          const buffer = fs.readFileSync(req.file.path);
          const result = await mammoth.convertToHtml(
            { buffer },
            { styleMap: [] }
          );
          html = result.value || "";
          if (result.messages?.length) {
            console.warn("[mammoth]", result.messages);
          }
          html = `<div class="docx-root">${html}</div>`;
        } else {
          return res
            .status(400)
            .json({ error: "Arquivo deve ser .html ou .docx" });
        }
      } else {
        html = s(req.body.html, "");
      }
      css = s(req.body.css, "");
      meta = req.body.meta ?? null;
    } else {
      // JSON
      html = s(req.body.html, "");
      css = s(req.body.css, "");
      meta = req.body.meta ?? null;
    }

    if (!html.trim()) {
      return res
        .status(400)
        .json({ error: "Campo 'html' é obrigatório (ou envie um .docx)." });
    }

    const sanitizedHtml = stripScripts(html);
    const cssFinal = ensureGalleryCss(css);

    // detecta placeholders e injeta no meta.detected
    const detected = detectPlaceholders(sanitizedHtml);
    const metaObj =
      typeof meta === "string"
        ? (() => {
            try {
              return JSON.parse(meta);
            } catch {
              return { note: meta };
            }
          })()
        : meta || {};
    const metaToSave = normalizeMetaForDb({
      ...metaObj,
      detected,
      notes:
        (metaObj && metaObj.notes) ||
        "Placeholders suportados: {{campo}} (texto), {{img:nome}} (imagem). Triple {{{chave}}} = RAW (ver whitelist).",
    });

    const r = await db.runAsync(
      `INSERT INTO html_templates (html, css, meta) VALUES (?, ?, ?)`,
      [sanitizedHtml, cssFinal, metaToSave]
    );
    const saved = await db.getAsync(
      `SELECT id, created_at FROM html_templates WHERE id = ?`,
      [r.lastID]
    );

    res.status(201).json({
      id: saved.id,
      created_at: saved.created_at,
      html: sanitizedHtml,
      css: cssFinal,
      detected,
      html_preview: sanitizedHtml.slice(0, 400),
      css_length: cssFinal.length,
    });
  } catch (e) {
    console.error(`[templates/html][create][${errId}]`, e);
    const msg =
      e && e.message && /file too large/i.test(e.message)
        ? "Arquivo muito grande. Limite: 15MB."
        : e.message || "Erro interno";
    res.status(500).json({ error: msg, errorId: errId });
  } finally {
    if (tmpPath) fs.unlink(tmpPath, () => {});
  }
});

/* ===================== ATUALIZAR ===================== */
router.put("/:id", async (req, res) => {
  const errId = newErrorId();
  try {
    const current = await db.getAsync(
      `SELECT id, html, css, meta FROM html_templates WHERE id = ?`,
      [req.params.id]
    );
    if (!current)
      return res.status(404).json({ error: "Template HTML não encontrado" });

    const htmlIn = req.body.html;
    const cssIn = req.body.css;
    const metaIn = req.body.meta;

    if (htmlIn == null && cssIn == null && metaIn == null) {
      return res
        .status(400)
        .json({ error: "Nada para atualizar (html/css/meta ausentes)." });
    }

    const newHtml =
      htmlIn == null ? current.html : stripScripts(s(htmlIn, current.html));
    const newCss = cssIn == null ? current.css : s(cssIn, current.css);
    const withGalleryCss = ensureGalleryCss(newCss);

    // recalcula detecção se o HTML mudou; caso contrário, mantém a anterior (se houver)
    const prevMeta = parseMeta(current) || {};
    const detected =
      htmlIn == null && prevMeta.detected
        ? prevMeta.detected
        : detectPlaceholders(newHtml);

    const mergedMetaObj =
      typeof metaIn === "string"
        ? (() => {
            try {
              return { ...prevMeta, ...JSON.parse(metaIn), detected };
            } catch {
              return { ...prevMeta, note: metaIn, detected };
            }
          })()
        : { ...prevMeta, ...(metaIn || {}), detected };

    const metaToSave = normalizeMetaForDb(mergedMetaObj);

    await db.runAsync(
      `UPDATE html_templates SET html = ?, css = ?, meta = ? WHERE id = ?`,
      [newHtml, withGalleryCss, metaToSave, req.params.id]
    );

    res.json({
      message: "Template HTML atualizado",
      detected,
      html_preview: newHtml ? newHtml.slice(0, 400) : "",
      css_length: withGalleryCss ? withGalleryCss.length : 0,
    });
  } catch (e) {
    console.error(`[templates/html][update][${errId}]`, e);
    res.status(500).json({ error: "Erro interno", errorId: errId });
  }
});

/* ===================== EXCLUIR ===================== */
router.delete("/:id", async (req, res) => {
  const errId = newErrorId();
  try {
    const r = await db.runAsync(`DELETE FROM html_templates WHERE id = ?`, [
      req.params.id,
    ]);
    if (r.changes === 0)
      return res.status(404).json({ error: "Template HTML não encontrado" });
    res.json({ message: "Template HTML excluído" });
  } catch (e) {
    console.error(`[templates/html][delete][${errId}]`, e);
    res.status(500).json({ error: "Erro interno", errorId: errId });
  }
});

module.exports = router;
