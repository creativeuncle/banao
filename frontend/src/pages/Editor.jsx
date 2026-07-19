import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api/client.js";
import {
  CanvasEngine,
  HANDLE_CURSORS,
  createEllipseObject,
  createImageObject,
  createRectObject,
  createTextObject,
} from "../canvas-engine/engine.js";

const ARTBOARD_PADDING = 48;

export default function Editor() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [objects, setObjects] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [activeTool, setActiveTool] = useState("text");
  const [saving, setSaving] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const [editingText, setEditingText] = useState(null);
  const [viewport, setViewport] = useState({ width: 760, height: 600 });

  const engineRef = useRef(null);
  const canvasRef = useRef(null);
  const canvasAreaRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragState = useRef(null);

  if (!engineRef.current) {
    engineRef.current = new CanvasEngine({
      onChange: (objs, selId) => {
        setObjects(objs);
        setSelectedId(selId);
        setHistoryTick((t) => t + 1);
      },
    });
  }
  const engine = engineRef.current;

  useEffect(() => {
    engine.onImageLoad = () => redraw();
  }, [engine]);

  useEffect(() => {
    api.get(`/api/projects/${id}`).then((res) => {
      setProject(res.data);
      engine.loadObjects(res.data.canvasData?.objects || []);
    });
  }, [id, engine]);

  useEffect(() => {
    const el = canvasAreaRef.current;
    if (!el) return;
    const update = () => setViewport({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = project
    ? Math.min(
        1,
        (viewport.width - ARTBOARD_PADDING) / project.width,
        (viewport.height - ARTBOARD_PADDING) / project.height
      )
    : 1;

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !project) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    engine.render(ctx, { width: project.width, height: project.height }, scale);
  }, [engine, project, scale]);

  useEffect(() => {
    redraw();
  }, [redraw, objects, selectedId]);

  useEffect(() => {
    if (!project) return;
    const canvas = canvasRef.current;
    canvas.width = project.width * scale;
    canvas.height = project.height * scale;
    redraw();
  }, [project, scale, redraw]);

  function toCanvasPoint(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  }

  function handlePointerDown(e) {
    const { x, y } = toCanvasPoint(e);
    const handle = engine.getHandleAt(x, y, scale);
    const selected = engine.getObject(selectedId);

    if (handle && selected) {
      dragState.current = { mode: "resize", handle, startBox: { ...selected }, startX: x, startY: y };
      return;
    }

    const hit = engine.hitTest(x, y);
    if (hit) {
      engine.select(hit.id);
      dragState.current = { mode: "move", startX: x, startY: y, startBox: { ...hit } };
    } else {
      engine.select(null);
      dragState.current = null;
    }
  }

  function handlePointerMove(e) {
    if (!dragState.current) {
      const { x, y } = toCanvasPoint(e);
      const handle = engine.getHandleAt(x, y, scale);
      canvasRef.current.style.cursor = handle ? HANDLE_CURSORS[handle] : engine.hitTest(x, y) ? "move" : "default";
      return;
    }
    const { x, y } = toCanvasPoint(e);
    const { mode, startX, startY, startBox, handle } = dragState.current;
    const dx = x - startX;
    const dy = y - startY;

    if (mode === "move") {
      engine.updateObject(startBox.id, { x: startBox.x + dx, y: startBox.y + dy }, { record: false });
      redraw();
    } else if (mode === "resize") {
      engine.resizeObject(startBox.id, handle, dx, dy, startBox);
      redraw();
    }
  }

  function handlePointerUp() {
    if (dragState.current) {
      engine.pushHistory();
    }
    dragState.current = null;
  }

  function handleDoubleClick(e) {
    const { x, y } = toCanvasPoint(e);
    const hit = engine.hitTest(x, y);
    if (hit?.type === "text") {
      setEditingText(hit);
    }
  }

  function commitTextEdit(value) {
    if (editingText) {
      engine.updateObject(editingText.id, { text: value });
    }
    setEditingText(null);
  }

  function addText() {
    const obj = createTextObject({ x: 80, y: 80 });
    engine.addObject(obj);
  }

  function addRect() {
    engine.addObject(createRectObject({ x: 80, y: 80 }));
  }

  function addEllipse() {
    engine.addObject(createEllipseObject({ x: 80, y: 80 }));
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxW = 240;
        const ratio = img.width / img.height || 1;
        const width = Math.min(maxW, img.width);
        const height = width / ratio;
        engine.addObject(createImageObject({ x: 80, y: 80, src: reader.result, width, height }));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function deleteSelected() {
    if (selectedId) engine.removeObject(selectedId);
  }

  async function saveProject() {
    setSaving(true);
    try {
      await api.put(`/api/projects/${id}`, { canvasData: { objects: engine.objects } });
    } finally {
      setSaving(false);
    }
  }

  function exportPng() {
    const link = document.createElement("a");
    link.download = `${project?.title || "banao-design"}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  }

  const selected = useMemo(() => engine.getObject(selectedId), [engine, selectedId, objects]);

  if (!project) return <div className="container">Loading...</div>;

  return (
    <div className="studio">
      <div className="studio-topbar">
        <div className="studio-title">{project.title}</div>
        <div className="studio-topbar-actions">
          <button className="icon-btn" disabled={!engine.canUndo()} onClick={() => engine.undo()} title="Undo">
            ↶
          </button>
          <button className="icon-btn" disabled={!engine.canRedo()} onClick={() => engine.redo()} title="Redo">
            ↷
          </button>
          <button className="btn secondary" onClick={saveProject} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
          <button className="btn" onClick={exportPng}>Download PNG</button>
        </div>
      </div>

      <div className="studio-body">
        <div className="studio-rail">
          {[
            { key: "text", label: "Text", icon: "T" },
            { key: "shapes", label: "Shapes", icon: "▭" },
            { key: "uploads", label: "Uploads", icon: "⬆" },
          ].map((tool) => (
            <button
              key={tool.key}
              className={`rail-btn ${activeTool === tool.key ? "active" : ""}`}
              onClick={() => setActiveTool(tool.key)}
            >
              <span className="rail-icon">{tool.icon}</span>
              {tool.label}
            </button>
          ))}
        </div>

        <div className="studio-panel">
          {activeTool === "text" && (
            <div className="panel-section">
              <h4>Text</h4>
              <button className="btn" onClick={addText}>+ Add a text box</button>
            </div>
          )}
          {activeTool === "shapes" && (
            <div className="panel-section">
              <h4>Shapes</h4>
              <div className="shape-grid">
                <button className="shape-swatch" onClick={addRect}>
                  <span style={{ background: "#6c4cff", width: 32, height: 22 }} />
                </button>
                <button className="shape-swatch" onClick={addEllipse}>
                  <span style={{ background: "#ff6b6b", width: 28, height: 28, borderRadius: "50%" }} />
                </button>
              </div>
            </div>
          )}
          {activeTool === "uploads" && (
            <div className="panel-section">
              <h4>Uploads</h4>
              <button className="btn secondary" onClick={() => fileInputRef.current.click()}>
                + Upload image
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleImageUpload} />
            </div>
          )}
        </div>

        <div className="studio-canvas-area" ref={canvasAreaRef}>
          <div className="stage-wrapper" style={{ position: "relative" }}>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onDoubleClick={handleDoubleClick}
            />
            {editingText && (
              <TextEditOverlay
                obj={editingText}
                scale={scale}
                onCommit={commitTextEdit}
              />
            )}
          </div>
        </div>

        <div className="studio-properties">
          {selected ? (
            <PropertiesPanel
              key={selected.id}
              obj={selected}
              onChange={(patch) => engine.updateObject(selected.id, patch)}
              onDelete={deleteSelected}
              onReorder={(dir) => engine.reorder(selected.id, dir)}
            />
          ) : (
            <p className="properties-empty">Select an element to edit its properties.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function TextEditOverlay({ obj, scale, onCommit }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      className="text-edit-overlay"
      defaultValue={obj.text}
      style={{
        left: obj.x * scale,
        top: obj.y * scale,
        width: obj.width * scale,
        height: obj.height * scale,
        fontSize: obj.fontSize * scale,
        fontFamily: obj.fontFamily,
        color: obj.color,
        textAlign: obj.align,
      }}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCommit(obj.text);
      }}
    />
  );
}

function PropertiesPanel({ obj, onChange, onDelete, onReorder }) {
  return (
    <div className="panel-section">
      <h4>Properties</h4>

      {obj.type === "text" && (
        <>
          <div className="form-field">
            <label>Font size</label>
            <input
              type="number"
              min={8}
              max={200}
              value={obj.fontSize}
              onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label>Color</label>
            <input type="color" value={obj.color} onChange={(e) => onChange({ color: e.target.value })} />
          </div>
          <div className="form-field">
            <label>Align</label>
            <select value={obj.align} onChange={(e) => onChange({ align: e.target.value })}>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>
        </>
      )}

      {(obj.type === "rect" || obj.type === "ellipse") && (
        <div className="form-field">
          <label>Fill</label>
          <input type="color" value={obj.fill} onChange={(e) => onChange({ fill: e.target.value })} />
        </div>
      )}

      <div className="form-field">
        <label>Layer</label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button className="btn secondary" onClick={() => onReorder("backward")}>Send back</button>
          <button className="btn secondary" onClick={() => onReorder("forward")}>Bring forward</button>
        </div>
      </div>

      <button className="btn secondary" style={{ marginTop: "1rem" }} onClick={onDelete}>
        Delete element
      </button>
    </div>
  );
}
