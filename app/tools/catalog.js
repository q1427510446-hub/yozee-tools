const STORAGE_KEY = "yozee:tools:catalog:v1";
const desktopStore = globalThis.yozeeDesktop || null;
const $ = (s) => document.querySelector(s);
const root = $("#catalogRoot");
const dialog = $("#catalogDialog");

let state = load();
let category = "";
let query = "";

function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return ("id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10));
}

function track(name, meta = {}) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ name, meta, path: location.pathname }),
  }).catch(() => {});
}

function blankState() {
  return { categories: [], products: [] };
}

function normalizeState(raw) {
  const next = blankState();
  if (!raw || typeof raw !== "object") return next;
  const categoryIds = new Set();
  for (const c of Array.isArray(raw.categories) ? raw.categories : []) {
    const id = String(c?.id || uid());
    const name = String(c?.name || "").trim().slice(0, 60);
    if (!name || categoryIds.has(id) || [...next.categories].some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
    categoryIds.add(id);
    next.categories.push({ id, name });
    if (next.categories.length >= 100) break;
  }
  for (const p of Array.isArray(raw.products) ? raw.products : []) {
    const name = String(p?.name || "").trim().slice(0, 100);
    if (!name) continue;
    next.products.push({
      id: String(p?.id || uid()),
      categoryId: categoryIds.has(p?.categoryId) ? p.categoryId : null,
      name,
      sku: String(p?.sku || "").trim().slice(0, 64),
      notes: String(p?.notes || "").trim().slice(0, 2000),
      updated: Number(p?.updated) || Date.now(),
    });
    if (next.products.length >= 1000) break;
  }
  return next;
}

function load() {
  try {
    let raw = "";
    if (desktopStore?.loadCatalog) raw = desktopStore.loadCatalog();
    if (!raw) raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : blankState();
  } catch {
    return blankState();
  }
}

function save() {
  const payload = JSON.stringify(state);
  try {
    if (desktopStore?.saveCatalog) {
      const result = desktopStore.saveCatalog(payload);
      if (!result?.ok) throw new Error(result?.error || "写入本地商品库失败");
      return;
    }
    localStorage.setItem(STORAGE_KEY, payload);
  } catch (e) {
    alert(
      "本地存储不可用或空间不足，当前修改可能无法保存。请先导出 JSON 备份。" +
        (e?.message ? `（${e.message}）` : ""),
    );
  }
}

function el(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  if (text !== "" && text !== null && text !== undefined) node.textContent = String(text);
  if (cls) node.className = cls;
  return node;
}

function btn(label, action, cls = "btn") {
  const node = el("button", label, cls);
  node.type = "button";
  node.onclick = async () => {
    node.disabled = true;
    try {
      await action();
    } catch (e) {
      alert(e.message || "操作失败");
    } finally {
      node.disabled = false;
    }
  };
  return node;
}

function input(value, max, multiline = false) {
  const node = el(multiline ? "textarea" : "input", "", "input");
  node.value = value || "";
  node.maxLength = max;
  return node;
}

function field(labelText, node) {
  const label = el("label", "", "field-label");
  label.append(el("span", labelText), node);
  return label;
}

function openDialog(title, fields, onSubmit) {
  const form = el("form", "", "modal-body");
  const error = el("p", "", "form-error");
  error.setAttribute("role", "alert");
  const footer = el("div", "", "modal-footer");
  const cancel = el("button", "取消", "btn");
  cancel.type = "button";
  cancel.onclick = () => dialog.close();
  const submit = el("button", "保存", "btn btn-primary");
  submit.type = "submit";
  footer.append(cancel, submit);
  form.append(el("h3", title), ...fields, error, footer);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = "";
    try {
      await onSubmit();
      dialog.close();
    } catch (e) {
      error.textContent = e.message || "保存失败";
    } finally {
      submit.disabled = false;
    }
  };
  dialog.replaceChildren(form);
  dialog.showModal();
}

function findCategory(id) {
  return state.categories.find((c) => c.id === id);
}

function editCategory(item) {
  const name = input(item?.name || "", 60);
  openDialog(item ? "重命名分类" : "新建分类", [field("分类名称", name)], () => {
    const value = name.value.trim();
    if (!value) throw new Error("请填写分类名称");
    if (value.length > 60) throw new Error("分类名称不超过 60 字");
    if (state.categories.some((c) => c.id !== item?.id && c.name.toLowerCase() === value.toLowerCase())) {
      throw new Error("分类名称已存在");
    }
    if (item) item.name = value;
    else {
      if (state.categories.length >= 100) throw new Error("最多可创建 100 个分类");
      state.categories.push({ id: uid(), name: value });
    }
    save();
    track("tool_catalog_save", { kind: "category" });
    render();
  });
}

function editProduct(item) {
  const name = input(item?.name || "", 100);
  const sku = input(item?.sku || "", 64);
  const notes = input(item?.notes || "", 2000, true);
  const select = el("select", "", "input");
  select.append(new Option("未分类", ""), ...state.categories.map((c) => new Option(c.name, c.id)));
  select.value = item ? item.categoryId || "" : category && category !== "uncategorized" ? category : "";
  openDialog(item ? "编辑商品" : "新建商品", [
    field("商品名称", name),
    field("SKU（可选，本地去重）", sku),
    field("分类", select),
    field("商品备注 / 卖点 / 待核实参数", notes),
  ], () => {
    const value = name.value.trim();
    const skuValue = sku.value.trim();
    if (!value) throw new Error("请填写商品名称");
    if (value.length > 100) throw new Error("商品名称不超过 100 字");
    if (skuValue && state.products.some((p) => p.id !== item?.id && p.sku && p.sku.toLowerCase() === skuValue.toLowerCase())) {
      throw new Error("SKU 已存在");
    }
    if (item) {
      Object.assign(item, {
        name: value,
        sku: skuValue,
        categoryId: select.value || null,
        notes: notes.value.trim(),
        updated: Date.now(),
      });
    } else {
      if (state.products.length >= 1000) throw new Error("最多保存 1000 个商品");
      state.products.push({
        id: uid(),
        name: value,
        sku: skuValue,
        categoryId: select.value || null,
        notes: notes.value.trim(),
        updated: Date.now(),
      });
    }
    save();
    track("tool_catalog_save", { kind: "product", has_sku: Boolean(skuValue) });
    render();
  });
}

function removeCategory(item) {
  const count = state.products.filter((p) => p.categoryId === item.id).length;
  if (!confirm(`删除分类「${item.name}」？${count ? `其中 ${count} 个商品会移到未分类，不会被删除。` : ""}`)) return;
  state.categories = state.categories.filter((c) => c.id !== item.id);
  for (const p of state.products) if (p.categoryId === item.id) p.categoryId = null;
  if (category === item.id) category = "";
  save();
  render();
}

function removeProduct(item) {
  if (!confirm(`删除商品「${item.name}」？`)) return;
  state.products = state.products.filter((p) => p.id !== item.id);
  save();
  render();
}

function loadDemo() {
  if ((state.categories.length || state.products.length) && !confirm("载入示例会替换当前浏览器的商品库内容，继续吗？")) return;
  const clothing = { id: uid(), name: "服饰" };
  const home = { id: uid(), name: "家居" };
  const pets = { id: uid(), name: "宠物用品" };
  state = {
    categories: [clothing, home, pets],
    products: [
      { id: uid(), name: "黑色基础款 T 恤", sku: "TEE-BLK-001", categoryId: clothing.id, notes: "棉 100%；尺码表待核实", updated: Date.now() },
      { id: uid(), name: "竹制收纳盒", sku: "HOME-BAMBOO-01", categoryId: home.id, notes: "尺寸和承重需用实物确认", updated: Date.now() - 1000 },
      { id: uid(), name: "双碗宠物饮水食盆", sku: "PET-BOWL-01", categoryId: pets.id, notes: "透明水瓶容量待补", updated: Date.now() - 2000 },
      { id: uid(), name: "无 SKU 示例商品", sku: "", categoryId: null, notes: "未分类商品", updated: Date.now() - 3000 },
    ],
  };
  save();
  track("tool_catalog_demo");
  render();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = `yozee-product-library-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  track("tool_catalog_export");
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      const next = normalizeState(parsed);
      if (!next.categories.length && !next.products.length && (parsed?.categories?.length || parsed?.products?.length)) {
        throw new Error("导入内容没有有效的分类或商品");
      }
      if ((state.categories.length || state.products.length) && !confirm("导入会替换当前浏览器的商品库内容，继续吗？")) return;
      state = next;
      category = "";
      query = "";
      save();
      track("tool_catalog_import");
      render();
    } catch (e) {
      alert("导入失败：请选择本工具导出的 JSON 文件。" + (e.message ? `（${e.message}）` : ""));
    }
  };
  reader.readAsText(file, "utf-8");
}

function render() {
  root.replaceChildren();
  const head = el("section", "", "card panel");
  head.style.marginBottom = "18px";
  const headRow = el("div", "", "result-head");
  headRow.append(el("h2", "我的本地商品库"), el("span", "仅保存在当前浏览器", "pill pill-neutral"));
  head.append(
    headRow,
    el("p", "这里整理的是本地选品与商品资料清单，不会上架到任何平台，也不会同步到其他设备或服务器。", "subtitle"),
  );
  root.append(head);

  const layout = el("div", "", "catalog-layout");
  const sidebar = el("aside", "", "card catalog-card");
  sidebar.append(el("h2", "商品分类"));
  const newCatRow = el("div", "", "catalog-actions");
  newCatRow.append(btn("+ 新建分类", () => editCategory(), "btn btn-primary btn-sm"));
  sidebar.append(newCatRow);

  const filterBtn = (id, label, cls = "") => {
    const b = btn(label, () => { category = id; render(); }, `btn ${id === category ? "btn-primary" : "btn-outline"} btn-sm ${cls}`);
    b.setAttribute("aria-pressed", String(id === category));
    return b;
  };
  const catList = el("div", "", "catalog-category");
  catList.append(filterBtn("", `全部商品（${state.products.length}）`), filterBtn("uncategorized", `未分类（${state.products.filter((p) => !p.categoryId).length}）`));
  for (const c of state.categories) {
    const count = state.products.filter((p) => p.categoryId === c.id).length;
    const row = el("div", "", "catalog-category");
    row.append(filterBtn(c.id, `${c.name}（${count}）`));
    if (category === c.id) {
      const actions = el("div", "", "catalog-actions");
      actions.append(
        btn("重命名", () => editCategory(c), "btn btn-outline btn-sm"),
        btn("删除", () => removeCategory(c), "btn btn-outline btn-sm"),
      );
      row.append(actions);
    }
    catList.append(row);
  }
  sidebar.append(catList);

  const main = el("section");
  const toolbar = el("div", "", "card panel");
  const top = el("div", "", "catalog-actions");
  top.append(btn("+ 新建商品", () => editProduct(), "btn btn-primary btn-sm"));
  top.append(btn("载入示例", loadDemo, "btn btn-outline btn-sm"));
  top.append(btn("导出 JSON", exportJson, "btn btn-outline btn-sm"));
  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = "application/json,.json";
  importInput.hidden = true;
  importInput.onchange = () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (file) importJson(file);
  };
  top.append(importInput, btn("导入 JSON", () => importInput.click(), "btn btn-outline btn-sm"));
  const search = el("form", "", "actions");
  search.style.marginTop = "12px";
  const searchInput = input(query, 100);
  searchInput.type = "search";
  searchInput.placeholder = "搜索商品名称或 SKU";
  searchInput.setAttribute("aria-label", searchInput.placeholder);
  searchInput.style.flex = "1 1 220px";
  const searchBtn = el("button", "搜索", "btn btn-primary");
  searchBtn.type = "submit";
  search.append(searchInput, searchBtn);
  search.onsubmit = (e) => {
    e.preventDefault();
    query = searchInput.value.trim();
    track("tool_catalog_search", { has_query: Boolean(query) });
    render();
  };
  toolbar.append(top, search);
  main.append(toolbar);

  const q = query.toLowerCase();
  const items = state.products
    .filter((p) => {
      if (category === "uncategorized" && p.categoryId) return false;
      if (category && category !== "uncategorized" && p.categoryId !== category) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    })
    .sort((a, b) => b.updated - a.updated);
  const grid = el("div", "", "catalog-products");
  if (!items.length) {
    grid.append(el("div", "暂无商品。可以先新建商品，或点「载入示例」体验。", "catalog-empty"));
  }
  for (const item of items) {
    const card = el("article", "", "card catalog-card");
    const title = el("h3", item.name);
    card.append(title);
    const catName = findCategory(item.categoryId)?.name || "未分类";
    card.append(el("p", item.sku ? `${catName} · SKU ${item.sku}` : catName, "hint-text"));
    if (item.notes) card.append(el("p", item.notes, "catalog-notes"));
    const actions = el("div", "", "catalog-actions");
    actions.append(
      btn("编辑", () => editProduct(item), "btn btn-outline btn-sm"),
      btn("删除", () => removeProduct(item), "btn btn-outline btn-sm"),
    );
    card.append(actions);
    grid.append(card);
  }
  main.append(grid);

  const cta = el("section", "", "card panel tools-cta");
  cta.style.marginTop = "18px";
  cta.append(el("p", "整理好商品和卖点后，可以到 YoZee 工作台生成白底主图、场景图和细节图。"));
  cta.append(el("a", "打开 YoZee 工作台 →", "btn btn-primary"));
  cta.lastChild.href = "/";
  main.append(cta);

  layout.append(sidebar, main);
  root.append(layout);
}

render();
track("tool_catalog_view");
