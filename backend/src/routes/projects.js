import { Router } from "express";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get("/", async (req, res) => {
  const projects = await prisma.project.findMany({
    where: { userId: req.userId },
    orderBy: { updatedAt: "desc" },
  });
  res.json(projects);
});

projectsRouter.get("/:id", async (req, res) => {
  const project = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!project) return res.status(404).json({ error: "Project not found" });
  res.json(project);
});

projectsRouter.post("/", async (req, res) => {
  const { title, width, height, canvasData } = req.body;

  if (!title || !width || !height) {
    return res.status(400).json({ error: "title, width, height are required" });
  }

  const project = await prisma.project.create({
    data: {
      title,
      width,
      height,
      canvasData: canvasData ?? {},
      userId: req.userId,
    },
  });

  res.status(201).json(project);
});

projectsRouter.put("/:id", async (req, res) => {
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!existing) return res.status(404).json({ error: "Project not found" });

  const { title, canvasData, thumbnail } = req.body;

  const project = await prisma.project.update({
    where: { id: req.params.id },
    data: {
      ...(title !== undefined && { title }),
      ...(canvasData !== undefined && { canvasData }),
      ...(thumbnail !== undefined && { thumbnail }),
    },
  });

  res.json(project);
});

projectsRouter.delete("/:id", async (req, res) => {
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!existing) return res.status(404).json({ error: "Project not found" });

  await prisma.project.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
