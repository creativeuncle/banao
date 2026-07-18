import { Router } from "express";
import { prisma } from "../db.js";

export const templatesRouter = Router();

templatesRouter.get("/", async (req, res) => {
  const { category } = req.query;
  const templates = await prisma.template.findMany({
    where: category ? { category } : undefined,
    orderBy: { createdAt: "desc" },
  });
  res.json(templates);
});

templatesRouter.get("/:id", async (req, res) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id },
  });
  if (!template) return res.status(404).json({ error: "Template not found" });
  res.json(template);
});
