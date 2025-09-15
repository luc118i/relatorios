// src/routes/modeloRoutes.js
// [DEPRECATED - legado DOCX] Rotas de "modelos" mantidas para compatibilidade.
// Novo fluxo recomenda usar templates HTML (html_templates).

const express = require("express");
const path = require("path");
const fs = require("fs");
const db = require("../db");

const router = express.Router();

// ---- Config & helpers ----------------------------------------------------

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

/**
 * Normaliza um caminho informado para algo estritamente dentro de /uploads.
 * Aceita entradas como:
 *   - "/uploads/algo/arquivo.docx"
 *   - "uploads/algo/arquivo.docx"
 *   - "algo/arquivo.docx"
 * Armazena no banco sempre no formato: "/uploads/<rel>"
 */
function normalizeUploadsPath(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("caminho inválido");
  }
  let raw = input.trim().replace(/\\/g, "/");

  // Bloqueia tentativas de escapar do diretório
  if (raw.includes("..")) {
    throw new Error("caminho inválido: não use '..'");
  }

  // Remove prefixos aceitos
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    throw new Error("caminho inválido: URL externa não é permitida");
  }
  if (raw.startsWith("/uploads/")) raw = raw.slice("/uploads/".length);
  else if (raw.startsWith("uploads/")) raw = raw.slice("uploads/".length);
  else raw = raw.replace(/^\/+/, ""); // remove barras iniciais

  // Monta absoluto e valida confinamento
  const abs = path.resolve(UPLOADS_DIR, raw);
  if (!abs.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error("caminho fora do diretório de uploads");
  }

  // Opcional: validar existência (descomente se necessário)
  // if (!fs.existsSync(abs)) {
  //   throw new Error("arquivo não existe em /uploads");
  // }

  const publicUrl = "/uploads/" + raw.replace(/\\/g, "/");
  return { abs, rel: raw, publicUrl };
}

function parseLimitOffset(q) {
  const limit = Math.min(Math.max(parseInt(q.limit ?? "50", 10) || 50, 1), 200);
  const offset = Math.max(parseInt(q.offset ?? "0", 10) || 0, 0);
  return { limit, offset };
}

function likeParam(q) {
  return `%${String(q).replace(/[%_]/g, "\\$&")}%`;
}

// ---- Rotas ---------------------------------------------------------------

/**
 * GET /api/modelos
 * Lista com paginação e filtro por nome (?q=)
 * Resposta: { items, pagination: { limit, offset, count } }
 */
router.get("/", async (req, res) => {
  try {
    const { limit, offset } = parseLimitOffset(req.query);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

    let rows = [];
    let countRow = { c: 0 };

    if (q) {
      rows = await db.allAsync(
        `SELECT id, nome, caminho
           FROM modelos
          WHERE lower(nome) LIKE lower(?) ESCAPE '\\'
          ORDER BY id DESC
          LIMIT ? OFFSET ?`,
        [likeParam(q), limit, offset]
      );
      countRow = await db.getAsync(
        `SELECT COUNT(*) as c
           FROM modelos
          WHERE lower(nome) LIKE lower(?) ESCAPE '\\'`,
        [likeParam(q)]
      );
    } else {
      rows = await db.allAsync(
        `SELECT id, nome, caminho
           FROM modelos
          ORDER BY id DESC
          LIMIT ? OFFSET ?`,
        [limit, offset]
      );
      countRow = await db.getAsync(`SELECT COUNT(*) as c FROM modelos`, []);
    }

    return res.json({
      items: rows,
      pagination: { limit, offset, count: countRow?.c || 0 },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/modelos/:id
 * Detalhe de um modelo
 */
router.get("/:id", async (req, res) => {
  try {
    const row = await db.getAsync(
      `SELECT id, nome, caminho FROM modelos WHERE id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: "Modelo não encontrado" });
    return res.json(row);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/modelos
 * body: { nome, caminho }
 * - Normaliza caminho para ficar sob /uploads
 * - Armazena como "/uploads/<rel>"
 */
router.post("/", async (req, res) => {
  try {
    const nome = String(req.body?.nome || "").trim();
    const caminho = String(req.body?.caminho || "").trim();

    if (!nome) return res.status(400).json({ error: "nome é obrigatório" });
    if (!caminho)
      return res.status(400).json({ error: "caminho é obrigatório" });

    // Normaliza e segura caminho
    let publicUrl;
    try {
      ({ publicUrl } = normalizeUploadsPath(caminho));
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    const r = await db.runAsync(
      `INSERT INTO modelos (nome, caminho) VALUES (?, ?)`,
      [nome, publicUrl]
    );

    res
      .status(201)
      .location(`/api/modelos/${r.lastID}`)
      .json({ id: r.lastID, nome, caminho: publicUrl });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * PUT /api/modelos/:id
 * body: { nome?, caminho? }
 * - Revalida caminho se informado.
 */
router.put("/:id", async (req, res) => {
  try {
    const row = await db.getAsync(
      `SELECT id, nome, caminho FROM modelos WHERE id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: "Modelo não encontrado" });

    const nome =
      typeof req.body?.nome === "string" ? req.body.nome.trim() : row.nome;

    let caminho =
      typeof req.body?.caminho === "string"
        ? req.body.caminho.trim()
        : row.caminho;

    if (!nome) return res.status(400).json({ error: "nome é obrigatório" });

    // Se veio caminho novo, normaliza; se não, mantém o existente
    if (typeof req.body?.caminho === "string") {
      try {
        ({ publicUrl: caminho } = normalizeUploadsPath(caminho));
      } catch (e) {
        return res.status(400).json({ error: e.message });
      }
    }

    const r = await db.runAsync(
      `UPDATE modelos SET nome = ?, caminho = ? WHERE id = ?`,
      [nome, caminho, req.params.id]
    );

    if (r.changes === 0)
      return res.status(404).json({ error: "Modelo não encontrado" });

    return res.json({ id: Number(req.params.id), nome, caminho });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

/**
 * DELETE /api/modelos/:id
 * - Retorna 409 se houver FK em uso (formularios/relatorios).
 */
router.delete("/:id", async (req, res) => {
  try {
    const r = await db.runAsync(`DELETE FROM modelos WHERE id = ?`, [
      req.params.id,
    ]);
    if (r.changes === 0)
      return res.status(404).json({ error: "Modelo não encontrado" });

    return res.json({ message: "Modelo excluído" });
  } catch (e) {
    // Tratamento específico para constraints do SQLite
    // Em sqlite3, a mensagem costuma conter 'SQLITE_CONSTRAINT'
    const msg = String(e?.message || "");
    if (msg.includes("SQLITE_CONSTRAINT")) {
      return res.status(409).json({
        error:
          "Não é possível excluir: modelo está em uso por outros registros",
      });
    }
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
});

module.exports = router;
