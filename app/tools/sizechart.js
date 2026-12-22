const $ = (s) => document.querySelector(s);

const TEMPLATES = {
  tops: {
    zh: { cols: "尺码, 衣长, 胸围, 肩宽, 袖长", rows: "S, 65, 96, 40, 20\nM, 67, 100, 41.5, 20.5\nL, 69, 104, 43, 21\nXL, 71, 108, 44.5, 21.5" },
    en: { cols: "Size, Length, Bust, Shoulder, Sleeve", rows: "S, 65, 96, 40, 20\nM, 67, 100, 41.5, 20.5\nL, 69, 104, 43, 21\nXL, 71, 108, 44.5, 21.5" },
  },
  pants: {
    zh: { cols: "尺码, 裤长, 腰围, 臀围, 大腿围", rows: "S, 98, 64, 96, 56\nM, 100, 68, 100, 58\nL, 102, 72, 104, 60\nXL, 104, 76, 108, 62" },
    en: { cols: "Size, Length, Waist, Hip, Thigh", rows: "S, 98, 64, 96, 56\nM, 100, 68, 100, 58\nL, 102, 72, 104, 60\nXL, 104, 76, 108, 62" },
  },
  shoes: {
    zh: { cols: "EU 尺码, 脚长, 内长, US, UK", rows: "36, 23.0, 23.5, 6, 3.5\n37, 23.5, 24.0, 6.5, 4\n38, 24.0, 24.5, 7.5, 5\n39, 24.5, 25.0, 8, 5.5" },
    en: { cols: "EU Size, Foot Length, Insole, US, UK", rows: "36, 23.0, 23.5, 6, 3.5\n37, 23.5, 24.0, 6.5, 4\n38, 24.0, 24.5, 7.5, 5\n39, 24.5, 25.0, 8, 5.5" },
  },
  home: {
    zh: { cols: "规格, 长, 宽, 高, 重量(kg)", rows: "S, 18, 12, 8, 0.35\nM, 22, 15, 10, 0.55\nL, 26, 18, 12, 0.8" },
    en: { cols: "Size, Length, Width, Height, Weight (kg)", rows: "S, 18, 12, 8, 0.35\nM, 22, 15, 10, 0.55\nL, 26, 18, 12, 0.8" },
  },
};

const productName = $("#productName");
const templateSel = $("#template");
const languageSel = $("#language");
const unitSel = $("#unit");
const columnsInput = $("#columns");
const rowsInput = $("#rows");
const noteInput = $("#note");
const generateBtn = $("#generateBtn");
const downloadBtn = $("#downloadBtn");
const copyBtn = $("#copyBtn");
const statusEl = $("#status");
const previewPill = $("#previewPill");
const previewSummary = $("#previewSummary");
const previewWrap = $("#previewWrap");
const canvas = $("#chartCanvas");

let parsed = null;

function track(name, meta = {}) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ name, meta, path: location.pathname }),
  }).catch(() => {});
}

function applyTemplate() {
  const lang = languageSel.value === "en" ? "en" : "zh";
  const tpl = TEMPLATES[templateSel.value]?.[lang] || TEMPLATES.tops[lang];
  columnsInput.value = tpl.cols;
  rowsInput.value = tpl.rows;
  noteInput.value = lang === "en"
    ? "Manual measurement may vary by 1–2 cm; please refer to the physical item."
    : "手工测量可能存在 1–2cm 误差，请以收到的实物为准。";
  invalidate();
}

function invalidate() {
  parsed = null;
  downloadBtn.disabled = true;
  copyBtn.disabled = true;
  previewWrap.hidden = true;
  previewPill.className = "pill pill-neutral";
  previewPill.textContent = "等待生成";
  statusEl.textContent = "";
}

function parseInputs() {
  const cols = columnsInput.value.split(/[,，\t]/).map((s) => s.trim()).filter(Boolean);
  if (cols.length < 2 || cols.length > 8) {
    throw new Error("列标题需要 2–8 列，用逗号分隔。");
  }
  const rows = rowsInput.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(/[,，\t]/).map((s) => s.trim()));
  if (!rows.length) throw new Error("请至少填写一行尺码数据。");
  if (rows.length > 20) throw new Error("最多支持 20 行尺码数据。");
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length > cols.length) {
      throw new Error(`第 ${i + 1} 行有 ${rows[i].length} 个值，超过列数 ${cols.length}。`);
    }
    while (rows[i].length < cols.length) rows[i].push("");
  }
  return {
    title: productName.value.trim().slice(0, 80) || "商品尺码表",
    cols,
    rows,
    note: noteInput.value.trim().slice(0, 160),
    unit: unitSel.value,
    language: languageSel.value,
    template: templateSel.value,
  };
}

function fitText(ctx, text, maxWidth, startSize, weight = "500", family = '"Microsoft YaHei", "PingFang SC", Arial, sans-serif') {
  let size = startSize;
  while (size > 12) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(String(text || "")).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

function drawChart(data) {
  const W = 1400;
  const padX = 56;
  const top = 48;
  const titleSize = 42;
  const subtitleSize = 22;
  const headerRowH = 82;
  const rowH = 76;
  const footerH = data.note ? 64 : 28;
  const tableTop = top + titleSize + 26 + subtitleSize + 28;
  const H = tableTop + headerRowH + data.rows.length * rowH + footerH + 26;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = "#101c3d";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `800 ${titleSize}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`;
  const title = data.language === "en" ? `${data.title} · Size Chart` : `${data.title} · 尺码表`;
  ctx.fillText(title, padX, top + titleSize / 2);

  // Subtitle
  ctx.fillStyle = "#52607d";
  ctx.font = `500 ${subtitleSize}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`;
  const unitText = data.unit
    ? data.language === "en" ? `Unit: ${data.unit}` : `单位：${data.unit}`
    : data.language === "en" ? "No unit specified" : "未标注单位";
  ctx.fillText(unitText, padX, top + titleSize + 26 + subtitleSize / 2);

  // Table
  const tableW = W - padX * 2;
  const colW = tableW / data.cols.length;
  const radius = 18;

  // rounded outer clip for table background
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, tableTop, tableW, headerRowH + data.rows.length * rowH, radius);
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(padX, tableTop, tableW, headerRowH + data.rows.length * rowH);

  // Header
  ctx.fillStyle = "#2446e8";
  ctx.fillRect(padX, tableTop, tableW, headerRowH);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  for (let c = 0; c < data.cols.length; c++) {
    const x = padX + colW * c;
    const cx = x + colW / 2;
    const text = data.cols[c];
    const size = fitText(ctx, text, colW - 24, 27, "800");
    ctx.font = `800 ${size}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`;
    ctx.fillText(text, cx, tableTop + headerRowH / 2);
    if (c > 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, tableTop + 18);
      ctx.lineTo(x, tableTop + headerRowH - 18);
      ctx.stroke();
    }
  }

  // Rows
  for (let r = 0; r < data.rows.length; r++) {
    const y = tableTop + headerRowH + r * rowH;
    ctx.fillStyle = r % 2 === 0 ? "#f5f7fc" : "#ffffff";
    ctx.fillRect(padX, y, tableW, rowH);
    ctx.strokeStyle = "#dfe5f1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + tableW, y);
    ctx.stroke();
    for (let c = 0; c < data.cols.length; c++) {
      const x = padX + colW * c;
      if (c > 0) {
        ctx.beginPath();
        ctx.moveTo(x, y + 14);
        ctx.lineTo(x, y + rowH - 14);
        ctx.stroke();
      }
      ctx.fillStyle = c === 0 ? "#101c3d" : "#31415f";
      const text = data.rows[r][c] || "-";
      const size = fitText(ctx, text, colW - 22, 28, c === 0 ? "800" : "600");
      ctx.font = `${c === 0 ? "800" : "600"} ${size}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(text, x + colW / 2, y + rowH / 2);
    }
  }
  ctx.restore();

  // Outer border
  ctx.strokeStyle = "#dfe5f1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(padX, tableTop, tableW, headerRowH + data.rows.length * rowH, radius);
  ctx.stroke();

  // Footer note
  if (data.note) {
    ctx.fillStyle = "#71809b";
    ctx.textAlign = "left";
    const size = fitText(ctx, data.note, tableW, 22, "500");
    ctx.font = `500 ${size}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`;
    ctx.fillText(data.note, padX, tableTop + headerRowH + data.rows.length * rowH + 38);
  }
  return { width: W, height: H };
}

generateBtn.addEventListener("click", () => {
  try {
    parsed = parseInputs();
    const size = drawChart(parsed);
    previewWrap.hidden = false;
    downloadBtn.disabled = false;
    copyBtn.disabled = false;
    previewPill.className = "pill pill-success";
    previewPill.textContent = "已生成";
    previewSummary.textContent = `${parsed.title} · ${parsed.cols.length} 列 × ${parsed.rows.length} 行 · 导出 ${size.width}×${size.height} PNG`;
    statusEl.textContent = "请核对尺码数字和单位后再下载。";
    track("tool_sizechart_generate", {
      template: parsed.template,
      language: parsed.language,
      cols: parsed.cols.length,
      rows: parsed.rows.length,
    });
  } catch (e) {
    parsed = null;
    downloadBtn.disabled = true;
    copyBtn.disabled = true;
    previewWrap.hidden = true;
    previewPill.className = "pill pill-danger";
    previewPill.textContent = "需要修改";
    statusEl.textContent = e.message;
    previewSummary.textContent = e.message;
  }
});

downloadBtn.addEventListener("click", () => {
  if (!parsed) return;
  const a = document.createElement("a");
  a.download = `size-chart-${templateSel.value}-${languageSel.value}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
  track("tool_sizechart_download", { template: templateSel.value, language: languageSel.value });
});

copyBtn.addEventListener("click", async () => {
  if (!parsed) return;
  const text = [parsed.cols.join("\t"), ...parsed.rows.map((r) => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    statusEl.textContent = "已复制表格文本，可直接粘贴到表格或详情页。";
  } catch {
    statusEl.textContent = "浏览器未允许剪贴板写入，请直接下载 PNG。";
  }
});

templateSel.addEventListener("change", applyTemplate);
languageSel.addEventListener("change", applyTemplate);
for (const input of [productName, unitSel, columnsInput, rowsInput, noteInput]) {
  input.addEventListener("input", invalidate);
}
unitSel.addEventListener("change", invalidate);

// Initial sample values (templates fill the columns/rows).
applyTemplate();
track("tool_sizechart_view");
