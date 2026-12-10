import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

// the owner and office staff use this so a repeat customer isn't retyped.
// Deleting a contact stays owner-only.
router.get("/", requireAuth("viewer"), (req, res) => {
  if (req.role !== "owner" && req.role !== "office") return res.status(403).json({ error: "Editor access required" });
  const rows = db.prepare(`SELECT * FROM contacts ORDER BY name COLLATE NOCASE ASC`).all();
  res.json(rows);
});

router.delete("/:id", requireAuth("owner"), (req, res) => {
  db.prepare(`DELETE FROM contacts WHERE id = ?`).run(req.params.id);
  res.status(204).end();
});

export default router;
