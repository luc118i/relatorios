// src/app.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const morgan = require("morgan");

// Rotas
const motoristaRoutes = require("./routes/motoristaRoutes");
const modeloRoutes = require("./routes/modeloRoutes");
const relatorioRoutes = require("./routes/relatorioRoutes");
const formularioRoutes = require("./routes/formularioRoutes");
const submissaoRoutes = require("./routes/submissaoRoutes");
const templateHtmlRoutes = require("./routes/templateRoutes");
const draftRoutes = require("./routes/draftRoutes");

const app = express();

/* =========================
 * Config
 * ========================= */
const DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const parseOrigins = (raw) =>
  (raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const ALLOWED_ORIGINS = [
  ...DEFAULT_ORIGINS,
  ...parseOrigins(process.env.FRONT_ORIGIN),
  ...parseOrigins(process.env.FRONT_ORIGINS),
];

const BODY_LIMIT = process.env.BODY_LIMIT || "25mb";

/* =========================
 * Middlewares
 * ========================= */
app.set("trust proxy", 1);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
      return cb(new Error(`Origin não permitido: ${origin}`));
    },
    credentials: true,
  })
);
app.options("*", cors());

if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

// ✅ Sirva TUDO que está em /uploads (inclui /uploads/drafts)
const uploadsAbs = path.resolve(__dirname, "../uploads");
app.use(
  "/uploads",
  express.static(uploadsAbs, {
    maxAge: process.env.UPLOADS_MAX_AGE || "30d",
    setHeaders(res) {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Timing-Allow-Origin", "*");
    },
  })
);

/* =========================
 * Healthcheck & meta
 * ========================= */
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/version", (_req, res) =>
  res.json({
    name: "relatorios-api",
    version: process.env.APP_VERSION || "dev",
    node: process.version,
    env: process.env.NODE_ENV || "development",
  })
);

/* =========================
 * Rotas
 * ========================= */
app.use("/api/motoristas", motoristaRoutes);
app.use("/api/modelos", modeloRoutes);
app.use("/api/relatorios", relatorioRoutes);

app.use("/api/templates/html", templateHtmlRoutes);
app.use("/api/formularios", formularioRoutes);
app.use("/api/submissoes", submissaoRoutes);

// ➕ Drafts
app.use("/api/drafts", draftRoutes);

/* =========================
 * 404 & Error handler
 * ========================= */
app.use((req, res) => res.status(404).json({ error: "Rota não encontrada" }));

app.use((err, _req, res, _next) => {
  if (err && err.message && /Origin não permitido/i.test(err.message)) {
    return res.status(403).json({ error: err.message });
  }
  if (err && err.type === "entity.too.large") {
    return res
      .status(413)
      .json({ error: `Payload muito grande. Limite: ${BODY_LIMIT}` });
  }
  if (err && err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "JSON malformado no body" });
  }
  console.error(err);
  const status = Number(err.status) || 500;
  res.status(status).json({ error: err.message || "Erro interno do servidor" });
});

app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));

module.exports = app;
