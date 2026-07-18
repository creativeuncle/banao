import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client.js";

const PRESET_SIZES = [
  { label: "Instagram Post", width: 1080, height: 1080 },
  { label: "Instagram Story", width: 1080, height: 1920 },
  { label: "Poster", width: 1240, height: 1754 },
  { label: "YouTube Thumbnail", width: 1280, height: 720 },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    api.get("/api/projects").then((res) => setProjects(res.data)).catch(() => {});
  }, []);

  async function createProject(preset) {
    const { data } = await api.post("/api/projects", {
      title: preset.label,
      width: preset.width,
      height: preset.height,
      canvasData: { objects: [] },
    });
    navigate(`/editor/${data.id}`);
  }

  return (
    <div className="container">
      <h2>Start a new design</h2>
      <div className="template-grid">
        {PRESET_SIZES.map((preset) => (
          <div key={preset.label} className="template-card" onClick={() => createProject(preset)}>
            <div>{preset.label}</div>
            <small>{preset.width}×{preset.height}</small>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: "2rem" }}>Your projects</h2>
      {projects.length === 0 && <p>No projects yet — create one above.</p>}
      <div className="template-grid">
        {projects.map((p) => (
          <div key={p.id} className="template-card" onClick={() => navigate(`/editor/${p.id}`)}>
            {p.title}
          </div>
        ))}
      </div>
    </div>
  );
}
