(function () {
  const body = document.body;
  const blocks = Array.from(document.querySelectorAll(".editable-card"));
  const canvases = Array.from(document.querySelectorAll(".edit-canvas"));
  const exportBtn = document.getElementById("exportLayoutBtn");
  const resetBtn = document.getElementById("resetLayoutBtn");
  const copyBtn = document.getElementById("copyLayoutBtn");
  const output = document.getElementById("layoutOutput");
  const draftStatus = document.getElementById("draftStatus");
  const importDraftBtn = document.getElementById("importDraftBtn");
  const importDraftInput = document.getElementById("importDraftInput");
  const downloadDraftBtn = document.getElementById("downloadDraftBtn");
  const textNodes = Array.from(document.querySelectorAll(".editable-text"));
  const sections = Array.from(document.querySelectorAll(".editable-section"));
  const SNAP_THRESHOLD = 10;
  const STORAGE_KEY = body.dataset.draftKey || "happysprite-mock-b-draft";
  const DRAFT_FILENAME = body.dataset.draftFilename || "happysprite-mock-b-draft.json";

  const defaults = new Map();
  const textDefaults = new Map();
  let active = null;
  let editingNode = null;

  blocks.forEach((block) => {
    defaults.set(block.dataset.block, {
      left: block.style.left,
      top: block.style.top,
      width: block.style.width,
      height: block.style.height,
    });

    block.addEventListener("pointerdown", onPointerDown);
  });

  sections.forEach((section) => {
    defaults.set(section.dataset.section, {
      height: section.style.height,
    });
    section.addEventListener("pointerdown", onSectionPointerDown);
  });

  canvases.forEach((canvas) => {
    ensureGuides(canvas);
  });

  textNodes.forEach((node) => {
    textDefaults.set(node.dataset.textId || "", node.textContent || "");
    node.addEventListener("dblclick", onTextDoubleClick);
    node.addEventListener("blur", onTextBlur);
    node.addEventListener("keydown", onTextKeyDown);
  });

  exportBtn?.addEventListener("click", exportLayout);
  resetBtn?.addEventListener("click", resetLayout);
  copyBtn?.addEventListener("click", copyLayout);
  importDraftBtn?.addEventListener("click", () => importDraftInput?.click());
  importDraftInput?.addEventListener("change", importDraftFromFile);
  downloadDraftBtn?.addEventListener("click", downloadDraftFile);

  loadDraft();
  exportLayout();

  function onPointerDown(event) {
    if (event.target instanceof HTMLElement && event.target.closest(".editable-text")) {
      return;
    }

    const block = event.currentTarget;
    const canvas = block.closest(".edit-canvas");
    if (!canvas) {
      return;
    }

    selectBlock(block);

    const rect = block.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const isResize = event.target instanceof HTMLElement && event.target.classList.contains("resize-handle");

    active = {
      block,
      canvas,
      canvasRect,
      pointerId: event.pointerId,
      type: isResize ? "resize" : "drag",
      startX: event.clientX,
      startY: event.clientY,
      startLeftPx: rect.left - canvasRect.left,
      startTopPx: rect.top - canvasRect.top,
      startWidthPx: rect.width,
      startHeightPx: rect.height,
    };

    block.setPointerCapture(event.pointerId);
    block.addEventListener("pointermove", onPointerMove);
    block.addEventListener("pointerup", onPointerUp);
    block.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(event) {
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }

    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;

    if (active.type === "drag") {
      const nextLeft = clamp(active.startLeftPx + dx, 0, active.canvasRect.width - active.startWidthPx);
      const nextTop = clamp(active.startTopPx + dy, 0, active.canvasRect.height - active.startHeightPx);
      const snapped = snapRect(active, {
        left: nextLeft,
        top: nextTop,
        width: active.startWidthPx,
        height: active.startHeightPx,
      });
      active.block.style.left = `${toPercent(snapped.left, active.canvasRect.width)}%`;
      active.block.style.top = `${Math.round(snapped.top)}px`;
    } else {
      const minWidth = parseInt(active.block.dataset.minWidth || "", 10) || 160;
      const minHeight = parseInt(active.block.dataset.minHeight || "", 10) || 120;
      const nextWidth = clamp(active.startWidthPx + dx, minWidth, active.canvasRect.width - active.startLeftPx);
      const nextHeight = clamp(active.startHeightPx + dy, minHeight, active.canvasRect.height - active.startTopPx);
      const snapped = snapRect(active, {
        left: active.startLeftPx,
        top: active.startTopPx,
        width: nextWidth,
        height: nextHeight,
      });
      active.block.style.width = `${toPercent(snapped.width, active.canvasRect.width)}%`;
      active.block.style.height = `${Math.round(snapped.height)}px`;
    }

    exportLayout();
  }

  function onSectionPointerDown(event) {
    const section = event.currentTarget;
    if (!(event.target instanceof HTMLElement) || !event.target.classList.contains("section-resize-handle")) {
      return;
    }

    const rect = section.getBoundingClientRect();
    active = {
      section,
      pointerId: event.pointerId,
      type: "section-resize",
      startY: event.clientY,
      startHeightPx: rect.height,
      minHeight: parseInt(section.dataset.minHeight || "", 10) || 260,
    };

    section.setPointerCapture(event.pointerId);
    section.addEventListener("pointermove", onSectionPointerMove);
    section.addEventListener("pointerup", onSectionPointerUp);
    section.addEventListener("pointercancel", onSectionPointerUp);
  }

  function onSectionPointerMove(event) {
    if (!active || active.type !== "section-resize" || event.pointerId !== active.pointerId) {
      return;
    }

    const dy = event.clientY - active.startY;
    const nextHeight = Math.max(active.minHeight, active.startHeightPx + dy);
    active.section.style.height = `${Math.round(nextHeight)}px`;
    exportLayout();
  }

  function onPointerUp(event) {
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }

    active.block.releasePointerCapture(event.pointerId);
    active.block.removeEventListener("pointermove", onPointerMove);
    active.block.removeEventListener("pointerup", onPointerUp);
    active.block.removeEventListener("pointercancel", onPointerUp);
    clearGuides(active.canvas);
    active = null;
  }

  function onSectionPointerUp(event) {
    if (!active || active.type !== "section-resize" || event.pointerId !== active.pointerId) {
      return;
    }

    active.section.releasePointerCapture(event.pointerId);
    active.section.removeEventListener("pointermove", onSectionPointerMove);
    active.section.removeEventListener("pointerup", onSectionPointerUp);
    active.section.removeEventListener("pointercancel", onSectionPointerUp);
    active = null;
  }

  function selectBlock(block) {
    blocks.forEach((item) => item.classList.toggle("selected", item === block));
  }

  function exportLayout() {
    const data = { sections: {}, canvases: {}, text: {} };
    sections.forEach((section) => {
      const key = section.dataset.section;
      if (!key) {
        return;
      }
      data.sections[key] = {
        height: section.style.height || `${Math.round(section.getBoundingClientRect().height)}px`,
      };
    });
    canvases.forEach((canvas) => {
      const key = canvas.dataset.canvas || "canvas";
      data.canvases[key] = Array.from(canvas.querySelectorAll(".editable-card")).map((block) => ({
        block: block.dataset.block,
        left: block.style.left,
        top: block.style.top,
        width: block.style.width,
        height: block.style.height,
      }));
    });

    textNodes.forEach((node) => {
      const key = node.dataset.textId;
      if (!key) {
        return;
      }
      data.text[key] = normalizeText(node.textContent || "");
    });

    output.value = JSON.stringify(data, null, 2);
    saveDraft(data);
  }

  function resetLayout() {
    blocks.forEach((block) => {
      const saved = defaults.get(block.dataset.block);
      if (!saved) {
        return;
      }
      block.style.left = saved.left;
      block.style.top = saved.top;
      block.style.width = saved.width;
      block.style.height = saved.height;
      block.classList.remove("selected");
    });

    sections.forEach((section) => {
      const saved = defaults.get(section.dataset.section);
      if (saved?.height) {
        section.style.height = saved.height;
      }
    });

    canvases.forEach((canvas) => clearGuides(canvas));

    textNodes.forEach((node) => {
      const key = node.dataset.textId || "";
      node.textContent = textDefaults.get(key) || "";
      node.removeAttribute("contenteditable");
      node.classList.remove("editing");
    });

    editingNode = null;
    clearDraft();

    exportLayout();
  }

  async function copyLayout() {
    exportLayout();
    try {
      await navigator.clipboard.writeText(output.value);
      copyBtn.textContent = "已复制";
      window.setTimeout(() => {
        copyBtn.textContent = "复制 JSON";
      }, 1200);
    } catch {
      copyBtn.textContent = "复制失败";
      window.setTimeout(() => {
        copyBtn.textContent = "复制 JSON";
      }, 1200);
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function toPercent(value, total) {
    return Math.max(0, Math.min(100, (value / total) * 100)).toFixed(2);
  }

  function onTextDoubleClick(event) {
    event.stopPropagation();
    const node = event.currentTarget;
    if (!(node instanceof HTMLElement)) {
      return;
    }

    if (editingNode && editingNode !== node) {
      finishEditing(editingNode);
    }

    editingNode = node;
    node.setAttribute("contenteditable", "true");
    node.classList.add("editing");
    node.focus();
    document.execCommand?.("selectAll", false);
  }

  function onTextBlur(event) {
    const node = event.currentTarget;
    if (!(node instanceof HTMLElement)) {
      return;
    }
    finishEditing(node);
  }

  function onTextKeyDown(event) {
    const node = event.currentTarget;
    if (!(node instanceof HTMLElement)) {
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      finishEditing(node);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      const key = node.dataset.textId || "";
      node.textContent = textDefaults.get(key) || node.textContent || "";
      finishEditing(node);
    }
  }

  function finishEditing(node) {
    node.textContent = normalizeText(node.textContent || "");
    node.removeAttribute("contenteditable");
    node.classList.remove("editing");
    if (editingNode === node) {
      editingNode = null;
    }
    exportLayout();
  }

  function normalizeText(value) {
    return value.replace(/\s+\n/g, "\n").replace(/\n\s+/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
  }

  function saveDraft(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setDraftStatus("草稿已保存");
    } catch {
      setDraftStatus("草稿保存失败");
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setDraftStatus("未保存草稿");
        return;
      }

      const data = JSON.parse(raw);
      applyDraftData(data);

      setDraftStatus("草稿已加载");
    } catch {
      setDraftStatus("草稿读取失败");
    }
  }

  function clearDraft() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      setDraftStatus("草稿已清除");
    } catch {
      setDraftStatus("草稿清除失败");
    }
  }

  function setDraftStatus(message) {
    if (!draftStatus) {
      return;
    }
    draftStatus.textContent = message;
  }

  async function importDraftFromFile(event) {
    const input = event.currentTarget;
    const file = input?.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      applyDraftData(data);
      exportLayout();
      setDraftStatus("草稿文件已导入");
    } catch {
      setDraftStatus("导入失败");
    } finally {
      if (input) {
        input.value = "";
      }
    }
  }

  function downloadDraftFile() {
    exportLayout();
    const blob = new Blob([output.value], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = DRAFT_FILENAME;
    link.click();
    URL.revokeObjectURL(url);
    setDraftStatus("草稿文件已导出");
  }

  function applyDraftData(data) {
    if (data.sections) {
      sections.forEach((section) => {
        const key = section.dataset.section;
        if (key && data.sections[key]?.height) {
          section.style.height = data.sections[key].height;
        }
      });
    }

    if (data.canvases) {
      Object.entries(data.canvases).forEach(([canvasKey, items]) => {
        const canvas = canvases.find((item) => item.dataset.canvas === canvasKey);
        if (!canvas || !Array.isArray(items)) {
          return;
        }
        items.forEach((saved) => {
          const block = canvas.querySelector(`.editable-card[data-block="${saved.block}"]`);
          if (!block) {
            return;
          }
          block.style.left = saved.left || block.style.left;
          block.style.top = saved.top || block.style.top;
          block.style.width = saved.width || block.style.width;
          block.style.height = saved.height || block.style.height;
        });
      });
    }

    if (data.text) {
      textNodes.forEach((node) => {
        const key = node.dataset.textId;
        if (key && typeof data.text[key] === "string") {
          node.textContent = data.text[key];
        }
      });
    }
  }

  function snapRect(stateRef, rect) {
    const canvas = stateRef.canvas;
    const guides = getGuides(canvas);
    const others = blocks
      .filter((block) => block !== stateRef.block && block.closest(".edit-canvas") === canvas)
      .map((block) => {
        const style = window.getComputedStyle(block);
        const left = pxFromStyle(block.style.left, canvas.clientWidth);
        const top = parseFloat(block.style.top || "0");
        const width = block.getBoundingClientRect().width;
        const height = block.getBoundingClientRect().height;
        return {
          left,
          top,
          right: left + width,
          bottom: top + height,
          centerX: left + width / 2,
          centerY: top + height / 2,
          width,
          height,
          style,
        };
      });

    const current = {
      left: rect.left,
      top: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      width: rect.width,
      height: rect.height,
    };

    const snapX = { delta: SNAP_THRESHOLD + 1, value: null };
    const snapY = { delta: SNAP_THRESHOLD + 1, value: null };
    const xCandidates = [
      { kind: "left", value: 0 },
      { kind: "right", value: canvas.clientWidth },
      { kind: "centerX", value: canvas.clientWidth / 2 },
    ];
    const yCandidates = [
      { kind: "top", value: 0 },
      { kind: "bottom", value: canvas.clientHeight },
      { kind: "centerY", value: canvas.clientHeight / 2 },
    ];

    others.forEach((other) => {
      xCandidates.push(
        { kind: "left", value: other.left },
        { kind: "right", value: other.right },
        { kind: "centerX", value: other.centerX }
      );
      yCandidates.push(
        { kind: "top", value: other.top },
        { kind: "bottom", value: other.bottom },
        { kind: "centerY", value: other.centerY }
      );
    });

    xCandidates.forEach((candidate) => {
      ["left", "right", "centerX"].forEach((key) => {
        const delta = Math.abs(current[key] - candidate.value);
        if (delta < snapX.delta && delta <= SNAP_THRESHOLD) {
          snapX.delta = delta;
          snapX.value = { candidate, key };
        }
      });
    });

    yCandidates.forEach((candidate) => {
      ["top", "bottom", "centerY"].forEach((key) => {
        const delta = Math.abs(current[key] - candidate.value);
        if (delta < snapY.delta && delta <= SNAP_THRESHOLD) {
          snapY.delta = delta;
          snapY.value = { candidate, key };
        }
      });
    });

    clearGuides(canvas);

    if (snapX.value) {
      const offset = snapX.value.candidate.value - current[snapX.value.key];
      if (stateRef.type === "drag") {
        rect.left += offset;
      } else {
        rect.width += offset;
      }
      guides.vertical.style.left = `${Math.round(snapX.value.candidate.value)}px`;
      guides.vertical.hidden = false;
    }

    if (snapY.value) {
      const offset = snapY.value.candidate.value - current[snapY.value.key];
      if (stateRef.type === "drag") {
        rect.top += offset;
      } else {
        rect.height += offset;
      }
      guides.horizontal.style.top = `${Math.round(snapY.value.candidate.value)}px`;
      guides.horizontal.hidden = false;
    }

    rect.left = clamp(rect.left, 0, canvas.clientWidth - rect.width);
    rect.top = clamp(rect.top, 0, canvas.clientHeight - rect.height);
    rect.width = clamp(rect.width, parseInt(stateRef.block.dataset.minWidth || "", 10) || 160, canvas.clientWidth - rect.left);
    rect.height = clamp(rect.height, parseInt(stateRef.block.dataset.minHeight || "", 10) || 120, canvas.clientHeight - rect.top);

    return rect;
  }

  function pxFromStyle(value, totalWidth) {
    if (!value) {
      return 0;
    }
    if (value.endsWith("%")) {
      return (parseFloat(value) / 100) * totalWidth;
    }
    return parseFloat(value);
  }

  function ensureGuides(canvas) {
    if (canvas.querySelector(".snap-guide.vertical")) {
      return;
    }

    const vertical = document.createElement("div");
    vertical.className = "snap-guide vertical";
    vertical.hidden = true;
    const horizontal = document.createElement("div");
    horizontal.className = "snap-guide horizontal";
    horizontal.hidden = true;
    canvas.append(vertical, horizontal);
  }

  function getGuides(canvas) {
    return {
      vertical: canvas.querySelector(".snap-guide.vertical"),
      horizontal: canvas.querySelector(".snap-guide.horizontal"),
    };
  }

  function clearGuides(canvas) {
    const guides = getGuides(canvas);
    if (guides.vertical) {
      guides.vertical.hidden = true;
    }
    if (guides.horizontal) {
      guides.horizontal.hidden = true;
    }
  }
})();
