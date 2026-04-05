const DEFAULT_OUTPUT_SIZE = 512;
const MIN_AUTO_COLUMNS = 4;
const MAX_SHEET_COLUMNS = 6;
const SEEK_TIMEOUT_MS = 2500;

const state = {
  mediaUrl: "",
  mediaFile: null,
  mediaKind: "",
  mediaName: "",
  mediaMime: "",
  frames: [],
  processedFrames: [],
  pickedColor: null,
  spriteDataUrl: "",
  sourceWidth: 0,
  sourceHeight: 0,
  sourceDuration: 0,
  selectedFrameIndex: 0,
  extractedFrameCount: 0,
  latestExportPlan: null,
  previewFrameIndex: 0,
  inspectionBgColor: "#ffffff",
};

const elements = {
  mediaInput: document.getElementById("videoInput"),
  frameCount: document.getElementById("frameCount"),
  frameCountValue: document.getElementById("frameCountValue"),
  previewFps: document.getElementById("previewFps"),
  previewFpsValue: document.getElementById("previewFpsValue"),
  tolerance: document.getElementById("tolerance"),
  toleranceValue: document.getElementById("toleranceValue"),
  shrink: document.getElementById("shrink"),
  shrinkValue: document.getElementById("shrinkValue"),
  trimFrames: document.getElementById("trimFrames"),
  alignBottom: document.getElementById("alignBottom"),
  mirrorFrames: document.getElementById("mirrorFrames"),
  outputLongEdge: document.getElementById("outputLongEdge"),
  extractBtn: document.getElementById("extractBtn"),
  buildBtn: document.getElementById("buildBtn"),
  downloadBtn: document.getElementById("downloadBtn"),
  status: document.getElementById("status"),
  sourceVideo: document.getElementById("sourceVideo"),
  sourceImage: document.getElementById("sourceImage"),
  samplingCanvas: document.getElementById("samplingCanvas"),
  processedPreviewCanvas: document.getElementById("processedPreviewCanvas"),
  inspectionCanvas: document.getElementById("inspectionCanvas"),
  pickedColor: document.getElementById("pickedColor"),
  pickedColorText: document.getElementById("pickedColorText"),
  folderTipText: document.getElementById("folderTipText"),
  spriteCanvas: document.getElementById("spriteCanvas"),
  sheetInfo: document.getElementById("sheetInfo"),
  inspectionModal: document.getElementById("inspectionModal"),
  inspectionModalCanvas: document.getElementById("inspectionModalCanvas"),
  closeInspectionModal: document.getElementById("closeInspectionModal"),
  mediaName: document.getElementById("mediaName"),
  mediaNameMirror: document.getElementById("mediaNameMirror"),
  mediaType: document.getElementById("mediaType"),
  mediaTypeMirror: document.getElementById("mediaTypeMirror"),
  mediaSize: document.getElementById("mediaSize"),
  mediaSizeMirror: document.getElementById("mediaSizeMirror"),
  mediaDuration: document.getElementById("mediaDuration"),
  mediaFrameInfo: document.getElementById("mediaFrameInfo"),
  mediaFrameInfoMirror: document.getElementById("mediaFrameInfoMirror"),
  paletteSwatches: Array.from(document.querySelectorAll(".palette-swatch")),
};

const samplingCtx = elements.samplingCanvas.getContext("2d", { willReadFrequently: true });
const spriteCtx = elements.spriteCanvas.getContext("2d");
const processedPreviewCtx = elements.processedPreviewCanvas.getContext("2d");
const inspectionCtx = elements.inspectionCanvas.getContext("2d");
const inspectionModalCtx = elements.inspectionModalCanvas?.getContext("2d");
let previewIntervalId = null;

elements.mediaInput.addEventListener("change", handleMediaUpload);
elements.extractBtn.addEventListener("click", extractFrames);
elements.buildBtn.addEventListener("click", () => buildSpriteSheet(false));
elements.downloadBtn.addEventListener("click", downloadSpriteSheet);
elements.frameCount.addEventListener("input", handleFrameCountInput);
elements.previewFps.addEventListener("input", handlePreviewFpsInput);
elements.tolerance.addEventListener("input", handleOptionInput);
elements.shrink.addEventListener("input", handleOptionInput);
elements.trimFrames.addEventListener("change", rerenderProcessedViews);
elements.alignBottom.addEventListener("change", refreshSpriteSheetIfReady);
elements.mirrorFrames.addEventListener("change", refreshSpriteSheetIfReady);
elements.outputLongEdge.addEventListener("input", refreshSpriteSheetIfReady);
elements.samplingCanvas.addEventListener("click", (event) => {
  pickColorFromCanvas(event, elements.samplingCanvas, samplingCtx);
});
elements.inspectionCanvas.addEventListener("click", openInspectionLightbox);
elements.closeInspectionModal?.addEventListener("click", closeInspectionLightbox);
elements.inspectionModal?.addEventListener("click", (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && target.dataset.closeLightbox === "true") {
    closeInspectionLightbox();
  }
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeInspectionLightbox();
  }
});
elements.sourceVideo.addEventListener("seeked", drawCurrentSourceToSamplingCanvas);
elements.sourceVideo.addEventListener("loadeddata", drawCurrentSourceToSamplingCanvas);
elements.sourceImage.addEventListener("load", drawCurrentSourceToSamplingCanvas);
elements.paletteSwatches.forEach((button) => {
  button.addEventListener("click", () => selectInspectionBg(button.dataset.bg || "#ffffff"));
});

initializeView();

function initializeView() {
  syncFrameCountValue();
  elements.previewFpsValue.textContent = elements.previewFps.value;
  elements.toleranceValue.textContent = elements.tolerance.value;
  elements.shrinkValue.textContent = elements.shrink.value;
  resetMediaInfo();
  resetProcessedPreview();
  resetInspectionPreview();
  resetOutput();
  updatePickedColor(null);
  updateOutputTip();
  showSource("none");
  setStatus("等待上传视频或 GIF。");
}

function handleFrameCountInput() {
  syncFrameCountValue();
}

function handlePreviewFpsInput() {
  elements.previewFpsValue.textContent = elements.previewFps.value;
  restartPreviewPlayback();
}

function handleOptionInput(event) {
  if (event.target === elements.tolerance) {
    elements.toleranceValue.textContent = elements.tolerance.value;
  }
  if (event.target === elements.shrink) {
    elements.shrinkValue.textContent = elements.shrink.value;
  }
  rerenderProcessedViews();
}

function setStatus(message) {
  elements.status.textContent = message;
}

function handleMediaUpload(event) {
  const [file] = event.target.files;
  if (!file) {
    return;
  }

  if (file.type.startsWith("video/")) {
    setupVideoMedia(file);
    return;
  }

  if (file.type === "image/gif") {
    setupGifMedia(file);
    return;
  }

  setStatus("仅支持视频文件或 GIF 文件。");
}

function resetStateForNewMedia(file, mediaKind) {
  if (state.mediaUrl) {
    URL.revokeObjectURL(state.mediaUrl);
  }

  state.mediaUrl = URL.createObjectURL(file);
  state.mediaFile = file;
  state.mediaKind = mediaKind;
  state.mediaName = file.name;
  state.mediaMime = file.type;
  state.frames = [];
  state.processedFrames = [];
  state.pickedColor = null;
  state.spriteDataUrl = "";
  state.sourceWidth = 0;
  state.sourceHeight = 0;
  state.sourceDuration = 0;
  state.selectedFrameIndex = 0;
  state.extractedFrameCount = 0;
  state.latestExportPlan = null;
  state.previewFrameIndex = 0;

  updatePickedColor(null);
  stopPreviewPlayback();
  resetProcessedPreview();
  resetInspectionPreview();
  resetOutput();
  updateOutputTip(file.name.replace(/\.[^.]+$/, ""));
  renderMediaInfo();
  elements.buildBtn.disabled = true;
  elements.downloadBtn.disabled = true;
}

function setupVideoMedia(file) {
  resetStateForNewMedia(file, "video");
  showSource("video");
  elements.sourceVideo.src = state.mediaUrl;
  elements.extractBtn.disabled = false;
  setStatus(`已载入视频 ${file.name}。下一步点击“自动抽帧”。`);

  elements.sourceVideo.addEventListener(
    "loadedmetadata",
    () => {
      state.sourceWidth = elements.sourceVideo.videoWidth;
      state.sourceHeight = elements.sourceVideo.videoHeight;
      state.sourceDuration = normalizeDuration(elements.sourceVideo.duration);
      fitSamplingCanvas(state.sourceWidth, state.sourceHeight);
      drawCurrentSourceToSamplingCanvas();
      renderMediaInfo();
    },
    { once: true }
  );
}

function setupGifMedia(file) {
  resetStateForNewMedia(file, "gif");
  showSource("image");
  elements.sourceImage.src = state.mediaUrl;
  elements.extractBtn.disabled = false;
  setStatus(`已载入 GIF ${file.name}。下一步点击“自动抽帧”。`);
}

function showSource(kind) {
  elements.sourceVideo.hidden = kind !== "video";
  elements.sourceImage.hidden = kind !== "image";
}

function renderMediaInfo() {
  const mediaName = state.mediaName || "未上传";
  const mediaType = state.mediaKind
    ? `${state.mediaKind.toUpperCase()}${state.mediaMime ? ` · ${state.mediaMime}` : ""}`
    : "未识别";
  const mediaSize =
    state.sourceWidth && state.sourceHeight
      ? `${state.sourceWidth} x ${state.sourceHeight}`
      : "待读取";
  const mediaDuration =
    state.sourceDuration > 0 ? `${state.sourceDuration.toFixed(2)}s` : "无/待读取";
  const mediaFrameInfo =
    state.extractedFrameCount > 0 ? `${state.extractedFrameCount} 帧` : "待抽帧";

  elements.mediaName.textContent = mediaName;
  if (elements.mediaNameMirror) {
    elements.mediaNameMirror.textContent = mediaName;
  }

  elements.mediaType.textContent = mediaType;
  if (elements.mediaTypeMirror) {
    elements.mediaTypeMirror.textContent = mediaType;
  }

  elements.mediaSize.textContent = mediaSize;
  if (elements.mediaSizeMirror) {
    elements.mediaSizeMirror.textContent = mediaSize;
  }

  elements.mediaDuration.textContent = mediaDuration;
  elements.mediaFrameInfo.textContent = mediaFrameInfo;
  if (elements.mediaFrameInfoMirror) {
    elements.mediaFrameInfoMirror.textContent = mediaFrameInfo;
  }
}

function syncFrameCountValue() {
  if (elements.frameCountValue) {
    elements.frameCountValue.textContent = elements.frameCount.value;
  }
}

function resetMediaInfo() {
  state.mediaName = "";
  state.mediaMime = "";
  state.mediaKind = "";
  state.sourceWidth = 0;
  state.sourceHeight = 0;
  state.sourceDuration = 0;
  state.extractedFrameCount = 0;
  renderMediaInfo();
}

function fitSamplingCanvas(width, height) {
  const maxWidth = 480;
  const ratio = width / height || 1;
  const canvasWidth = Math.min(maxWidth, width || maxWidth);
  const canvasHeight = Math.max(1, Math.round(canvasWidth / ratio));
  elements.samplingCanvas.width = canvasWidth;
  elements.samplingCanvas.height = canvasHeight;
}

function drawCurrentSourceToSamplingCanvas() {
  if (state.mediaKind === "video") {
    drawVideoToSamplingCanvas();
    return;
  }

  if (state.mediaKind === "gif") {
    drawImageToSamplingCanvas();
  }
}

function drawVideoToSamplingCanvas() {
  if (!state.sourceWidth || !state.sourceHeight) {
    return;
  }

  samplingCtx.clearRect(0, 0, elements.samplingCanvas.width, elements.samplingCanvas.height);
  samplingCtx.imageSmoothingEnabled = false;
  samplingCtx.drawImage(
    elements.sourceVideo,
    0,
    0,
    elements.samplingCanvas.width,
    elements.samplingCanvas.height
  );
}

function drawImageToSamplingCanvas() {
  if (!elements.sourceImage.naturalWidth || !elements.sourceImage.naturalHeight) {
    return;
  }

  if (!state.sourceWidth || !state.sourceHeight) {
    state.sourceWidth = elements.sourceImage.naturalWidth;
    state.sourceHeight = elements.sourceImage.naturalHeight;
    fitSamplingCanvas(state.sourceWidth, state.sourceHeight);
    renderMediaInfo();
  }

  samplingCtx.clearRect(0, 0, elements.samplingCanvas.width, elements.samplingCanvas.height);
  samplingCtx.imageSmoothingEnabled = false;
  samplingCtx.drawImage(
    elements.sourceImage,
    0,
    0,
    elements.samplingCanvas.width,
    elements.samplingCanvas.height
  );
}

async function extractFrames() {
  const frameCount = clampNumber(parseInt(elements.frameCount.value, 10), 2, 16);
  elements.frameCount.value = String(frameCount);
  syncFrameCountValue();

  if (!state.mediaFile || !state.mediaKind) {
    setStatus("请先上传视频或 GIF。");
    return;
  }

  setStatus("正在抽帧，请稍等。");
  state.frames = [];
  state.processedFrames = [];
  state.selectedFrameIndex = 0;
  state.extractedFrameCount = 0;
  state.latestExportPlan = null;
  state.previewFrameIndex = 0;
  stopPreviewPlayback();
  resetProcessedPreview();
  resetInspectionPreview();
  resetOutput();
  elements.buildBtn.disabled = true;

  try {
    const extracted = state.mediaKind === "video"
      ? await extractFramesFromVideo(frameCount)
      : await extractFramesFromGif(frameCount);

    state.frames = extracted;
    state.extractedFrameCount = extracted.length;
    renderMediaInfo();

    if (state.pickedColor) {
      rerenderProcessedViews();
      setStatus(`已按当前底色与参数重新抽出 ${extracted.length} 帧，并自动更新动图预览。`);
      return;
    }

    setStatus(`已抽出 ${extracted.length} 帧。请点击原始帧背景区域取色。`);
  } catch (error) {
    setStatus(getExtractErrorMessage(error));
  }
}

async function extractFramesFromVideo(frameCount) {
  try {
    await ensureMetadata(elements.sourceVideo);
    await ensureVideoCanRender(elements.sourceVideo);
  } catch {
    throw new Error("video-load-failed");
  }

  const duration = normalizeDuration(elements.sourceVideo.duration);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("invalid-duration");
  }

  state.sourceDuration = duration;
  renderMediaInfo();

  const timestamps = createTimestamps(duration, frameCount);
  const extracted = [];

  for (let index = 0; index < timestamps.length; index += 1) {
    const time = timestamps[index];
    setStatus(`正在抽帧 ${index + 1}/${timestamps.length}...`);
    const frame = await captureVideoFrameWithRetry(elements.sourceVideo, time, index);
    extracted.push(frame);
  }

  return extracted;
}

async function extractFramesFromGif(requestedCount) {
  if (typeof ImageDecoder !== "function") {
    throw new Error("gif-not-supported");
  }

  const data = await state.mediaFile.arrayBuffer();
  const decoder = new ImageDecoder({
    data: new Uint8Array(data),
    type: state.mediaFile.type || "image/gif",
  });

  await decoder.tracks.ready;
  const track = decoder.tracks.selectedTrack;
  const totalFrameCount = Math.max(1, track.frameCount || 1);
  const selectedIndices = createFrameIndices(totalFrameCount, Math.min(requestedCount, totalFrameCount));
  const extracted = [];
  let totalDurationUs = 0;

  for (let index = 0; index < selectedIndices.length; index += 1) {
    const frameIndex = selectedIndices[index];
    setStatus(`正在解析 GIF 帧 ${index + 1}/${selectedIndices.length}...`);
    const result = await decoder.decode({ frameIndex, completeFramesOnly: true });
    const frame = result.image;
    const width = frame.displayWidth || frame.codedWidth;
    const height = frame.displayHeight || frame.codedHeight;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame, 0, 0, width, height);

    if (!state.sourceWidth || !state.sourceHeight) {
      state.sourceWidth = width;
      state.sourceHeight = height;
      fitSamplingCanvas(width, height);
    }

    const durationUs = Math.max(0, frame.duration || 0);
    totalDurationUs += durationUs;
    extracted.push({
      index,
      time: totalDurationUs / 1000000,
      canvas,
    });

    frame.close();
  }

  state.sourceDuration = totalDurationUs / 1000000;
  renderMediaInfo();
  decoder.close();
  drawCurrentSourceToSamplingCanvas();
  return extracted;
}

function createTimestamps(duration, frameCount) {
  const safeStart = duration * 0.08;
  const safeEnd = Math.max(safeStart, duration * 0.92);
  const span = safeEnd - safeStart;
  const step = frameCount <= 1 ? 0 : span / (frameCount - 1);
  return Array.from({ length: frameCount }, (_, index) => safeStart + step * index);
}

function createFrameIndices(totalFrames, desiredCount) {
  if (desiredCount >= totalFrames) {
    return Array.from({ length: totalFrames }, (_, index) => index);
  }

  return Array.from({ length: desiredCount }, (_, index) =>
    Math.min(totalFrames - 1, Math.round((index / Math.max(desiredCount - 1, 1)) * (totalFrames - 1)))
  );
}

async function captureVideoFrameWithRetry(video, time, index) {
  let lastError = new Error("empty-frame");

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const jitter = attempt === 0 ? 0 : Math.min(0.03 * attempt, 0.09);
      const safeTime = Math.min(Math.max(time + jitter, 0), Math.max(video.duration - 0.001, 0));
      await seekVideo(video, safeTime);
      await waitForVideoPaint(video);
      await waitMs(40 + attempt * 40);
      drawVideoToSamplingCanvas();
      const frame = captureCanvasFrame(video, index, safeTime);
      if (hasVisiblePixels(frame.canvas)) {
        return frame;
      }
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

function captureCanvasFrame(video, index, time) {
  const canvas = document.createElement("canvas");
  canvas.width = state.sourceWidth;
  canvas.height = state.sourceHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return { index, time, canvas };
}

function pickColorFromCanvas(event, visibleCanvas, visibleCtx, sourceCanvas = null) {
  const rect = visibleCanvas.getBoundingClientRect();
  const scaleX = visibleCanvas.width / rect.width;
  const scaleY = visibleCanvas.height / rect.height;
  const x = Math.floor((event.clientX - rect.left) * scaleX);
  const y = Math.floor((event.clientY - rect.top) * scaleY);

  let sampleCtx = visibleCtx;
  let sampleX = x;
  let sampleY = y;

  if (sourceCanvas) {
    sampleCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    sampleX = Math.floor((x / visibleCanvas.width) * sourceCanvas.width);
    sampleY = Math.floor((y / visibleCanvas.height) * sourceCanvas.height);
  }

  const [r, g, b] = sampleCtx.getImageData(sampleX, sampleY, 1, 1).data;
  updatePickedColor({ r, g, b });
  rerenderProcessedViews();
  setStatus(`已选择背景色 rgb(${r}, ${g}, ${b})。请检查抠除后预览，确认没问题后直接生成精灵图。`);
}

function updatePickedColor(color) {
  state.pickedColor = color;
  if (!color) {
    elements.pickedColor.style.background = "";
    elements.pickedColorText.textContent = "未选择";
    return;
  }

  const css = `rgb(${color.r}, ${color.g}, ${color.b})`;
  elements.pickedColor.style.background = css;
  elements.pickedColorText.textContent = css;
}

function rerenderProcessedViews() {
  state.spriteDataUrl = "";
  state.latestExportPlan = null;
  elements.buildBtn.disabled = true;
  elements.downloadBtn.disabled = true;

  if (!state.frames.length || !state.pickedColor) {
    stopPreviewPlayback();
    resetProcessedPreview();
    resetInspectionPreview();
    return;
  }

  const options = getProcessingOptions();
  state.processedFrames = state.frames.map((frame) => processFrame(frame.canvas, options));

  state.previewFrameIndex = 0;
  drawAnimatedPreviews();
  restartPreviewPlayback();
  elements.buildBtn.disabled = false;
}

function getProcessingOptions() {
  return {
    tolerance: parseInt(elements.tolerance.value, 10),
    shrink: parseInt(elements.shrink.value, 10),
    trimFrames: elements.trimFrames.checked,
  };
}

function processFrame(sourceCanvas, options) {
  const workCanvas = document.createElement("canvas");
  workCanvas.width = sourceCanvas.width;
  workCanvas.height = sourceCanvas.height;
  const ctx = workCanvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imageData = ctx.getImageData(0, 0, workCanvas.width, workCanvas.height);
  const { data, width, height } = imageData;
  const { r, g, b } = state.pickedColor;
  const toleranceSq = options.tolerance * options.tolerance;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    const dr = data[i] - r;
    const dg = data[i + 1] - g;
    const db = data[i + 2] - b;
    const distanceSq = dr * dr + dg * dg + db * db;

    if (distanceSq <= toleranceSq) {
      data[i + 3] = 0;
      continue;
    }

    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  ctx.putImageData(imageData, 0, 0);

  if (!options.trimFrames || maxX < minX || maxY < minY) {
    return workCanvas;
  }

  const shrink = options.shrink;
  minX = Math.min(width - 1, Math.max(0, minX + shrink));
  minY = Math.min(height - 1, Math.max(0, minY + shrink));
  maxX = Math.max(0, Math.min(width - 1, maxX - shrink));
  maxY = Math.max(0, Math.min(height - 1, maxY - shrink));

  if (maxX < minX || maxY < minY) {
    return workCanvas;
  }

  const trimmedWidth = maxX - minX + 1;
  const trimmedHeight = maxY - minY + 1;
  const trimmedCanvas = document.createElement("canvas");
  trimmedCanvas.width = trimmedWidth;
  trimmedCanvas.height = trimmedHeight;
  const trimmedCtx = trimmedCanvas.getContext("2d");
  trimmedCtx.imageSmoothingEnabled = false;
  trimmedCtx.drawImage(
    workCanvas,
    minX,
    minY,
    trimmedWidth,
    trimmedHeight,
    0,
    0,
    trimmedWidth,
    trimmedHeight
  );
  return trimmedCanvas;
}

function drawPreviewCanvas(ctx, targetCanvas, sourceCanvas, background = null) {
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  } else {
    drawCheckerboard(ctx, targetCanvas.width, targetCanvas.height);
  }

  const scale = Math.min(targetCanvas.width / sourceCanvas.width, targetCanvas.height / sourceCanvas.height);
  const drawWidth = Math.max(1, Math.floor(sourceCanvas.width * scale));
  const drawHeight = Math.max(1, Math.floor(sourceCanvas.height * scale));
  const offsetX = Math.floor((targetCanvas.width - drawWidth) / 2);
  const offsetY = Math.floor((targetCanvas.height - drawHeight) / 2);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, offsetX, offsetY, drawWidth, drawHeight);
}

function drawAnimatedPreviews() {
  const frame = state.processedFrames[state.previewFrameIndex];
  if (!frame) {
    resetProcessedPreview();
    resetInspectionPreview();
    return;
  }

  drawPreviewCanvas(processedPreviewCtx, elements.processedPreviewCanvas, frame);
  drawPreviewCanvas(inspectionCtx, elements.inspectionCanvas, frame, state.inspectionBgColor);
  if (!elements.inspectionModal?.hidden && inspectionModalCtx) {
    drawPreviewCanvas(inspectionModalCtx, elements.inspectionModalCanvas, frame, state.inspectionBgColor);
  }
}

function restartPreviewPlayback() {
  stopPreviewPlayback();
  if (state.processedFrames.length <= 1) {
    drawAnimatedPreviews();
    return;
  }

  const fps = clampNumber(parseInt(elements.previewFps.value, 10), 1, 24);
  const delay = Math.max(40, Math.round(1000 / fps));
  previewIntervalId = window.setInterval(() => {
    state.previewFrameIndex = (state.previewFrameIndex + 1) % state.processedFrames.length;
    drawAnimatedPreviews();
  }, delay);
}

function stopPreviewPlayback() {
  if (previewIntervalId) {
    window.clearInterval(previewIntervalId);
    previewIntervalId = null;
  }
}

function selectInspectionBg(color) {
  state.inspectionBgColor = color;
  elements.paletteSwatches.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.bg === color);
  });
  drawAnimatedPreviews();
}

function openInspectionLightbox() {
  if (!state.processedFrames.length || !elements.inspectionModal) {
    return;
  }
  elements.inspectionModal.hidden = false;
  drawAnimatedPreviews();
}

function closeInspectionLightbox() {
  if (elements.inspectionModal) {
    elements.inspectionModal.hidden = true;
  }
}

function buildSpriteSheet(silent) {
  if (!state.processedFrames.length) {
    if (!silent) {
      setStatus("请先完成取色并检查抠除后预览，再进行拼接。");
    }
    return;
  }

  const visibleFrames = state.processedFrames.filter((canvas) => hasVisiblePixels(canvas));
  if (!visibleFrames.length) {
    resetOutput();
    if (!silent) {
      setStatus("生成失败：所有帧都变成透明了。请重新取色或把容差调小。");
    }
    return;
  }

  const exportPlan = createExportPlan(state.processedFrames);
  state.latestExportPlan = exportPlan;

  elements.spriteCanvas.width = exportPlan.sheetWidth;
  elements.spriteCanvas.height = exportPlan.sheetHeight;
  spriteCtx.clearRect(0, 0, exportPlan.sheetWidth, exportPlan.sheetHeight);
  spriteCtx.imageSmoothingEnabled = false;

  exportPlan.frames.forEach((frame, index) => {
    const col = index % exportPlan.columns;
    const row = Math.floor(index / exportPlan.columns);
    const cellX = col * exportPlan.cellWidth;
    const cellY = row * exportPlan.cellHeight;
    const offsetX = Math.floor(cellX + (exportPlan.cellWidth - frame.drawWidth) / 2);
    const offsetY = elements.alignBottom.checked
      ? cellY + exportPlan.cellHeight - frame.drawHeight
      : Math.floor(cellY + (exportPlan.cellHeight - frame.drawHeight) / 2);

    if (elements.mirrorFrames.checked) {
      spriteCtx.save();
      spriteCtx.translate(offsetX + frame.drawWidth, 0);
      spriteCtx.scale(-1, 1);
      spriteCtx.drawImage(frame.canvas, 0, offsetY, frame.drawWidth, frame.drawHeight);
      spriteCtx.restore();
      return;
    }

    spriteCtx.drawImage(frame.canvas, offsetX, offsetY, frame.drawWidth, frame.drawHeight);
  });

  state.spriteDataUrl = elements.spriteCanvas.toDataURL("image/png");
  elements.downloadBtn.disabled = false;
  elements.sheetInfo.textContent = buildSheetInfoText(exportPlan);

  if (!silent) {
    setStatus("精灵图已生成。确认预览无误后可下载精灵图 PNG。");
  }
}

function createExportPlan(processedFrames) {
  const targetLongEdge = parsePositiveInteger(elements.outputLongEdge.value);
  const useLongEdge = targetLongEdge > 0;

  const frames = processedFrames.map((canvas) => {
    if (useLongEdge) {
      const longerSide = Math.max(canvas.width, canvas.height);
      const scale = targetLongEdge / longerSide;
      return {
        canvas,
        drawWidth: Math.max(1, Math.round(canvas.width * scale)),
        drawHeight: Math.max(1, Math.round(canvas.height * scale)),
      };
    }

    return {
      canvas,
      drawWidth: canvas.width,
      drawHeight: canvas.height,
    };
  });

  const cellWidth = Math.max(...frames.map((frame) => frame.drawWidth));
  const cellHeight = Math.max(...frames.map((frame) => frame.drawHeight));
  const columns = resolveAutoColumns(frames.length);
  const rows = Math.max(1, Math.ceil(frames.length / columns));

  return {
    frames,
    columns,
    rows,
    cellWidth,
    cellHeight,
    sheetWidth: columns * cellWidth,
    sheetHeight: rows * cellHeight,
    targetMode: useLongEdge ? "long-edge" : "default",
  };
}

function buildSheetInfoText(exportPlan) {
  const mirrorText = elements.mirrorFrames.checked ? "，已镜像翻转" : "";
  const targetText = exportPlan.targetMode === "long-edge"
    ? `，单帧长边 ${parsePositiveInteger(elements.outputLongEdge.value)}，单帧槽位 ${exportPlan.cellWidth} x ${exportPlan.cellHeight}`
    : `，按源格式尺寸输出，单帧槽位 ${exportPlan.cellWidth} x ${exportPlan.cellHeight}`;

  return `输出尺寸：${exportPlan.sheetWidth} x ${exportPlan.sheetHeight}，${exportPlan.columns} 列 ${exportPlan.rows} 行，共 ${exportPlan.frames.length} 帧${targetText}${mirrorText}。`;
}

function resolveAutoColumns(frameCount) {
  if (frameCount <= 0) {
    return 1;
  }

  const maxColumns = Math.min(MAX_SHEET_COLUMNS, frameCount);
  const minColumns = Math.min(MIN_AUTO_COLUMNS, maxColumns);

  for (let columns = minColumns; columns <= maxColumns; columns += 1) {
    if (frameCount % columns === 0) {
      return columns;
    }
  }

  let bestColumns = maxColumns;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let columns = minColumns; columns <= maxColumns; columns += 1) {
    const rows = Math.ceil(frameCount / columns);
    const score = Math.abs(columns - rows);
    if (score < bestScore) {
      bestScore = score;
      bestColumns = columns;
    }
  }

  return bestColumns;
}

function downloadSpriteSheet() {
  if (!state.spriteDataUrl) {
    setStatus("请先生成精灵图。");
    return;
  }

  const plan = state.latestExportPlan || createExportPlan(state.processedFrames);
  const link = document.createElement("a");
  link.href = state.spriteDataUrl;
  link.download = `sprite-sheet-${state.processedFrames.length}f-${plan.columns}x${plan.rows}.png`;
  link.click();
}

function resetProcessedPreview() {
  const { width, height } = elements.processedPreviewCanvas;
  processedPreviewCtx.clearRect(0, 0, width, height);
  drawCheckerboard(processedPreviewCtx, width, height);
}

function resetInspectionPreview() {
  const { width, height } = elements.inspectionCanvas;
  inspectionCtx.clearRect(0, 0, width, height);
  inspectionCtx.fillStyle = state.inspectionBgColor;
  inspectionCtx.fillRect(0, 0, width, height);
}

function resetOutput() {
  elements.spriteCanvas.width = DEFAULT_OUTPUT_SIZE;
  elements.spriteCanvas.height = DEFAULT_OUTPUT_SIZE;
  spriteCtx.clearRect(0, 0, DEFAULT_OUTPUT_SIZE, DEFAULT_OUTPUT_SIZE);
  drawEmptySpritePlaceholder();
  elements.sheetInfo.textContent = "生成后会显示尺寸、列数和行数信息。";
  state.spriteDataUrl = "";
  state.latestExportPlan = null;
  elements.downloadBtn.disabled = true;
}

function drawEmptySpritePlaceholder() {
  drawCheckerboard(spriteCtx, DEFAULT_OUTPUT_SIZE, DEFAULT_OUTPUT_SIZE);
  spriteCtx.save();
  spriteCtx.fillStyle = "rgba(107, 93, 76, 0.7)";
  spriteCtx.font = "18px Segoe UI";
  spriteCtx.textAlign = "center";
  spriteCtx.fillText("等待生成精灵图", DEFAULT_OUTPUT_SIZE / 2, DEFAULT_OUTPUT_SIZE / 2);
  spriteCtx.restore();
}

function drawCheckerboard(ctx, width, height) {
  const size = 12;
  ctx.fillStyle = "#f2f2f2";
  ctx.fillRect(0, 0, width, height);
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      ctx.fillStyle = ((x + y) / size) % 2 === 0 ? "#d9d9d9" : "#ffffff";
      ctx.fillRect(x, y, size, size);
    }
  }
}

function updateOutputTip(baseName = "角色名_动作名") {
  const safeName = sanitizeBaseName(baseName);
  elements.folderTipText.textContent = `当前项目建议命名：${safeName}。检查抠图效果后可直接生成精灵图；帧数超过 6 时会自动换行排列。`;
}

function refreshSpriteSheetIfReady() {
  if (!state.processedFrames.length || !state.spriteDataUrl) {
    return;
  }
  buildSpriteSheet(true);
}

function sanitizeBaseName(value) {
  return value.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_") || "角色名_动作名";
}

function ensureMetadata(video) {
  if (video.readyState >= 1) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    video.addEventListener("loadedmetadata", () => resolve(), { once: true });
  });
}

function ensureVideoCanRender(video) {
  if (video.readyState >= 2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("video-load-failed"));
    }, SEEK_TIMEOUT_MS);

    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("video-load-failed"));
    };
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("loadeddata", onLoaded, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.load();
  });
}

function seekVideo(video, time) {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("seek-timeout"));
    }, SEEK_TIMEOUT_MS);

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("seek-failed"));
    };
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };

    video.pause();
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = Math.min(Math.max(time, 0), Math.max(video.duration - 0.001, 0));
  });
}

async function waitForVideoPaint(video) {
  if (typeof video.requestVideoFrameCallback === "function") {
    await new Promise((resolve) => {
      let done = false;
      const timeoutId = window.setTimeout(() => {
        if (done) {
          return;
        }
        done = true;
        resolve();
      }, 180);

      video.requestVideoFrameCallback(() => {
        if (done) {
          return;
        }
        done = true;
        window.clearTimeout(timeoutId);
        resolve();
      });
    });
  } else {
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function hasVisiblePixels(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) {
      return true;
    }
  }
  return false;
}

function parsePositiveInteger(value) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function clampNumber(value, min, max) {
  if (Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function normalizeDuration(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function formatSeconds(value) {
  return `${Number.isFinite(value) ? value.toFixed(2) : "0.00"}s`;
}

function waitMs(duration) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, duration);
  });
}

function getExtractErrorMessage(error) {
  if (!error || !error.message) {
    return "抽帧失败。请换一个浏览器或媒体文件再试。";
  }

  if (error.message === "gif-not-supported") {
    return "当前浏览器不支持 GIF 多帧解析。建议使用最新版 Chrome 或 Edge。";
  }

  if (error.message === "invalid-duration") {
    return "无法读取媒体时长，请更换文件后重试。";
  }

  if (error.message === "seek-timeout" || error.message === "seek-failed") {
    return "抽帧失败：视频跳帧响应超时。建议转码为 H.264 MP4 或缩短视频长度后重试。";
  }

  if (error.message === "video-load-failed") {
    return "媒体未成功载入到浏览器解码层，请换一个浏览器或媒体文件再试。";
  }

  return "抽帧失败。浏览器没有取到有效画面，建议用 Chrome 或 Edge 打开工具。";
}
