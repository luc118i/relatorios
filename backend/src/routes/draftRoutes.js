// src/routes/draftRoutes.js
const express = require("express");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const db = require("../db");

const router = express.Router();

/* ============= Config / limites (podem ser override por ENV) ============= */
const UPLOADS = path.resolve(__dirname, "../../uploads");
const DRAFTS_DIR = path.join(UPLOADS, "drafts");

const MAX_FILES = Number(process.env.DRAFT_MAX_FILES || 30);
const MAX_FILE_MB = Number(process.env.DRAFT_MAX_FILE_MB || 8);
const MAX_TOTAL_MB = Number(process.env.DRAFT_MAX_TOTAL_MB || 40);

// aceitar PNG/JPEG/WEBP
const okMimes = new Set(["image/jpeg", "image/png", "image/webp"]);

/* ================================ Helpers ================================ */
const ensureDir = async (dir) => fsp.mkdir(dir, { recursive: true });
const draftDir = (id) => path.join(DRAFTS_DIR, id);
const draftJsonPath = (id) => path.join(draftDir(id), "draft.json");

async function loadDraft(id) {
  const p = draftJsonPath(id);
  try {
    return JSON.parse(await fsp.readFile(p, "utf8"));
  } catch {
    return null;
  }
}

async function saveDraft(id, data) {
  await ensureDir(draftDir(id));
  const p = draftJsonPath(id);
  const tmp = p + ".tmp";
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fsp.rename(tmp, p);
}

const nowISO = () => new Date().toISOString();
const sumBytes = (draft) =>
  (draft.attachments || []).reduce((a, f) => a + (f.size || 0), 0);

/* =============================== Multer ================================ */
const storage = multer.diskStorage({
  destination: async (req, _file, cb) => {
    try {
      const dir = draftDir(req.params.id);
      await ensureDir(dir);
      cb(null, dir);
    } catch (e) {
      cb(e);
    }
  },
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname || "") || ".jpg").toLowerCase();
    const base = crypto.randomBytes(6).toString("hex");
    cb(null, `${Date.now()}_${base}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES },
  fileFilter: (_req, file, cb) => {
    if (!okMimes.has(file.mimetype)) {
      return cb(new Error("Formato não suportado (JPG/PNG/WEBP)"));
    }
    cb(null, true);
  },
});

/* ================================ Rotas ================================ */

// POST /api/drafts -> cria rascunho
router.post("/", async (_req, res) => {
  try {
    const id = crypto.randomBytes(8).toString("hex");
    const payload = {
      id,
      createdAt: nowISO(),
      formId: null,
      fields: {},
      meta: {},
      attachments: [],
      bytes: 0,
      count: 0,
    };
    await saveDraft(id, payload);
    return res.status(201).json({ draftId: id });
  } catch (e) {
    console.error("[drafts] create", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/drafts/:id/fields
router.post("/:id/fields", async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });

    draft.formId = req.body.formId ?? draft.formId ?? null;
    if (req.body.fields && typeof req.body.fields === "object") {
      draft.fields = { ...(draft.fields || {}), ...req.body.fields };
    }
    if (req.body.meta && typeof req.body.meta === "object") {
      draft.meta = { ...(draft.meta || {}), ...req.body.meta };
    }
    draft.updatedAt = nowISO();
    await saveDraft(id, draft);
    res.json({ ok: true });
  } catch (e) {
    console.error("[drafts] fields", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/drafts/:id/attachments (multipart: files[])
router.post("/:id/attachments", (req, res) => {
  // usamos o estilo callback para capturar erros do Multer e responder JSON
  upload.array("files", MAX_FILES)(req, res, async (err) => {
    if (err) {
      // mensagens amigáveis
      if (err.code === "LIMIT_FILE_SIZE") {
        return res
          .status(413)
          .json({ error: `Arquivo excede ${MAX_FILE_MB} MB por arquivo.` });
      }
      if (err.code === "LIMIT_FILE_COUNT") {
        return res
          .status(413)
          .json({ error: `Limite de ${MAX_FILES} arquivos excedido.` });
      }
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        // quando o campo não é "files"
        return res
          .status(400)
          .json({ error: `Campo inesperado para upload. Use "files".` });
      }
      return res.status(400).json({ error: err.message || "Falha no upload" });
    }

    try {
      const id = req.params.id;
      const draft = await loadDraft(id);
      if (!draft)
        return res.status(404).json({ error: "Draft não encontrado" });

      // Se nenhum arquivo chegou, não finja sucesso
      const received = Array.isArray(req.files) ? req.files.length : 0;
      if (!received) {
        return res
          .status(400)
          .json({ error: 'Nenhum arquivo recebido (campo "files").' });
      }

      draft.updatedAt = nowISO();
      draft.attachments ||= [];

      for (const f of req.files || []) {
        const nextBytes = sumBytes(draft) + f.size;
        const nextCount = draft.attachments.length + 1;
        if (nextCount > MAX_FILES || nextBytes > MAX_TOTAL_MB * 1024 * 1024) {
          try {
            await fsp.unlink(f.path);
          } catch {}
          return res.status(413).json({
            error: "Limite de anexos ultrapassado",
            maxFiles: MAX_FILES,
            maxTotalMB: MAX_TOTAL_MB,
          });
        }
        draft.attachments.push({
          file: path.basename(f.path),
          mime: f.mimetype,
          size: f.size,
          caption: null, // NOVO
          linkHref: null, // NOVO
          linkText: null,
        });
      }

      draft.bytes = sumBytes(draft);
      draft.count = draft.attachments.length;
      await saveDraft(id, draft);

      return res.json({ ok: true, count: draft.count, bytes: draft.bytes });
    } catch (e) {
      console.error("[drafts] attachments", e);
      return res.status(500).json({ error: e.message });
    }
  });
});

// DELETE /api/drafts/:id/attachments/:file
router.delete("/:id/attachments/:file", async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });

    const fileParam = String(req.params.file || "");
    const entry = (draft.attachments || []).find((a) => a.file === fileParam);
    if (!entry) return res.status(404).json({ error: "Anexo não encontrado" });

    const abs = path.join(draftDir(id), entry.file);
    try {
      await fsp.unlink(abs);
    } catch {}

    draft.attachments = draft.attachments.filter((a) => a.file !== entry.file);
    draft.bytes = sumBytes(draft);
    draft.count = draft.attachments.length;
    draft.updatedAt = nowISO();
    await saveDraft(id, draft);
    res.json({ ok: true, count: draft.count, bytes: draft.bytes });
  } catch (e) {
    console.error("[drafts] delete attachment", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/drafts/:id/render -> injeta anexos e (por ora) retorna HTML
router.post("/:id/render", async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });
    if (!draft.formId)
      return res.status(400).json({ error: "formId não definido no draft" });

    const f = await db.getAsync(
      `SELECT f.*, ht.html AS _html
         FROM formularios f
    LEFT JOIN html_templates ht ON ht.id = f.html_template_id
        WHERE f.id = ?`,
      [draft.formId]
    );
    if (!f || !f._html)
      return res.status(404).json({ error: "Formulário/HTML não encontrado" });

    const filesAbs = (draft.attachments || []).map((a) =>
      path.join(draftDir(id), a.file)
    );
    const anexosHTML = buildAnexosHTML(filesAbs);
    const html = injectAnexos(f._html, anexosHTML);

    res.json({ html });
  } catch (e) {
    console.error("[drafts] render", e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/drafts/:id/attachments -> lista anexos com URLs públicas
router.get("/:id/attachments", async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });

    const baseUrl = `/uploads/drafts/${id}`; // sirva com: app.use("/uploads", express.static(UPLOADS));
    const items = (draft.attachments || []).map((a) => ({
      file: a.file,
      size: a.size,
      mime: a.mime,
      url: `${baseUrl}/${encodeURIComponent(a.file)}`,
    }));
    res.json(items);
  } catch (e) {
    console.error("[drafts] list attachments", e);
    res.status(500).json({ error: e.message });
  }
});

// PATCH /api/drafts/:id/attachments/:file  -> atualiza legenda/link
router.patch("/:id/attachments/:file", express.json(), async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });

    const fileParam = String(req.params.file || "");
    const it = (draft.attachments || []).find((a) => a.file === fileParam);
    if (!it) return res.status(404).json({ error: "Anexo não encontrado" });

    const cap =
      typeof req.body.caption === "string" ? req.body.caption : undefined;
    const href =
      typeof req.body.linkHref === "string"
        ? req.body.linkHref.trim()
        : undefined;
    const ltxt =
      typeof req.body.linkText === "string" ? req.body.linkText : undefined;

    if (cap !== undefined) it.caption = cap.slice(0, 500);
    if (href !== undefined) {
      // validação simples (permite http/https/mailto)
      if (href && !/^(https?:\/\/|mailto:)/i.test(href)) {
        return res.status(400).json({ error: "linkHref inválido" });
      }
      it.linkHref = href || null;
    }
    if (ltxt !== undefined) it.linkText = (ltxt || "").slice(0, 120);

    draft.updatedAt = new Date().toISOString();
    await saveDraft(id, draft);
    res.json({
      file: it.file,
      caption: it.caption || "",
      linkHref: it.linkHref || "",
      linkText: it.linkText || "",
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/drafts/:id/attachments  -> já inclui caption/link
router.get("/:id/attachments", async (req, res) => {
  try {
    const id = req.params.id;
    const draft = await loadDraft(id);
    if (!draft) return res.status(404).json({ error: "Draft não encontrado" });

    const baseUrl = `/uploads/drafts/${id}`;
    const items = (draft.attachments || []).map((a) => ({
      file: a.file,
      size: a.size,
      mime: a.mime,
      url: `${baseUrl}/${encodeURIComponent(a.file)}`,
      caption: a.caption || "",
      linkHref: a.linkHref || "",
      linkText: a.linkText || "",
    }));
    res.json(items);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
