// src/routes/formularioRoutes.js
const express = require("express");
const path = require("path");
const fs = require("fs");
const db = require("../db");

const router = express.Router();

/* ------------------------- helpers de schema ------------------------- */

async function getTableColumns(table) {
  const rows = await db.allAsync(`PRAGMA table_info(${table})`);
  return new Set(rows.map((r) => r.name));
}

async function tableExists(table) {
  const row = await db.getAsync(
    `SELECT name FROM sqlite_master WHERE type='table' AND name = ?`,
    [table]
  );
  return !!row;
}

async function ensureHtmlTemplateExists(id) {
  if (!id) throw new Error("htmlTemplateId é obrigatório.");
  const hasHtmlTable = await tableExists("html_templates");
  if (!hasHtmlTable) {
    throw new Error(
      "Tabela 'html_templates' não encontrada. Atualize o schema (db.js)."
    );
  }
  const tpl = await db.getAsync(`SELECT id FROM html_templates WHERE id = ?`, [
    id,
  ]);
  if (!tpl) {
    throw new Error("htmlTemplateId inválido: template HTML não encontrado.");
  }
}

/* ------------------------- helpers de query ------------------------- */

function parseLimitOffset(query) {
  const MAX = 100;
  let limit = parseInt(query.limit ?? "20", 10);
  let offset = parseInt(query.offset ?? "0", 10);
  if (!Number.isFinite(limit) || limit <= 0) limit = 20;
  if (!Number.isFinite(offset) || offset < 0) offset = 0;
  if (limit > MAX) limit = MAX;
  return { limit, offset };
}

function normalizeLikeTerm(qRaw) {
  if (!qRaw) return null;
  const q = String(qRaw).trim();
  if (!q) return null;
  // Escapa % e _ para evitar wildcard acidental
  return `%${q.replace(/[%_]/g, "\\$&")}%`;
}

/* ============================== ROTAS =============================== */

/**
 * GET /api/formularios
 * Lista resumida, com paginação e filtro opcional por nome (?q=).
 * Somente formulários template_type='html'.
 * Query: ?limit, ?offset, ?q, ?includeArchived=1
 */
router.get("/", async (req, res) => {
  try {
    const { limit, offset } = parseLimitOffset(req.query);
    const qLike = normalizeLikeTerm(req.query.q);
    const includeArchived = String(req.query.includeArchived || "0") === "1";

    const cols = await getTableColumns("formularios");
    const where = [`template_type = 'html'`];
    const params = [];

    if (!includeArchived && cols.has("ativo")) {
      where.push("COALESCE(ativo,1)=1");
    }
    if (qLike) {
      where.push(`lower(nome) LIKE lower(?) ESCAPE '\\'`);
      params.push(qLike);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;
    const sql = `
      SELECT id, nome, template_type, html_template_id, criado_em
        FROM formularios
      ${whereSql}
      ORDER BY criado_em DESC
      LIMIT ? OFFSET ?
    `;
    params.push(limit, offset);

    const rows = await db.allAsync(sql, params);
    res.json({ items: rows, limit, offset });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/formularios/lookup?q=...
 * Autocomplete por ID (exato) e nome (parcial).
 * Somente formulários HTML.
 * Query opcional: ?includeArchived=1
 */
router.get("/lookup", async (req, res) => {
  try {
    const raw = String(req.query.q || "").trim();
    if (!raw) return res.json([]);

    const includeArchived = String(req.query.includeArchived || "0") === "1";
    const cols = await getTableColumns("formularios");

    const out = [];

    // ID exato
    if (/^\d+$/.test(raw)) {
      const byId = await db.getAsync(
        `SELECT id, nome, template_type, html_template_id
           FROM formularios
          WHERE id = ?
            AND template_type = 'html'
            ${
              !includeArchived && cols.has("ativo")
                ? "AND COALESCE(ativo,1)=1"
                : ""
            }
          `,
        [Number(raw)]
      );
      if (byId) out.push(byId);
    }

    // nome parcial
    if (out.length < 10) {
      const like = normalizeLikeTerm(raw);
      const rows = await db.allAsync(
        `SELECT id, nome, template_type, html_template_id
           FROM formularios
          WHERE template_type = 'html'
            ${
              !includeArchived && cols.has("ativo")
                ? "AND COALESCE(ativo,1)=1"
                : ""
            }
            AND lower(nome) LIKE lower(?) ESCAPE '\\'
          ORDER BY criado_em DESC
          LIMIT ?`,
        [like, 10 - out.length]
      );
      rows.forEach((r) => {
        if (!out.find((x) => x.id === r.id)) out.push(r);
      });
    }

    res.json(out);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/formularios
 * body:
 *  {
 *    nome, slug?, descricao?, motoristaId?, motoristaNome?, modeloId?,
 *    campos: Field[] | string, meta?,
 *    htmlTemplateId   // OBRIGATÓRIO no fluxo HTML-only
 *  }
 */
router.post("/", async (req, res) => {
  try {
    const {
      nome,
      slug,
      descricao,
      motoristaId,
      motoristaNome,
      modeloId,
      campos,
      meta,
      htmlTemplateId,
    } = req.body;

    if (!nome) {
      return res.status(400).json({ error: "nome é obrigatório" });
    }

    // HTML é obrigatório no modo HTML-only
    if (!htmlTemplateId) {
      return res
        .status(400)
        .json({ error: "htmlTemplateId é obrigatório no fluxo HTML." });
    }

    // normaliza campos -> string JSON
    let camposStr;
    if (Array.isArray(campos)) {
      camposStr = JSON.stringify(campos);
    } else if (typeof campos === "string" && campos.trim() !== "") {
      try {
        JSON.parse(campos);
      } catch {
        return res
          .status(400)
          .json({ error: "campos deve ser um JSON válido" });
      }
      camposStr = campos;
    } else {
      return res
        .status(400)
        .json({ error: "campos é obrigatório (array ou JSON string)" });
    }

    // colunas existentes
    const cols = await getTableColumns("formularios");

    // valida presença de colunas do novo fluxo
    if (!cols.has("template_type") || !cols.has("html_template_id")) {
      return res.status(500).json({
        error:
          "Colunas 'template_type' e 'html_template_id' não existem. Atualize o schema em db.js.",
      });
    }

    // valida a existência do template HTML
    await ensureHtmlTemplateExists(htmlTemplateId);

    // monta candidato (somente HTML)
    const candidate = {
      nome,
      slug: slug ?? null,
      descricao: descricao ?? null,
      motorista_id: motoristaId ?? null,
      motorista_nome: motoristaNome ?? null,
      modelo_id: modeloId ?? null,

      template_type: "html",
      html_template_id: htmlTemplateId,

      campos: camposStr,
      meta: meta ? JSON.stringify(meta) : null,
      ...(cols.has("ativo") ? { ativo: 1 } : {}),
    };

    // filtra apenas colunas existentes
    const insertCols = Object.keys(candidate).filter((k) => cols.has(k));
    if (insertCols.length === 0) {
      return res.status(500).json({
        error:
          "Nenhuma coluna compatível encontrada em 'formularios'. Verifique o schema.",
      });
    }

    const placeholders = insertCols.map(() => "?").join(", ");
    const params = insertCols.map((k) => candidate[k]);

    const sql = `INSERT INTO formularios (${insertCols.join(
      ", "
    )}) VALUES (${placeholders})`;
    const r = await db.runAsync(sql, params);

    // carrega a linha criada
    let row = await db.getAsync(`SELECT * FROM formularios WHERE id = ?`, [
      r.lastID,
    ]);

    // parse JSONs
    if (row && typeof row.campos === "string") {
      try {
        row.campos = JSON.parse(row.campos);
      } catch {}
    }
    if (row && typeof row.meta === "string") {
      try {
        row.meta = JSON.parse(row.meta);
      } catch {}
    }

    return res.status(201).json(row);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/formularios/:id
 * Detalhe completo. Traz um resumo do template HTML (meta), se existir.
 */
router.get("/:id", async (req, res) => {
  try {
    const cols = await getTableColumns("formularios");
    const hasHtmlTable = await tableExists("html_templates");

    let f;
    if (hasHtmlTable && cols.has("html_template_id")) {
      f = await db.getAsync(
        `
        SELECT
          f.*,
          ht.id   AS _html_id,
          ht.meta AS _html_meta
        FROM formularios f
        LEFT JOIN html_templates ht ON ht.id = f.html_template_id
        WHERE f.id = ?
      `,
        [req.params.id]
      );
    } else {
      f = await db.getAsync(`SELECT * FROM formularios WHERE id = ?`, [
        req.params.id,
      ]);
    }

    if (!f) {
      return res.status(404).json({ error: "Formulário não encontrado" });
    }

    if (typeof f.campos === "string") {
      try {
        f.campos = JSON.parse(f.campos);
      } catch {}
    }
    if (typeof f.meta === "string") {
      try {
        f.meta = JSON.parse(f.meta);
      } catch {}
    }
    if (typeof f._html_meta === "string") {
      try {
        f._html_meta = JSON.parse(f._html_meta);
      } catch {}
    }

    res.json(f);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * PUT /api/formularios/:id
 * Atualiza campos permitidos de um formulário (fluxo HTML-only).
 * Body aceita atualizações parciais:
 *  - nome?, slug?, descricao?, motoristaId?, motoristaNome?, modeloId?
 *  - campos?: Field[] | string JSON válido | null
 *  - meta?: object | string JSON válido | null
 *  - htmlTemplateId?: number (se informado, validamos existência)
 *  - ativo?: 0|1 (arquivar/desarquivar, se a coluna existir)
 */
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "ID inválido" });
    }

    // Carrega o registro para validar existência.
    const current = await db.getAsync(
      `SELECT * FROM formularios WHERE id = ?`,
      [id]
    );
    if (!current) {
      return res.status(404).json({ error: "Formulário não encontrado" });
    }

    // Checa colunas disponíveis no schema.
    const cols = await getTableColumns("formularios");

    // Normalizações
    const {
      nome,
      slug,
      descricao,
      motoristaId,
      motoristaNome,
      modeloId,
      campos,
      meta,
      htmlTemplateId,
      ativo,
      template_type, // ignoramos mudanças de tipo; fluxo atual é html
    } = req.body || {};

    // Valida htmlTemplateId se foi enviado
    if (htmlTemplateId != null) {
      await ensureHtmlTemplateExists(htmlTemplateId);
    }

    // Normaliza "campos" quando enviado
    let camposStr;
    if (campos !== undefined) {
      if (Array.isArray(campos)) {
        camposStr = JSON.stringify(campos);
      } else if (typeof campos === "string" && campos.trim() !== "") {
        try {
          JSON.parse(campos);
        } catch {
          return res
            .status(400)
            .json({ error: "campos deve ser um JSON válido" });
        }
        camposStr = campos;
      } else if (campos === null) {
        // permitir limpar
        camposStr = null;
      } else {
        return res.status(400).json({
          error: "campos deve ser array, string JSON válida, ou null",
        });
      }
    }

    // Normaliza "meta" quando enviado
    let metaStr;
    if (meta !== undefined) {
      if (meta === null) {
        metaStr = null;
      } else if (typeof meta === "object") {
        metaStr = JSON.stringify(meta);
      } else if (typeof meta === "string" && meta.trim() !== "") {
        try {
          JSON.parse(meta);
        } catch {
          return res
            .status(400)
            .json({ error: "meta deve ser um JSON válido" });
        }
        metaStr = meta;
      } else {
        return res.status(400).json({
          error: "meta deve ser objeto, string JSON válida, ou null",
        });
      }
    }

    // Monta SET dinâmico (apenas campos enviados + que existem na tabela)
    const updates = [];
    const params = [];

    const tryPush = (column, value) => {
      if (value === undefined) return;
      if (!cols.has(column)) return; // coluna não existe no schema atual
      updates.push(`${column} = ?`);
      params.push(value);
    };

    if (nome !== undefined) {
      const trimmed = String(nome || "").trim();
      if (trimmed.length < 3) {
        return res
          .status(400)
          .json({ error: "nome deve ter pelo menos 3 caracteres" });
      }
      tryPush("nome", trimmed);
    }

    tryPush("slug", slug ?? undefined);
    tryPush("descricao", descricao ?? undefined);
    tryPush("motorista_id", motoristaId ?? undefined);
    tryPush("motorista_nome", motoristaNome ?? undefined);
    tryPush("modelo_id", modeloId ?? undefined);

    // Sempre mantemos template_type='html' neste fluxo.
    if (cols.has("template_type")) {
      updates.push(`template_type = 'html'`);
    }

    if (htmlTemplateId !== undefined) {
      tryPush("html_template_id", htmlTemplateId);
    }

    if (camposStr !== undefined) tryPush("campos", camposStr);
    if (metaStr !== undefined) tryPush("meta", metaStr);

    // arquivar/desarquivar (se existir a coluna)
    if (ativo !== undefined && cols.has("ativo")) {
      tryPush("ativo", Number(!!ativo));
    }

    // updated_at opcional, se existir
    if (cols.has("atualizado_em")) {
      updates.push("atualizado_em = CURRENT_TIMESTAMP");
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "Nenhum campo para atualizar" });
    }

    const sql = `UPDATE formularios SET ${updates.join(", ")} WHERE id = ?`;
    params.push(id);

    await db.runAsync(sql, params);

    // Retorna registro atualizado (parseando JSONs)
    const fresh = await db.getAsync(`SELECT * FROM formularios WHERE id = ?`, [
      id,
    ]);
    try {
      if (typeof fresh.campos === "string")
        fresh.campos = JSON.parse(fresh.campos);
    } catch {}
    try {
      if (typeof fresh.meta === "string") fresh.meta = JSON.parse(fresh.meta);
    } catch {}

    return res.json(fresh);
  } catch (e) {
    console.error("[formularios] update error:", e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * DELETE /api/formularios/:id
 * Exclusão segura: bloqueia se existirem submissões vinculadas (409).
 * Suporta exclusão forçada (?force=1), removendo submissões e arquivos.
 */
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "ID inválido" });
    }

    const current = await db.getAsync(
      `SELECT id FROM formularios WHERE id = ?`,
      [id]
    );
    if (!current) {
      return res.status(404).json({ error: "Formulário não encontrado" });
    }

    const dep = await db.getAsync(
      `SELECT COUNT(1) AS c FROM submissoes WHERE formulario_id = ?`,
      [id]
    );
    const force = String(req.query.force || "0") === "1";

    if (dep && dep.c > 0 && !force) {
      return res.status(409).json({
        error:
          "Não é possível excluir: existem submissões vinculadas a este formulário.",
        count: dep.c,
      });
    }

    // Exclusão forçada: apaga submissões e arquivos gerados
    if (force) {
      const rows = await db.allAsync(
        `SELECT arquivo_pdf FROM submissoes WHERE formulario_id = ?`,
        [id]
      );
      const uploadsBase = path.resolve(__dirname, "../../uploads");
      for (const r of rows) {
        if (!r.arquivo_pdf) continue;
        const abs = path.resolve(
          __dirname,
          "../../",
          String(r.arquivo_pdf).replace(/^\//, "")
        );
        if (abs.startsWith(uploadsBase + path.sep) && fs.existsSync(abs)) {
          try {
            fs.unlinkSync(abs);
          } catch {}
        }
      }
      await db.runAsync(`DELETE FROM submissoes WHERE formulario_id = ?`, [id]);
    }

    // Exclusão definitiva (hard delete)
    const r = await db.runAsync(`DELETE FROM formularios WHERE id = ?`, [id]);
    if (r.changes === 0) {
      return res.status(404).json({ error: "Formulário não encontrado" });
    }

    return res.json({ deleted: true });
  } catch (e) {
    console.error("[formularios] delete error:", e);
    return res.status(500).json({ error: e.message });
  }
});

module.exports = router;
