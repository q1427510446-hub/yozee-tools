import { preflight, profiles } from "/checks.js";

const $ = (s) => document.querySelector(s);
const fileInput = $("#imageFile");
const dropZone = $("#dropZone");
const previewRow = $("#previewRow");
const previewImg = $("#previewImg");
const fileNameEl = $("#fileName");
const fileMetaEl = $("#fileMeta");
const platformSel = $("#platform");
const templateSel = $("#template");
const ratioSel = $("#ratio");
const copyInput = $("#copy");
const runBtn = $("#runCheck");
const resetBtn = $("#resetCheck");
const formStatus = $("#formStatus");
const resultPill = $("#resultPill");
const resultSummary = $("#resultSummary");
const resultBody = $("#resultBody");
const ctaStudio = $("#ctaStudio");

let selectedFile = null;
let previewUrl = "";
let dimensions = null;

function track(name, meta = {}) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ name, meta, path: location.pathname }),
  }).catch(() => {});
}

for (const platform of Object.keys(profiles)) {
  platformSel.append(new Option(platform, platform));
}
platformSel.value = "Shopee";
const PLATFORM_ALIASES = {
  shopee: "Shopee",
  lazada: "Lazada",
  "tiktok-shop": "TikTok Shop",
  tiktok: "TikTok Shop",
  amazon: "Amazon",
  ozon: "Ozon",
};
const toolPathParts = location.pathname.split("/").filter(Boolean);
if (toolPathParts[0] === "tools" && toolPathParts[1] === "preflight" && toolPathParts[2]) {
  const preset = PLATFORM_ALIASES[toolPathParts[2]];
  if (preset && profiles[preset]) platformSel.value = preset;
}

function setPreview(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  previewImg.src = previewUrl;
  previewRow.hidden = false;
  fileNameEl.textContent = file.name;
  fileMetaEl.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
}

async function imageSize(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      const size = { width: bmp.width, height: bmp.height };
      bmp.close?.();
      return size;
    } catch {
      // Fall back to an HTMLImageElement below.
    }
  }
  return await new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取图片尺寸"));
    };
    img.src = url;
  });
}

async function acceptFile(file) {
  if (!file) return;
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    formStatus.textContent = "请选择 JPG、PNG 或 WebP 图片。";
    resultPill.className = "pill pill-danger";
    resultPill.textContent = "格式不支持";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    formStatus.textContent = "图片超过 20 MB，请压缩后再试。";
    resultPill.className = "pill pill-danger";
    resultPill.textContent = "文件过大";
    return;
  }
  selectedFile = file;
  dimensions = null;
  setPreview(file);
  try {
    dimensions = await imageSize(file);
    fileMetaEl.textContent = `${dimensions.width} × ${dimensions.height} px · ${(file.size / 1024 / 1024).toFixed(2)} MB`;
    formStatus.textContent = "";
  } catch {
    selectedFile = null;
    previewRow.hidden = true;
    formStatus.textContent = "图片无法解析，请换一张清晰的 JPG 或 PNG。";
  }
}

fileInput.addEventListener("change", () => {
  acceptFile(fileInput.files?.[0]);
});

for (const ev of ["dragenter", "dragover"]) {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.add("drag");
  });
}
for (const ev of ["dragleave", "drop"]) {
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag");
  });
}
dropZone.addEventListener("drop", (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) acceptFile(file);
});

function listBlock(title, items, cls) {
  if (!items.length) return null;
  const wrap = document.createElement("div");
  const h = document.createElement("h3");
  h.textContent = `${title}（${items.length}）`;
  h.className = "muted";
  const ul = document.createElement("ul");
  ul.className = `issue-list ${cls}`;
  for (const text of items) {
    const li = document.createElement("li");
    li.textContent = text;
    ul.append(li);
  }
  wrap.append(h, ul);
  return wrap;
}

function ratioValue(ratio) {
  const [a, b] = ratio.split(":").map(Number);
  return a / b;
}

runBtn.addEventListener("click", async () => {
  if (!selectedFile) {
    formStatus.textContent = "请先选择一张商品图。";
    fileInput.focus();
    return;
  }
  if (!dimensions) {
    try {
      dimensions = await imageSize(selectedFile);
    } catch {
      formStatus.textContent = "图片尺寸读取失败，请换一张图片。";
      return;
    }
  }
  const platform = platformSel.value;
  const template = templateSel.value;
  const ratio = ratioSel.value;
  const copy = copyInput.value.trim();
  const result = preflight(
    platform,
    template,
    ratio,
    copy,
    dimensions.width,
    dimensions.height,
    selectedFile.size,
  );
  const errors = [...result.errors];
  const tips = [...result.tips];

  if (selectedFile.size > 5 * 1024 * 1024) {
    tips.push("文件超过 5 MB，部分后台上传或加载会较慢，建议先压缩。");
  }
  const actualRatio = dimensions.width / dimensions.height;
  const targetRatio = ratioValue(ratio);
  if (Math.abs(actualRatio - targetRatio) / targetRatio > 0.08) {
    tips.push(`原图宽高比与所选比例 ${ratio} 不一致，生成或裁切时可能需要补边或裁切。`);
  }
  tips.push(`当前平台建议图片短边不低于 ${profiles[platform]?.edge || 0} px。`);

  resultBody.replaceChildren();
  const summary = document.createElement("p");
  summary.className = "muted";
  summary.textContent = `${platform} · ${template === "white" ? "白底/商品主图" : "场景/细节/卖点图"} · ${ratio} · 原图 ${dimensions.width} × ${dimensions.height} px`;
  resultBody.append(summary);
  if (errors.length) {
    const block = listBlock("建议先修改", errors, "errors");
    if (block) resultBody.append(block);
  }
  const tipBlock = listBlock("提醒与规则", tips, "tips");
  if (tipBlock) resultBody.append(tipBlock);

  if (errors.length) {
    resultPill.className = "pill pill-danger";
    resultPill.textContent = `${errors.length} 项需调整`;
    resultSummary.textContent = "发现可能触发平台限制的问题，按下面建议调整后再上架。";
  } else if (tips.length) {
    resultPill.className = "pill-warn";
    resultPill.textContent = "通过 · 有待确认提醒";
    resultSummary.textContent = "未发现本地预检规则中的阻断项，请继续核对下面的提醒和平台后台规则。";
  } else {
    resultPill.className = "pill pill-success";
    resultPill.textContent = "通过";
    resultSummary.textContent = "本地预检项全部通过。";
  }
  ctaStudio.href = "/";
  track("tool_preflight_run", {
    platform,
    template,
    ratio,
    errors: errors.length,
    tips: tips.length,
    width: dimensions.width,
    height: dimensions.height,
  });
});

resetBtn.addEventListener("click", () => {
  selectedFile = null;
  dimensions = null;
  fileInput.value = "";
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  previewRow.hidden = true;
  copyInput.value = "";
  resultBody.replaceChildren();
  resultPill.className = "pill pill-neutral";
  resultPill.textContent = "等待检查";
  resultSummary.textContent = "上传图片并点击「开始免费预检」后，这里会显示可修改项与提醒。";
  formStatus.textContent = "";
});

track("tool_preflight_view");
