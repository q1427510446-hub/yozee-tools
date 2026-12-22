const $ = (s) => document.querySelector(s);

const PLATFORM_PRESETS = {
  shopee: { name: "Shopee", limit: 120, note: "常见参考上限，具体以后台为准" },
  lazada: { name: "Lazada", limit: 255, note: "常见参考上限，具体以后台为准" },
  tiktok: { name: "TikTok Shop", limit: 255, note: "常见参考上限，具体以后台为准" },
  amazon: { name: "Amazon", limit: 200, note: "部分类目更短，以后台为准" },
  ozon: { name: "Ozon", limit: 255, note: "常见参考上限，具体以后台为准" },
};

const PLATFORM_ALIASES = {
  shopee: "shopee",
  lazada: "lazada",
  "tiktok-shop": "tiktok",
  tiktok: "tiktok",
  amazon: "amazon",
  ozon: "ozon",
};

const DEFINED_CLAIMS = [
  "最好", "最佳", "第一", "顶级", "绝对", "最强", "最低价", "最便宜", "最先进",
  "100%", "百分之百", "国家级", "世界级", "永不", "根治", "包治", "药到病除",
  "无副作用", "零风险", "永久有效", "彻底解决", "全网最低",
];
const DEFINED_CLAIMS_EN = [
  "best", "#1", "no.1", "number one", "100%", "guaranteed", "cure", "miracle",
  "never", "forever", "top rated", "lowest price", "world's best", "clinically proven",
];
const CONTACT_RE = /https?:\/\/|www\.|微信|wechat|weixin|whatsapp|telegram|QQ群|加我|加微信|扫码|二维码|phone|电话[:：]?|邮箱[:：]?/i;
const CONTACT_EN_RE = /\b(?:whatsapp|telegram|wechat|email|e-mail|phone|call us)\b/i;
const SYMBOL_SPAM_RE = /[!！?？~～]{3,}|[\u{1F300}-\u{1FAFF}]{2,}/u;

const platformSel = $("#platform");
const titleLimitInput = $("#titleLimit");
const limitLabel = $("#limitLabel");
const titleInput = $("#title");
const copyInput = $("#copy");
const runBtn = $("#runCheck");
const resetBtn = $("#resetCheck");
const formStatus = $("#formStatus");
const resultPill = $("#resultPill");
const resultSummary = $("#resultSummary");
const metrics = $("#metrics");
const resultBody = $("#resultBody");

for (const [id, p] of Object.entries(PLATFORM_PRESETS)) {
  platformSel.append(new Option(p.name, id));
}
function applyPlatformPreset() {
  const p = PLATFORM_PRESETS[platformSel.value] || PLATFORM_PRESETS.shopee;
  titleLimitInput.value = String(p.limit);
  limitLabel.textContent = `标题参考上限（${p.note}）`;
}
platformSel.addEventListener("change", applyPlatformPreset);
applyPlatformPreset();

// Pre-fill platform from a path such as /tools/listing/tiktok-shop.
const pathParts = location.pathname.split("/").filter(Boolean);
if (pathParts[0] === "tools" && pathParts[1] === "listing" && pathParts[2]) {
  const slug = PLATFORM_ALIASES[pathParts[2]];
  if (slug) {
    platformSel.value = slug;
    applyPlatformPreset();
  }
}

function track(name, meta = {}) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ name, meta, path: location.pathname }),
  }).catch(() => {});
}

const charCount = (s) => Array.from(s).length;
const byteCount = (s) => new TextEncoder().encode(s).length;

function metricCard(label, value, sub) {
  const card = document.createElement("div");
  card.className = "metric-card";
  const l = document.createElement("span");
  l.textContent = label;
  const v = document.createElement("b");
  v.textContent = value;
  card.append(l, v);
  return card;
}

function issueBlock(titleText, items, cls) {
  if (!items.length) return null;
  const wrap = document.createElement("div");
  const h = document.createElement("h3");
  h.className = "muted";
  h.textContent = `${titleText}（${items.length}）`;
  const ul = document.createElement("ul");
  ul.className = `issue-list ${cls}`;
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    ul.append(li);
  }
  wrap.append(h, ul);
  return wrap;
}

function keywordStats(text) {
  const lower = text.toLowerCase();
  const latinWords = lower.match(/[a-z0-9][a-z0-9'-]{1,}/g) || [];
  const stop = new Set(["the", "and", "for", "with", "from", "that", "this", "your", "you", "are", "our", "new", "and", "to", "of", "in", "on", "a", "an"]);
  const counts = new Map();
  for (const w of latinWords) {
    if (stop.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  // Also count repeated 2-4 character Chinese chunks separated by punctuation/spaces.
  const zhChunks = text.match(/[\u4e00-\u9fff]{2,8}/g) || [];
  for (const chunk of zhChunks) {
    if (chunk.length > 6) continue;
    counts.set(chunk, (counts.get(chunk) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
}

function check() {
  const platformId = platformSel.value;
  const preset = PLATFORM_PRESETS[platformId] || PLATFORM_PRESETS.shopee;
  const limit = Math.max(20, Math.min(500, Number(titleLimitInput.value) || preset.limit));
  const title = titleInput.value.trim();
  const copy = copyInput.value.trim();
  const combined = `${title}\n${copy}`;
  const errors = [];
  const tips = [];

  if (!title) {
    formStatus.textContent = "请先填写商品标题。";
    titleInput.focus();
    return;
  }
  formStatus.textContent = "";

  const chars = charCount(title);
  const bytes = byteCount(title);
  const copyChars = charCount(copy);
  const copyBytes = byteCount(copy);
  const over = chars > limit;
  if (over) errors.push(`标题约 ${chars} 字符，超过当前参考上限 ${limit}（${preset.note}）。`);
  if (chars < 10) tips.push("标题偏短，建议包含核心品类词、材质/规格或主要卖点。");
  if (chars > limit * 0.95 && chars <= limit) tips.push("标题接近字符上限，建议保留核心词，避免后续补充规格时超限。");

  if (CONTACT_RE.test(combined) || CONTACT_EN_RE.test(combined)) {
    errors.push("标题或文案中疑似包含站外链接、电话、邮箱或社交联系方式，多数平台会限制。");
  }
  if (SYMBOL_SPAM_RE.test(title)) {
    errors.push("标题包含连续感叹号/问号或过多表情符号，建议改为正常文字表达。");
  }

  const lower = combined.toLowerCase();
  const hitClaims = [];
  for (const word of DEFINED_CLAIMS) {
    if (combined.includes(word)) hitClaims.push(word);
  }
  for (const word of DEFINED_CLAIMS_EN) {
    const re = word.startsWith("#") || /\d/.test(word)
      ? new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
      : new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(lower) && !hitClaims.includes(word)) hitClaims.push(word);
  }
  if (hitClaims.length) {
    tips.push(`检测到可能的绝对化/功效类表述：${hitClaims.slice(0, 8).join("、")}。请确认是否有依据或改为可核实描述。`);
  }

  const repeated = keywordStats(title);
  if (repeated.length) {
    const worst = repeated[0];
    if (worst[1] >= 4) {
      tips.push(`标题里「${worst[0]}」出现 ${worst[1]} 次，注意避免关键词堆砌，保持自然可读。`);
    }
  }
  if (title.includes("  ")) tips.push("标题里存在连续空格，建议整理为单个空格。");
  if (/[，,;；]{2,}/.test(title)) tips.push("标题里存在连续标点，建议精简。");

  const ratio = title.length ? Math.round((chars / limit) * 100) : 0;
  metrics.replaceChildren(
    metricCard("标题字符", `${chars} / ${limit}`, "按 Unicode 字符计"),
    metricCard("标题 UTF-8 字节", `${bytes}`, `占建议上限 ${ratio}%`),
    metricCard("卖点/详情字符", `${copyChars}`, copy ? `${copyBytes} 字节` : "未填写"),
    metricCard("重复词组", String(repeated.length), repeated.length ? `最高：${repeated[0][0]} ×${repeated[0][1]}` : "未发现堆砌"),
  );

  resultBody.replaceChildren();
  const info = document.createElement("p");
  info.className = "muted";
  info.textContent = `平台：${preset.name} · 标题参考上限 ${limit} 字符 · 标题 ${chars} 字符 / ${bytes} 字节${copy ? ` · 文案 ${copyChars} 字符` : ""}`;
  resultBody.append(info);
  const errBlock = issueBlock("建议先修改", errors, "errors");
  if (errBlock) resultBody.append(errBlock);
  if (tips.length) {
    const tipBlock = issueBlock("提醒与建议", tips, "tips");
    if (tipBlock) resultBody.append(tipBlock);
  }
  if (!errors.length && !tips.length) {
    const ok = document.createElement("p");
    ok.className = "muted";
    ok.textContent = "未发现明显超长、联系方式或常见风险词，请继续核对平台最新规则和商品事实。";
    resultBody.append(ok);
  }

  if (errors.length) {
    resultPill.className = "pill pill-danger";
    resultPill.textContent = `${errors.length} 项需修改`;
    resultSummary.textContent = "存在可能影响上架或审核的文本问题，建议修改后再提交。";
  } else if (tips.length) {
    resultPill.className = "pill-warn";
    resultPill.textContent = "通过 · 有优化提醒";
    resultSummary.textContent = "未发现明显阻断项，可结合提醒优化标题和卖点表达。";
  } else {
    resultPill.className = "pill pill-success";
    resultPill.textContent = "通过";
    resultSummary.textContent = "未发现明显文本风险。";
  }

  track("tool_listing_run", {
    platform: platformId,
    title_chars: chars,
    over_limit: over,
    errors: errors.length,
    tips: tips.length,
  });
}

runBtn.addEventListener("click", check);
resetBtn.addEventListener("click", () => {
  titleInput.value = "";
  copyInput.value = "";
  metrics.replaceChildren();
  resultBody.replaceChildren();
  resultPill.className = "pill pill-neutral";
  resultPill.textContent = "等待检查";
  resultSummary.textContent = "输入标题后点击「检查 Listing」，这里会显示长度指标与修改建议。";
  formStatus.textContent = "";
});

track("tool_listing_view");
