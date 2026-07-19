const HANDLE_SIZE = 9;

function ensureId(prefix = "obj") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export function createTextObject({ x, y, text = "Double-click to edit" }) {
  return {
    id: ensureId("text"),
    type: "text",
    x,
    y,
    width: 260,
    height: 44,
    text,
    fontSize: 32,
    fontFamily: "system-ui, sans-serif",
    fontWeight: "400",
    color: "#1a1a1a",
    align: "left",
  };
}

export function createRectObject({ x, y }) {
  return {
    id: ensureId("rect"),
    type: "rect",
    x,
    y,
    width: 220,
    height: 140,
    fill: "#6c4cff",
  };
}

export function createEllipseObject({ x, y }) {
  return {
    id: ensureId("ellipse"),
    type: "ellipse",
    x,
    y,
    width: 180,
    height: 180,
    fill: "#ff6b6b",
  };
}

export function createImageObject({ x, y, src, width, height }) {
  return { id: ensureId("image"), type: "image", x, y, width, height, src };
}

/**
 * Dependency-free 2D scene graph + renderer for the design editor.
 * Deliberately built on the raw Canvas API (no konva/fabric/etc) so the
 * editor's core doesn't depend on a third-party rendering library.
 */
export class CanvasEngine {
  constructor({ onChange } = {}) {
    this.objects = [];
    this.selectedId = null;
    this.history = [];
    this.historyIndex = -1;
    this.onChange = onChange;
    this.imageCache = new Map();
    this.onImageLoad = null;
  }

  loadObjects(objects) {
    this.objects = objects.map((o) => ({ ...o }));
    this.selectedId = null;
    this.history = [this.snapshot()];
    this.historyIndex = 0;
    this.warmImages();
    this.notify();
  }

  snapshot() {
    return JSON.stringify(this.objects);
  }

  pushHistory() {
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(this.snapshot());
    this.historyIndex = this.history.length - 1;
    this.notify();
  }

  undo() {
    if (this.historyIndex <= 0) return;
    this.historyIndex -= 1;
    this.objects = JSON.parse(this.history[this.historyIndex]);
    this.selectedId = null;
    this.notify();
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.historyIndex += 1;
    this.objects = JSON.parse(this.history[this.historyIndex]);
    this.selectedId = null;
    this.notify();
  }

  canUndo() {
    return this.historyIndex > 0;
  }

  canRedo() {
    return this.historyIndex < this.history.length - 1;
  }

  notify() {
    this.onChange?.(this.objects, this.selectedId);
  }

  addObject(obj) {
    this.objects.push(obj);
    this.selectedId = obj.id;
    this.warmImages();
    this.pushHistory();
    return obj;
  }

  updateObject(id, patch, { record = true } = {}) {
    this.objects = this.objects.map((o) => (o.id === id ? { ...o, ...patch } : o));
    if (record) this.pushHistory();
    else this.notify();
  }

  removeObject(id) {
    this.objects = this.objects.filter((o) => o.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    this.pushHistory();
  }

  select(id) {
    this.selectedId = id;
    this.notify();
  }

  reorder(id, direction) {
    const index = this.objects.findIndex((o) => o.id === id);
    if (index === -1) return;
    const target = direction === "forward" ? index + 1 : index - 1;
    if (target < 0 || target >= this.objects.length) return;
    const next = [...this.objects];
    [next[index], next[target]] = [next[target], next[index]];
    this.objects = next;
    this.pushHistory();
  }

  getObject(id) {
    return this.objects.find((o) => o.id === id) || null;
  }

  warmImages() {
    for (const obj of this.objects) {
      if (obj.type === "image" && obj.src && !this.imageCache.has(obj.src)) {
        const img = new Image();
        img.onload = () => this.onImageLoad?.();
        img.src = obj.src;
        this.imageCache.set(obj.src, img);
      }
    }
  }

  hitTest(x, y) {
    for (let i = this.objects.length - 1; i >= 0; i -= 1) {
      const o = this.objects[i];
      if (x >= o.x && x <= o.x + o.width && y >= o.y && y <= o.y + o.height) {
        return o;
      }
    }
    return null;
  }

  getHandleAt(x, y, scale) {
    const obj = this.getObject(this.selectedId);
    if (!obj) return null;
    const half = (HANDLE_SIZE / 2) / scale;
    const handles = this.getHandlePositions(obj);
    for (const [name, hx, hy] of handles) {
      if (Math.abs(x - hx) <= half && Math.abs(y - hy) <= half) return name;
    }
    return null;
  }

  getHandlePositions(obj) {
    const { x, y, width, height } = obj;
    return [
      ["nw", x, y],
      ["n", x + width / 2, y],
      ["ne", x + width, y],
      ["e", x + width, y + height / 2],
      ["se", x + width, y + height],
      ["s", x + width / 2, y + height],
      ["sw", x, y + height],
      ["w", x, y + height / 2],
    ];
  }

  resizeObject(id, handle, dx, dy, startBox) {
    let { x, y, width, height } = startBox;
    if (handle.includes("e")) width = Math.max(20, startBox.width + dx);
    if (handle.includes("s")) height = Math.max(20, startBox.height + dy);
    if (handle.includes("w")) {
      width = Math.max(20, startBox.width - dx);
      x = startBox.x + (startBox.width - width);
    }
    if (handle.includes("n")) {
      height = Math.max(20, startBox.height - dy);
      y = startBox.y + (startBox.height - height);
    }
    this.updateObject(id, { x, y, width, height }, { record: false });
  }

  render(ctx, artboard, scale) {
    const { width, height } = artboard;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    for (const obj of this.objects) {
      this.drawObject(ctx, obj);
    }

    const selected = this.getObject(this.selectedId);
    if (selected) this.drawSelection(ctx, selected, scale);

    ctx.restore();
  }

  drawObject(ctx, obj) {
    ctx.save();
    if (obj.type === "rect") {
      ctx.fillStyle = obj.fill;
      ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
    } else if (obj.type === "ellipse") {
      ctx.fillStyle = obj.fill;
      ctx.beginPath();
      ctx.ellipse(
        obj.x + obj.width / 2,
        obj.y + obj.height / 2,
        obj.width / 2,
        obj.height / 2,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (obj.type === "text") {
      ctx.fillStyle = obj.color;
      ctx.font = `${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
      ctx.textBaseline = "top";
      ctx.textAlign = obj.align;
      const tx = obj.align === "center" ? obj.x + obj.width / 2 : obj.align === "right" ? obj.x + obj.width : obj.x;
      const lines = String(obj.text).split("\n");
      lines.forEach((line, i) => {
        ctx.fillText(line, tx, obj.y + i * obj.fontSize * 1.25);
      });
    } else if (obj.type === "image") {
      const img = this.imageCache.get(obj.src);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
      } else {
        ctx.fillStyle = "#e2e2e5";
        ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
      }
    }
    ctx.restore();
  }

  drawSelection(ctx, obj, scale) {
    ctx.save();
    ctx.strokeStyle = "#6c4cff";
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);

    ctx.fillStyle = "#ffffff";
    const size = HANDLE_SIZE / scale;
    for (const [, hx, hy] of this.getHandlePositions(obj)) {
      ctx.fillRect(hx - size / 2, hy - size / 2, size, size);
      ctx.strokeRect(hx - size / 2, hy - size / 2, size, size);
    }
    ctx.restore();
  }
}

export const HANDLE_CURSORS = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};
