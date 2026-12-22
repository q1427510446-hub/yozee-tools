// Local production preferences for listing drafts. Not marketplace approval.
export const profiles = {
  Shopee: {
    edge: 500,
    recommendedEdge: 1024,
    noOverlay: false,
    maxBytes: 2 * 1024 * 1024,
    imagesMax: 9,
    videoMaxBytes: 30 * 1024 * 1024,
    hint: "Shopee 商品图最低 500×500、建议 1024px+，主图 1:1，单张通常不超过 2MB；主图背景尽量纯白或单色，文字/贴纸/水印等占比建议 ≤25%，Shopee Mall 规则更严格。",
  },
  Lazada: {
    edge: 1000,
    recommendedEdge: 1000,
    noOverlay: false,
    hint: "检查完整商品轮廓和主图背景，避免边框与站外联系方式。",
  },
  "TikTok Shop": {
    edge: 600,
    recommendedEdge: 600,
    noOverlay: true,
    maxBytes: 10 * 1024 * 1024,
    imagesMax: 9,
    videoMaxBytes: 5 * 1024 * 1024,
    hint: "TikTok Shop 商品图至少 600×600、方形彩色图、最多 9 张；所有商品图不要添加 Logo、文字、边框、水印或图形贴纸，主图用纯白底展示正面完整商品；商品视频不超过 5MB。",
  },
  Amazon: {
    edge: 1600,
    recommendedEdge: 1600,
    noOverlay: false,
    maxBytes: 10 * 1024 * 1024,
    hint: "白底主图保持纯白底与主体占画面 85%+ 且不叠加宣传文字；细节图与卖点图可正常配图说文字，具体以类目和后台最新规则为准。",
  },
  Ozon: {
    edge: 900,
    recommendedEdge: 900,
    noOverlay: false,
    hint: "俄语站点主力商品卡推荐 3:4 竖图或 1:1 方图，建议用俄语清晰展示卖点，避免站外联系方式、价格标签与水印。",
  },
};

const BANNED_CONTACT_RE = /https?:\/\/|www\.|微信号|加微信|whatsapp/i;
const MAIN_TYPES = new Set(["white", "hero_main", "promo_main", "set6", "set9"]);

function checkPlatformRatio(platform, hasMain, ratio, errors) {
  if (!hasMain || !profiles[platform]) return;
  if (platform === "Ozon") {
    if (ratio !== "1:1" && ratio !== "3:4") {
      errors.push("Ozon 含主图任务请选择 1:1 或 3:4。");
    }
    return;
  }
  if (ratio !== "1:1") {
    errors.push("本地上架预设要求含主图的任务选择 1:1。");
  }
}

export function preflight(
  platform,
  template,
  ratio,
  copy = "",
  width = 0,
  height = 0,
  bytes = 0,
) {
  const rule = profiles[platform];
  const errors = [],
    tips = [];
  if (rule) {
    checkPlatformRatio(platform, MAIN_TYPES.has(template), ratio, errors);
    if (width && Math.min(width, height) < rule.edge)
      tips.push("参考图短边低于建议值 " + rule.edge + " px。");
    if (BANNED_CONTACT_RE.test(copy))
      errors.push("请删除成图文案中的站外链接或联系方式。");
    if (platform === "TikTok Shop" && String(copy || "").trim()) {
      errors.push("TikTok Shop 商品图请勿添加文字、Logo、水印、边框或图形贴纸。");
    }
    if (platform === "Amazon" && template === "white" && copy.trim())
      errors.push("Amazon 白底主图请清空叠加文案。");
    if (rule.maxBytes && bytes > rule.maxBytes) {
      errors.push(
        `${platform} 单张图片建议不超过 ${Math.round(rule.maxBytes / 1024 / 1024)} MB，请压缩或降低分辨率。`,
      );
    }
    tips.push(rule.hint);
  }
  return { errors, tips };
}

/**
 * Per-shot listing preflight check so Amazon white main-image text prohibition
 * never blocks detail/selling-point shots in the same set.
 */
export function preflightShots(
  platform,
  shots = [],
  ratio = "1:1",
  globalCopy = "",
  width = 0,
  height = 0,
) {
  const rule = profiles[platform];
  const errors = [],
    tips = [];
  const list = Array.isArray(shots) ? shots : [];
  if (!rule) return { errors, tips };

  const hasMain = list.some((s) => MAIN_TYPES.has(s?.type));
  checkPlatformRatio(platform, hasMain, ratio, errors);

  if (width && Math.min(width, height) < rule.edge)
    tips.push("参考图短边低于建议值 " + rule.edge + " px。");

  if (BANNED_CONTACT_RE.test(String(globalCopy || ""))) {
    errors.push("请删除成图文案中的站外链接或联系方式。");
  }
  if (platform === "TikTok Shop" && String(globalCopy || "").trim()) {
    errors.push("TikTok Shop 所有商品图请勿添加文字、Logo、水印、边框或图形贴纸。");
  }

  let hasWhiteShot = false;
  for (const s of list) {
    const sCopy = String(s?.copy || "").trim();
    const sTitle = String(s?.title || s?.type || "商图").trim();
    if (sCopy && BANNED_CONTACT_RE.test(sCopy)) {
      errors.push(`「${sTitle}」文案包含站外链接或联系方式，请删除。`);
    }
    if (platform === "TikTok Shop" && sCopy) {
      errors.push(`「${sTitle}」请清空叠加文案：TikTok Shop 商品图不要添加文字、Logo、水印或贴纸。`);
    }
    if (platform === "Amazon" && s?.type === "white") {
      hasWhiteShot = true;
      if (sCopy) {
        errors.push(`Amazon 白底主图（${sTitle}）请清空叠加文案。`);
      } else if (
        list.length <= 1 &&
        String(globalCopy || "").trim()
      ) {
        errors.push("Amazon 白底主图请清空叠加文案。");
      }
    }
  }

  if (
    platform === "Amazon" &&
    list.length > 1 &&
    hasWhiteShot &&
    String(globalCopy || "").trim()
  ) {
    tips.push("Amazon 白底主图将自动忽略全局叠加文案，仅应用于其他镜头。");
  }
  tips.push(rule.hint);
  return { errors, tips };
}
