const $ = (s) => document.querySelector(s);
const fileInput = $("#videoFile");
const drop = $("#videoDrop");
const previewVideo = $("#previewVideo");
const phonePreview = $("#phonePreview");
const safeOverlay = $("#safeOverlay");
const platformSel = $("#platform");
const ratioSel = $("#ratio");
const fitSel = $("#fit");
const targetInput = $("#targetMB");
const exportBtn = $("#exportBtn");
const resetBtn = $("#resetBtn");
const statusEl = $("#status");
const progressFill = $("#progressFill");
const outputEl = $("#videoOutput");
const metaPill = $("#metaPill");
const metaResolution = $("#metaResolution");
const metaDuration = $("#metaDuration");
const metaSize = $("#metaSize");
const metaRatio = $("#metaRatio");
const safeHint = $("#safeHint");

const RATIOS = {
  "9:16": { w: 720, h: 1280, cls: "" },
  "1:1": { w: 1080, h: 1080, cls: "ratio-1-1" },
  "16:9": { w: 1280, h: 720, cls: "ratio-16-9" },
};
const PLATFORM_TARGETS = { tiktok: "5", shopee: "30", general: "10" };

let file = null;
let sourceUrl = "";
let outputUrl = "";
let duration = 0;
let busy = false;
let audioCtx = null;

function fmtSize(bytes) {
  if (!bytes) return "-";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function fmtDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return "-";
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1);
  return m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`;
}

function track(name, meta = {}) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ name, meta, path: location.pathname }),
  }).catch(() => {});
}

function revokeOutput() {
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = "";
  outputEl.replaceChildren();
  outputEl.hidden = true;
}

function resetState() {
  if (busy) return;
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = "";
  file = null;
  duration = 0;
  previewVideo.removeAttribute("src");
  previewVideo.load();
  previewVideo.hidden = true;
  safeOverlay.hidden = true;
  fileInput.value = "";
  exportBtn.disabled = true;
  statusEl.textContent = "";
  progressFill.style.width = "0";
  metaPill.className = "pill pill-neutral";
  metaPill.textContent = "等待视频";
  metaResolution.textContent = "-";
  metaDuration.textContent = "-";
  metaSize.textContent = "-";
  revokeOutput();
}

function syncRatioUI() {
  const info = RATIOS[ratioSel.value] || RATIOS["9:16"];
  phonePreview.classList.remove("ratio-1-1", "ratio-16-9");
  if (info.cls) phonePreview.classList.add(info.cls);
  metaRatio.textContent = ratioSel.value;
  const showSafe = ratioSel.value === "9:16" && Boolean(file);
  safeOverlay.hidden = !showSafe;
  safeHint.textContent =
    ratioSel.value === "9:16"
      ? "虚线内为建议保留安全区：底部约 25% 可能被标题/购物车遮挡，顶部约 10% 可能被导航遮挡；右侧保留少量边距。"
      : "当前不是 9:16 竖屏；切换到 9:16 可查看短视频安全区。具体遮挡范围以平台实际页面为准。";
}

async function acceptFile(nextFile) {
  if (!nextFile) return;
  if (busy) return;
  if (!nextFile.type.startsWith("video/")) {
    statusEl.textContent = "请选择视频文件。";
    return;
  }
  if (nextFile.size > 500 * 1024 * 1024) {
    statusEl.textContent = "视频超过 500MB，请先剪辑成短商品视频再处理。";
    return;
  }
  if (!window.MediaRecorder || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
    statusEl.textContent = "当前浏览器不支持本地视频重编码，请使用最新版 Chrome / Edge。";
    return;
  }
  revokeOutput();
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  file = nextFile;
  duration = 0;
  sourceUrl = URL.createObjectURL(nextFile);
  previewVideo.src = sourceUrl;
  previewVideo.muted = true;
  previewVideo.hidden = false;
  await new Promise((resolve, reject) => {
    const onMeta = () => {
      previewVideo.removeEventListener("loadedmetadata", onMeta);
      previewVideo.removeEventListener("error", onError);
      resolve();
    };
    const onError = () => {
      previewVideo.removeEventListener("loadedmetadata", onMeta);
      previewVideo.removeEventListener("error", onError);
      reject(new Error("浏览器无法读取该视频格式"));
    };
    previewVideo.addEventListener("loadedmetadata", onMeta);
    previewVideo.addEventListener("error", onError);
    previewVideo.load();
  }).catch((e) => {
    statusEl.textContent = e.message;
    resetState();
    throw e;
  });
  duration = previewVideo.duration;
  metaResolution.textContent = `${previewVideo.videoWidth}×${previewVideo.videoHeight}`;
  metaDuration.textContent = fmtDuration(duration);
  metaSize.textContent = fmtSize(nextFile.size);
  metaPill.className = "pill pill-success";
  metaPill.textContent = "已载入";
  statusEl.textContent = "视频已载入，可以开始压缩导出。";
  exportBtn.disabled = false;
  syncRatioUI();
  track("tool_video_select", {
    width: previewVideo.videoWidth,
    height: previewVideo.videoHeight,
    duration: Math.round(duration),
    mb: Math.round((nextFile.size / 1024 / 1024) * 10) / 10,
  });
}

function pickMime() {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function drawFrame(ctx, canvas, ratio) {
  const info = RATIOS[ratio] || RATIOS["9:16"];
  const vw = previewVideo.videoWidth || 1;
  const vh = previewVideo.videoHeight || 1;
  const fillWhite = fitSel.value === "pad";
  ctx.fillStyle = fillWhite ? "#ffffff" : "#0c1224";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = (fitSel.value === "pad" ? Math.min : Math.max)(
    canvas.width / vw,
    canvas.height / vh,
  );
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(previewVideo, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  return info;
}

async function seekToStart() {
  if (previewVideo.currentTime === 0) return;
  await new Promise((resolve) => {
    previewVideo.addEventListener("seeked", resolve, { once: true });
    previewVideo.currentTime = 0;
  });
}

async function exportVideo() {
  if (busy || !file || !duration) return;
  busy = true;
  exportBtn.disabled = true;
  resetBtn.disabled = true;
  revokeOutput();
  statusEl.textContent = "正在准备视频编码…";
  progressFill.style.width = "0";
  const ratio = ratioSel.value;
  const info = RATIOS[ratio] || RATIOS["9:16"];
  const targetMB = Math.max(1, Math.min(100, Number(targetInput.value) || 5));
  const targetBytes = targetMB * 1024 * 1024;
  const bitrate = Math.max(
    180000,
    Math.min(12000000, Math.floor((targetBytes * 8 * 0.9) / Math.max(1, duration) - 64000)),
  );
  const mime = pickMime();
  const canvas = document.createElement("canvas");
  canvas.width = info.w;
  canvas.height = info.h;
  const ctx = canvas.getContext("2d", { alpha: false });
  const stream = canvas.captureStream(30);
  let videoStream = null;
  try {
    videoStream = previewVideo.captureStream?.();
    for (const track of videoStream?.getAudioTracks?.() || []) stream.addTrack(track);
  } catch {
    // Audio capture is best-effort; exported video can still be silent.
  }
  let recorder;
  try {
    recorder = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 64000,
    });
  } catch (e) {
    statusEl.textContent = "当前浏览器无法创建视频编码器：" + (e.message || "不支持的格式");
    busy = false;
    exportBtn.disabled = false;
    resetBtn.disabled = false;
    return;
  }
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  let raf = 0;
  let cancelled = false;
  const stopDrawing = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const drawLoop = () => {
    if (cancelled) return;
    drawFrame(ctx, canvas, ratio);
    const progress = Math.min(100, (previewVideo.currentTime / Math.max(0.1, duration)) * 100);
    progressFill.style.width = progress.toFixed(1) + "%";
    raf = requestAnimationFrame(drawLoop);
  };
  try {
    await seekToStart();
    previewVideo.muted = false;
    previewVideo.loop = false;
    previewVideo.controls = false;
    previewVideo.currentTime = 0;
    statusEl.textContent = "正在实时录制压缩视频，请保持页面在前台…";
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start(1000);
    drawLoop();
    await previewVideo.play();
    await new Promise((resolve) => previewVideo.addEventListener("ended", resolve, { once: true }));
    cancelled = true;
    stopDrawing();
    drawFrame(ctx, canvas, ratio);
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    videoStream?.getTracks?.().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: mime || "video/webm" });
    const ext = (mime || "").includes("mp4") ? "mp4" : "webm";
    outputUrl = URL.createObjectURL(blob);
    outputEl.replaceChildren();
    const summary = document.createElement("div");
    summary.textContent = `导出完成：${fmtSize(blob.size)} · ${info.w}×${info.h} · ${ratio} · ${ext.toUpperCase()}`;
    const over = blob.size > targetBytes;
    const verdict = document.createElement("div");
    verdict.textContent = over
      ? `比目标 ${targetMB} MB 大约多 ${fmtSize(blob.size - targetBytes)}，可把目标体积调小或改短片段后重新导出。`
      : `体积在目标 ${targetMB} MB 以内，请再用目标平台后台上传页确认编码和时长限制。`;
    const link = document.createElement("a");
    link.className = "btn btn-primary";
    link.href = outputUrl;
    link.download = `yozee-safe-${ratio.replace(":", "x")}.${ext}`;
    link.textContent = "下载压缩视频";
    outputEl.append(summary, verdict, link);
    outputEl.hidden = false;
    statusEl.textContent = "导出完成。";
    progressFill.style.width = "100%";
    metaPill.className = over ? "pill pill-warn" : "pill pill-success";
    metaPill.textContent = over ? "已导出 · 超过目标" : "已导出 · 达标";
    track("tool_video_export_done", {
      platform: platformSel.value,
      ratio,
      target_mb: targetMB,
      output_mb: Math.round((blob.size / 1024 / 1024) * 100) / 100,
      over,
      ext,
    });
  } catch (e) {
    cancelled = true;
    stopDrawing();
    try {
      if (recorder.state !== "inactive") recorder.stop();
    } catch {}
    stream.getTracks().forEach((t) => t.stop());
    videoStream?.getTracks?.().forEach((t) => t.stop());
    statusEl.textContent = "导出失败：" + (e.message || "视频无法播放或编码器不可用，请换一个短视频重试。");
  } finally {
    previewVideo.controls = true;
    previewVideo.muted = true;
    previewVideo.currentTime = 0;
    busy = false;
    exportBtn.disabled = !file;
    resetBtn.disabled = false;
  }
}

fileInput.addEventListener("change", () => {
  const next = fileInput.files?.[0];
  if (next) acceptFile(next).catch(() => {});
});

drop.addEventListener("dragover", (e) => {
  e.preventDefault();
  drop.classList.add("drag");
});
drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("drag");
  const next = e.dataTransfer?.files?.[0];
  if (next) acceptFile(next).catch(() => {});
});

platformSel.addEventListener("change", () => {
  targetInput.value = PLATFORM_TARGETS[platformSel.value] || "10";
});
ratioSel.addEventListener("change", syncRatioUI);
fitSel.addEventListener("change", () => {
  if (previewVideo.hidden) return;
  previewVideo.style.objectFit = fitSel.value === "pad" ? "contain" : "cover";
});
exportBtn.addEventListener("click", exportVideo);
resetBtn.addEventListener("click", resetState);

syncRatioUI();
track("tool_video_view");
