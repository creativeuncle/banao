import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Stage, Layer, Rect, Text, Image as KonvaImage, Transformer } from "react-konva";
import useImage from "use-image";
import { api } from "../api/client.js";

let idCounter = 0;
function nextId() {
  idCounter += 1;
  return `obj-${Date.now()}-${idCounter}`;
}

function ImageNode({ shape, isSelected, onSelect, onChange }) {
  const [img] = useImage(shape.src, "anonymous");
  return (
    <KonvaImage
      id={shape.id}
      image={img}
      x={shape.x}
      y={shape.y}
      width={shape.width}
      height={shape.height}
      draggable
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={(e) => onChange({ ...shape, x: e.target.x(), y: e.target.y() })}
      onTransformEnd={(e) => {
        const node = e.target;
        onChange({
          ...shape,
          x: node.x(),
          y: node.y(),
          width: node.width() * node.scaleX(),
          height: node.height() * node.scaleY(),
        });
        node.scaleX(1);
        node.scaleY(1);
      }}
    />
  );
}

export default function Editor() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [shapes, setShapes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [saving, setSaving] = useState(false);
  const stageRef = useRef(null);
  const transformerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    api.get(`/api/projects/${id}`).then((res) => {
      setProject(res.data);
      setShapes(res.data.canvasData?.objects || []);
    });
  }, [id]);

  useEffect(() => {
    if (!transformerRef.current) return;
    const stage = stageRef.current;
    const node = selectedId ? stage.findOne(`#${selectedId}`) : null;
    transformerRef.current.nodes(node ? [node] : []);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedId, shapes]);

  function updateShape(updated) {
    setShapes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }

  function addText() {
    setShapes((prev) => [
      ...prev,
      { id: nextId(), type: "text", x: 60, y: 60, text: "Double-click to edit", fontSize: 32, fill: "#1a1a1a" },
    ]);
  }

  function addRect() {
    setShapes((prev) => [
      ...prev,
      { id: nextId(), type: "rect", x: 60, y: 60, width: 200, height: 120, fill: "#6c4cff" },
    ]);
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setShapes((prev) => [
        ...prev,
        { id: nextId(), type: "image", x: 60, y: 60, width: 200, height: 200, src: reader.result },
      ]);
    };
    reader.readAsDataURL(file);
  }

  function deleteSelected() {
    if (!selectedId) return;
    setShapes((prev) => prev.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  }

  async function saveProject() {
    setSaving(true);
    try {
      await api.put(`/api/projects/${id}`, { canvasData: { objects: shapes } });
    } finally {
      setSaving(false);
    }
  }

  function exportPng() {
    const uri = stageRef.current.toDataURL({ pixelRatio: 2 });
    const link = document.createElement("a");
    link.download = `${project?.title || "banao-design"}.png`;
    link.href = uri;
    link.click();
  }

  if (!project) return <div className="container">Loading...</div>;

  const scale = Math.min(1, 900 / project.width);

  return (
    <div className="editor-layout">
      <div className="editor-sidebar">
        <button className="btn" onClick={addText}>+ Text</button>
        <button className="btn" onClick={addRect}>+ Rectangle</button>
        <button className="btn secondary" onClick={() => fileInputRef.current.click()}>+ Image</button>
        <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleImageUpload} />
        <button className="btn secondary" onClick={deleteSelected} disabled={!selectedId}>Delete selected</button>
        <hr />
        <button className="btn" onClick={saveProject} disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button className="btn secondary" onClick={exportPng}>Download PNG</button>
      </div>

      <div className="editor-canvas-area">
        <div className="stage-wrapper">
          <Stage
            ref={stageRef}
            width={project.width * scale}
            height={project.height * scale}
            scaleX={scale}
            scaleY={scale}
            onMouseDown={(e) => {
              if (e.target === e.target.getStage()) setSelectedId(null);
            }}
          >
            <Layer>
              <Rect x={0} y={0} width={project.width} height={project.height} fill="#ffffff" />
              {shapes.map((shape) => {
                if (shape.type === "rect") {
                  return (
                    <Rect
                      key={shape.id}
                      id={shape.id}
                      x={shape.x}
                      y={shape.y}
                      width={shape.width}
                      height={shape.height}
                      fill={shape.fill}
                      draggable
                      onClick={() => setSelectedId(shape.id)}
                      onTap={() => setSelectedId(shape.id)}
                      onDragEnd={(e) => updateShape({ ...shape, x: e.target.x(), y: e.target.y() })}
                      onTransformEnd={(e) => {
                        const node = e.target;
                        updateShape({
                          ...shape,
                          x: node.x(),
                          y: node.y(),
                          width: node.width() * node.scaleX(),
                          height: node.height() * node.scaleY(),
                        });
                        node.scaleX(1);
                        node.scaleY(1);
                      }}
                    />
                  );
                }
                if (shape.type === "text") {
                  return (
                    <Text
                      key={shape.id}
                      id={shape.id}
                      x={shape.x}
                      y={shape.y}
                      text={shape.text}
                      fontSize={shape.fontSize}
                      fill={shape.fill}
                      draggable
                      onClick={() => setSelectedId(shape.id)}
                      onTap={() => setSelectedId(shape.id)}
                      onDragEnd={(e) => updateShape({ ...shape, x: e.target.x(), y: e.target.y() })}
                      onDblClick={() => {
                        const next = window.prompt("Edit text", shape.text);
                        if (next !== null) updateShape({ ...shape, text: next });
                      }}
                    />
                  );
                }
                if (shape.type === "image") {
                  return (
                    <ImageNode
                      key={shape.id}
                      shape={{ ...shape, id: shape.id }}
                      isSelected={selectedId === shape.id}
                      onSelect={() => setSelectedId(shape.id)}
                      onChange={updateShape}
                    />
                  );
                }
                return null;
              })}
              <Transformer ref={transformerRef} />
            </Layer>
          </Stage>
        </div>
      </div>
    </div>
  );
}
