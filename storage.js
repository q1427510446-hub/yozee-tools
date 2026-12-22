const fs = require("node:fs");
const path = require("node:path");

function createCatalogStore(file) {
  let memory = null;
  return {
    file,
    load() {
      if (memory !== null) return memory;
      try {
        memory = fs.readFileSync(file, "utf8");
      } catch {
        memory = "";
      }
      return memory;
    },
    save(payload) {
      if (typeof payload !== "string" || payload.length > 20 * 1024 * 1024) {
        throw new Error("商品库数据格式或大小无效");
      }
      JSON.parse(payload);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, payload, "utf8");
      try {
        fs.renameSync(tmp, file);
      } catch {
        fs.copyFileSync(tmp, file);
        fs.unlinkSync(tmp);
      }
      memory = payload;
    },
  };
}

module.exports = { createCatalogStore };
