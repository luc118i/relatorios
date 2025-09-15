const express = require("express");
const router = express.Router();
const db = require("../db");

// Listar motoristas
router.get("/", (req, res) => {
  db.all("SELECT id, nome FROM motoristas", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Criar motorista com ID específico
router.post("/", (req, res) => {
  const { id, nome } = req.body; // AGORA RECEBE O ID TAMBÉM

  // VERIFICAÇÃO DE SEGURANÇA
  if (!id || !nome) {
    return res.status(400).json({ error: "ID e Nome são obrigatórios" });
  }

  db.run(
    "INSERT INTO motoristas (id, nome) VALUES (?, ?)", // INSERE ID E NOME
    [id, nome],
    function (err) {
      if (err) {
        // Se já existir um motorista com esse ID
        if (err.message.includes("UNIQUE constraint failed")) {
          return res.status(400).json({ error: "ID já existe" });
        }
        return res.status(500).json({ error: err.message });
      }
      res.json({ id, nome });
    }
  );
});

// Buscar motorista por ID específico
router.get("/:id", (req, res) => {
  const { id } = req.params;

  db.get("SELECT id, nome FROM motoristas WHERE id = ?", [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row)
      return res.status(404).json({ error: "Motorista não encontrado" });
    res.json(row);
  });
});

// Atualizar motorista
router.put("/:id", (req, res) => {
  const { id } = req.params;
  const { nome } = req.body;

  if (!nome) {
    return res.status(400).json({ error: "Nome é obrigatório" });
  }

  db.run(
    "UPDATE motoristas SET nome = ? WHERE id = ?",
    [nome, id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) {
        return res.status(404).json({ error: "Motorista não encontrado" });
      }
      res.json({ id, nome });
    }
  );
});

// Deletar motorista
router.delete("/:id", (req, res) => {
  const { id } = req.params;

  db.run("DELETE FROM motoristas WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) {
      return res.status(404).json({ error: "Motorista não encontrado" });
    }
    res.json({ message: "Motorista removido com sucesso" });
  });
});

module.exports = router;
