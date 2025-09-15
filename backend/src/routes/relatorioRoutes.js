// src/routes/relatorioRoutes.js
const express = require("express");
const path = require("path");
const fs = require("fs");
const db = require("../db");

const router = express.Router();

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

// ---------- utils ----------
const safeParse = (str, fallback) => {
  try {
    return typeof str === "string" ? JSON.parse(str) : str ?? fallback;
  } catch {
    return fallback;
  }
};

// tenta achar motorista nas respostas (quando alguém incluiu no form)
function extractDriver(respostasArr) {
  const arr = Array.isArray(respostasArr) ? respostasArr : [];
  // tenta pelos nomes mais comuns
  const byName = arr.find(
    (r) =>
      r?.name?.toLowerCase?.() === "motoristanome" ||
      r?.name?.toLowerCase?.() === "motorista" ||
      r?.name?.toLowerCase?.() === "driver.nome"
  );
  const byId = arr.find(
    (r) =>
      r?.name?.toLowerCase?.() === "motoristaid" ||
      r?.name?.toLowerCase?.() === "driver.id"
  );
  const nome = byName?.value || "";
  const id = byId?.value || "";
  if (!nome && !id) return null;
  return { id: String(id || "").trim(), nome: String(nome || "").trim() };
}

function ensureWithinBaseDir(absPath, baseDir) {
  const abs = path.resolve(absPath);
  const base = path.resolve(baseDir);
  if (!abs.startsWith(base + path.sep)) {
    throw new Error("Caminho fora do diretório permitido");
  }
  return abs;
}

// ---------- GET /api/relatorios (lista) ----------
router.get("/", async (req, res) => {
  try {
    const {
      q = "",
      formId,
      dateFrom, // ISO ou 'YYYY-MM-DD'
      dateTo,
      limit = 50,
      offset = 0,
    } = req.query;

    // Paginação segura
    const LIM = Math.max(1, Math.min(200, Number(limit) || 50));
    const OFF = Math.max(0, Number(offset) || 0);

    // Base: junta submissões com nome do formulário
    let sql = `
      SELECT s.id, s.formulario_id as formularioId, s.respostas, s.arquivo_pdf as arquivoPdf,
             s.created_at as createdAt,
             f.nome as formularioNome
      FROM submissoes s
      LEFT JOIN formularios f ON f.id = s.formulario_id
      WHERE 1=1
    `;
    const params = [];

    if (formId) {
      sql += " AND s.formulario_id = ? ";
      params.push(Number(formId));
    }

    // Filtra por datas se a tabela possuir created_at (se não tiver, ignora)
    if (dateFrom) {
      sql += " AND (s.created_at IS NULL OR s.created_at >= ?) ";
      params.push(dateFrom);
    }
    if (dateTo) {
      sql += " AND (s.created_at IS NULL OR s.created_at <= ?) ";
      params.push(dateTo);
    }

    sql += " ORDER BY s.id DESC LIMIT ? OFFSET ? ";
    params.push(LIM, OFF);

    const rows = await db.allAsync(sql, params);

    // Aplica busca textual no resultado (id, nome de formulário, motorista nas respostas)
    const qn = String(q || "")
      .trim()
      .toLowerCase();
    const filtered = !qn
      ? rows
      : rows.filter((r) => {
          const respostas = safeParse(r.respostas, []);
          const driver = extractDriver(respostas);
          const hay = [
            String(r.id),
            String(r.formularioId),
            String(r.formularioNome || ""),
            String(driver?.nome || ""),
            String(driver?.id || ""),
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(qn);
        });

    const items = filtered.map((r) => {
      const respostas = safeParse(r.respostas, []);
      const driver = extractDriver(respostas);
      return {
        id: r.id,
        formularioId: r.formularioId,
        formularioNome: r.formularioNome || "",
        driver: driver, // pode ser null
        respostas,
        arquivoPdf: r.arquivoPdf, // URL pública salva em submissoes
        createdAt: r.createdAt || null,
      };
    });

    res.json({ items, limit: LIM, offset: OFF, count: items.length });
  } catch (e) {
    console.error("[relatorios] list error:", e);
    res.status(500).json({ error: e.message });
  }
});

// ---------- GET /api/relatorios/:id (detalhe) ----------
router.get("/:id", async (req, res) => {
  try {
    const row = await db.getAsync(
      `
      SELECT s.id, s.formulario_id as formularioId, s.respostas, s.arquivo_pdf as arquivoPdf,
             s.created_at as createdAt,
             f.nome as formularioNome
      FROM submissoes s
      LEFT JOIN formularios f ON f.id = s.formulario_id
      WHERE s.id = ?
    `,
      [req.params.id]
    );

    if (!row)
      return res.status(404).json({ error: "Relatório não encontrado" });

    const respostas = safeParse(row.respostas, []);
    const driver = extractDriver(respostas);

    res.json({
      id: row.id,
      formularioId: row.formularioId,
      formularioNome: row.formularioNome || "",
      driver,
      respostas,
      arquivoPdf: row.arquivoPdf,
      createdAt: row.createdAt || null,
    });
  } catch (e) {
    console.error("[relatorios] detail error:", e);
    res.status(500).json({ error: e.message });
  }
});

// ---------- GET /api/relatorios/:id/pdf (stream do arquivo) ----------
router.get("/:id/pdf", async (req, res) => {
  try {
    const s = await db.getAsync(
      `SELECT arquivo_pdf FROM submissoes WHERE id = ?`,
      [req.params.id]
    );
    if (!s || !s.arquivo_pdf)
      return res.status(404).json({ error: "Arquivo não encontrado" });

    const abs = ensureWithinBaseDir(
      path.resolve(__dirname, "../../", s.arquivo_pdf.replace(/^\//, "")),
      UPLOADS_DIR
    );
    if (!fs.existsSync(abs))
      return res.status(404).json({ error: "Arquivo não existe" });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${path.basename(abs)}"`
    );
    fs.createReadStream(abs).pipe(res);
  } catch (e) {
    console.error("[relatorios] pdf error:", e);
    res.status(500).json({ error: e.message });
  }
});

// ---------- DELETE /api/relatorios/:id (opcional) ----------
router.delete("/:id", async (req, res) => {
  try {
    const row = await db.getAsync(
      `SELECT arquivo_pdf FROM submissoes WHERE id = ?`,
      [req.params.id]
    );
    if (!row)
      return res.status(404).json({ error: "Relatório não encontrado" });

    // tenta apagar o arquivo
    try {
      const abs = ensureWithinBaseDir(
        path.resolve(__dirname, "../../", row.arquivo_pdf.replace(/^\//, "")),
        UPLOADS_DIR
      );
      if (fs.existsSync(abs)) fs.unlinkSync(abs);
    } catch (e) {
      // não falha se não conseguir remover o arquivo
      console.warn("[relatorios] delete file warn:", e.message);
    }

    await db.runAsync(`DELETE FROM submissoes WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error("[relatorios] delete error:", e);
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
