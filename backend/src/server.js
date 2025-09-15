// src/server.js
const app = require("./app");
const path = require("path");
const fs = require("fs").promises;
const { initDB } = require("./db");

const PORT = process.env.PORT || 4000;
const UPLOADS = path.resolve(__dirname, "../uploads");
const DRAFTS_DIR = path.join(UPLOADS, "drafts");
const TTL_HOURS = Number(process.env.DRAFT_TTL_HOURS || 36);
const TTL_MS = TTL_HOURS * 60 * 60 * 1000;

async function sweepDrafts() {
  const now = Date.now();

  // garante que o diretório exista
  await fs.mkdir(DRAFTS_DIR, { recursive: true });

  let ids = [];
  try {
    ids = await fs.readdir(DRAFTS_DIR);
  } catch (err) {
    if (err.code === "ENOENT") return; // sem drafts ainda
    throw err;
  }

  for (const id of ids) {
    const jsonPath = path.join(DRAFTS_DIR, id, "draft.json");
    try {
      const raw = await fs.readFile(jsonPath, "utf8");
      const d = JSON.parse(raw);
      const created = new Date(d.createdAt || 0).getTime();
      if (!created || now - created > TTL_MS) {
        await fs.rm(path.join(DRAFTS_DIR, id), {
          recursive: true,
          force: true,
        });
      }
    } catch {
      // draft quebrado → remove pasta
      await fs.rm(path.join(DRAFTS_DIR, id), { recursive: true, force: true });
    }
  }
}

(async () => {
  try {
    // 🔸 1) inicializa/migra o banco (cria tabelas, inclusive drafts)
    await initDB();

    // 🔸 2) garante diretório de drafts e agenda limpeza
    await fs.mkdir(DRAFTS_DIR, { recursive: true });
    await sweepDrafts();
    setInterval(() => {
      sweepDrafts().catch((e) => console.error("[sweepDrafts@interval]", e));
    }, 30 * 60 * 1000);

    // 🔸 3) sobe o servidor
    app.listen(PORT, () => {
      console.log(`🚀 Servidor rodando na porta ${PORT}`);
    });

    // opcional: trate rejeições não-capturadas
    process.on("unhandledRejection", (reason) => {
      console.error("[unhandledRejection]", reason);
    });
  } catch (e) {
    console.error("Falha na inicialização:", e);
    process.exit(1);
  }
})();
