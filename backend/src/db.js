// src/db.js
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");

// -------- Config & Path --------
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(__dirname, "../dados.db");

// garante pasta do banco
try {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
} catch (e) {
  console.warn("[DB] Aviso ao criar diretório do banco:", e.message);
}

const db = new sqlite3.Database(DB_PATH);

// -------- Promises helpers --------
db.runAsync = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    })
  );

db.getAsync = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)))
  );

db.allAsync = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)))
  );

// -------- Small helpers --------
async function getTableColumns(table) {
  const rows = await db.allAsync(`PRAGMA table_info(${table})`);
  return new Set(rows.map((r) => r.name));
}

async function ensureColumn(table, column, typeDDL) {
  const cols = await getTableColumns(table);
  if (cols.has(column)) return;
  await db.runAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${typeDDL}`);
}

async function ensureIndex(indexName, table, onExpr) {
  await db.runAsync(
    `CREATE INDEX IF NOT EXISTS ${indexName} ON ${table} (${onExpr})`
  );
}

function shouldDisableWal() {
  if (process.env.DISABLE_WAL === "1") return true;
  const p = DB_PATH.toLowerCase();
  return (
    p.includes("onedrive") ||
    p.includes("dropbox") ||
    p.includes("google drive")
  );
}

// -------- Migrations (inclui drafts) --------
async function migrate() {
  // PRAGMAs
  await db.runAsync(`PRAGMA foreign_keys = ON`);
  await db.runAsync(`PRAGMA busy_timeout = 5000`);
  if (shouldDisableWal()) {
    await db.runAsync(`PRAGMA journal_mode = DELETE`);
  } else {
    try {
      await db.runAsync(`PRAGMA journal_mode = WAL`);
    } catch {
      await db.runAsync(`PRAGMA journal_mode = DELETE`);
    }
  }

  // Base/legado
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS motoristas (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS modelos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      caminho TEXT NOT NULL
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS relatorios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      motorista_id INTEGER,
      modelo_id INTEGER,
      dados TEXT,
      arquivo_pdf TEXT,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(motorista_id) REFERENCES motoristas(id),
      FOREIGN KEY(modelo_id) REFERENCES modelos(id)
    );
  `);

  // DOCX
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL,
      path TEXT NOT NULL,
      path_marked TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // HTML
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS html_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      html TEXT NOT NULL,
      css  TEXT,
      meta TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS formularios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      motorista_id   TEXT,
      motorista_nome TEXT,
      modelo_id      INTEGER,
      campos         TEXT NOT NULL,
      slug           TEXT,
      descricao      TEXT,
      meta           TEXT,
      template_type    TEXT NOT NULL DEFAULT 'html' CHECK (template_type IN ('html','docx')),
      html_template_id INTEGER,
      template_id      INTEGER,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(modelo_id)        REFERENCES modelos(id),
      FOREIGN KEY(html_template_id) REFERENCES html_templates(id) ON DELETE SET NULL,
      FOREIGN KEY(template_id)      REFERENCES templates(id)       ON DELETE SET NULL
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS submissoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formulario_id INTEGER NOT NULL,
      respostas     TEXT NOT NULL,
      arquivo_pdf   TEXT,
      imagens       TEXT,
      criado_em     DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(formulario_id) REFERENCES formularios(id) ON DELETE CASCADE
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS submissao_imagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submissao_id INTEGER NOT NULL,
      slot         TEXT,
      name         TEXT,
      caption      TEXT,
      mime         TEXT,
      width        INTEGER,
      height       INTEGER,
      size_bytes   INTEGER,
      abs_path     TEXT,
      public_url   TEXT,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(submissao_id) REFERENCES submissoes(id) ON DELETE CASCADE
    );
  `);

  // Drafts (rascunhos)
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS draft_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_id   TEXT NOT NULL,
      filename   TEXT NOT NULL,
      filepath   TEXT NOT NULL,
      mime       TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      criado_em  TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (draft_id) REFERENCES drafts(id) ON DELETE CASCADE
    );
  `);

  // Migrações idempotentes
  await ensureColumn("formularios", "slug", "TEXT").catch(() => {});
  await ensureColumn(
    "formularios",
    "ativo",
    "INTEGER NOT NULL DEFAULT 1"
  ).catch(() => {});
  await ensureIndex("idx_formularios_ativo", "formularios", "ativo");
  await ensureColumn("formularios", "descricao", "TEXT").catch(() => {});
  await ensureColumn("formularios", "meta", "TEXT").catch(() => {});
  await ensureColumn("formularios", "template_id", "INTEGER").catch(() => {});
  await ensureColumn(
    "formularios",
    "template_type",
    "TEXT DEFAULT 'html'"
  ).catch(() => {});
  await ensureColumn("formularios", "html_template_id", "INTEGER").catch(
    () => {}
  );
  await ensureColumn("submissoes", "imagens", "TEXT").catch(() => {});

  // Índices
  await ensureIndex(
    "idx_formularios_criado_em",
    "formularios",
    "criado_em DESC"
  );
  await ensureIndex(
    "idx_formularios_template_type",
    "formularios",
    "template_type"
  );
  await ensureIndex(
    "idx_formularios_html_template",
    "formularios",
    "html_template_id"
  );
  await ensureIndex(
    "idx_html_templates_created_at",
    "html_templates",
    "created_at"
  );
  await ensureIndex("idx_submissoes_formulario", "submissoes", "formulario_id");
  await ensureIndex("idx_submissoes_criado_em", "submissoes", "criado_em DESC");
  await ensureIndex(
    "idx_subimg_submissao",
    "submissao_imagens",
    "submissao_id"
  );
  await ensureIndex("idx_subimg_slot", "submissao_imagens", "slot");

  // Backfill
  await db.runAsync(
    `UPDATE formularios SET meta = NULL WHERE TRIM(COALESCE(meta, '')) = ''`
  );
  await db.runAsync(`
    UPDATE formularios
       SET template_type = 'html'
     WHERE (template_type IS NULL OR template_type = '')
       AND html_template_id IS NOT NULL
  `);
  await db.runAsync(`
    UPDATE formularios
       SET template_type = 'docx'
     WHERE (template_type IS NULL OR template_type = '')
       AND html_template_id IS NULL
       AND template_id IS NOT NULL
  `);
  await db.runAsync(`
    UPDATE formularios
       SET template_type = 'html'
     WHERE (template_type IS NULL OR template_type = '')
  `);
}

// Chame isto no server.js antes de app.listen()
async function initDB() {
  try {
    await migrate();
  } catch (err) {
    console.error("[DB MIGRATION] Erro ao migrar o banco:", err);
    throw err;
  }
}

// Exporta o handle do db (compatível com as rotas existentes) + initDB
module.exports = db;
module.exports.initDB = initDB;
