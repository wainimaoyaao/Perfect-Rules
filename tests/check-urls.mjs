import fs from "node:fs";
import { createHash } from "node:crypto";

// Post-publish URL check.
//
// CI deliberately does not touch the network: a CDN hiccup must not block
// a pull request. This script is the separate, manual/release-time check
// that the URLs this repo publishes actually serve the config and not an
// HTML error page.
//
// Usage:
//   node tests/check-urls.mjs                  # 滚动地址（main）
//   node tests/check-urls.mjs --ref v3.1.0      # 固定版本地址（tag 或 commit sha）
//   node tests/check-urls.mjs --release v3.1.0        # 逐字节验收四个本地产物
//   node tests/check-urls.mjs --release-links v3.1.0  # 仅检查已发布附件，不要求本地产物

function readRef() {

  const index = process.argv.indexOf("--ref");

  if (index !== -1 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }

  return process.env.PERFECT_RULES_REF || "main";

}

const releaseModes = process.argv.slice(2).filter((arg) => arg === "--release" || arg === "--release-links");

if (releaseModes.length > 0) {
  const [mode, tag] = process.argv.slice(2);
  if (process.argv.length !== 4 || releaseModes.length !== 1 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(tag || "")) {
    console.error("用法：node tests/check-urls.mjs --release <tag> 或 --release-links <tag>");
    process.exit(1);
  }

  const verifyLocal = mode === "--release";
  const base = "https://github.com/wainimaoyaao/Perfect-Rules/releases/download/" + tag + "/";
  const files = {
    "Clash_mi.js": /\bfunction main\s*\(/,
    "FlClash.js": /\b(?:function main\s*\(|main\s*=)/,
    "Clash_merge.yaml": /^proxy-groups:/m,
    "perfect_rules.conf": /^\[Proxy Group\]\r?$/m
  };
  const names = Object.keys(files);
  const local = new Map();

  if (verifyLocal) {
    for (const name of names) {
      try {
        local.set(name, fs.readFileSync(new URL("../dist/" + tag + "/" + name, import.meta.url)));
      } catch (error) {
        console.error("FAIL 无法读取 dist/" + tag + "/" + name + "（" + error.code + "）");
      }
    }
    if (local.size !== names.length) {
      console.error("请先运行 node scripts/build-pinned.mjs " + tag + " 生成全部产物。");
      process.exit(1);
    }
  }

  // API 清单优先：即使已删除的附件仍被下载 CDN 缓存，也不能算通过。
  const apiUrl = "https://api.github.com/repos/wainimaoyaao/Perfect-Rules/releases/tags/" + tag;
  let assets;
  try {
    const response = await fetch(apiUrl, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "perfect-rules-check", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }
    const release = await response.json();
    if (release.tag_name !== tag || release.draft || !Array.isArray(release.assets)) {
      throw new Error("响应不是该 tag 的公开 Release 附件清单");
    }
    assets = new Map(release.assets.map((asset) => [asset.name, asset]));
  } catch (error) {
    console.error("FAIL " + apiUrl + "：" + error.message);
    process.exit(1);
  }

  let passed = 0;
  for (const name of names) {
    const url = base + name;
    const asset = assets.get(name);
    if (!asset || asset.state !== "uploaded") {
      console.error("FAIL Release " + tag + " 缺少已上传的附件 " + name);
      continue;
    }

    try {
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (response.status !== 200) {
        throw new Error("HTTP " + response.status);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      const body = bytes.toString("utf8");
      const problems = [];
      if (/text\/html/i.test(response.headers.get("content-type") || "") ||
          /^\s*(?:<!doctype html|<html\b)/i.test(body) || !files[name].test(body) || !body.includes(tag)) {
        problems.push("响应不是该版本的预期配置");
      }
      if (name === "perfect_rules.conf") {
        const updates = Array.from(body.matchAll(/^[ \t]*update-url[ \t]*=[ \t]*(\S+)[ \t]*\r?$/gm));
        if (updates.length !== 1 || updates[0][1] !== url) {
          problems.push("update-url 必须唯一且指回该附件");
        }
      }
      if (asset.size !== bytes.length) {
        problems.push("下载字节数与 Release 附件清单不一致");
      }
      if (asset.digest && asset.digest !== "sha256:" + createHash("sha256").update(bytes).digest("hex")) {
        problems.push("下载内容与 Release 附件摘要不一致");
      }
      if (verifyLocal && !bytes.equals(local.get(name))) {
        problems.push("下载内容与 dist/" + tag + "/" + name + " 不逐字节一致");
      }
      if (problems.length) {
        throw new Error(problems.join("；"));
      }
      console.log("ok   " + url + (verifyLocal ? "（与本地逐字节一致）" : "（可用性检查）"));
      passed += 1;
    } catch (error) {
      console.error("FAIL " + url + "：" + error.message);
    }
  }

  console.log("\n" + passed + "/" + names.length + " Release 附件通过（" + (verifyLocal ? "逐字节验收" : "仅检查附件可用性") + "）");
  process.exit(passed === names.length ? 0 : 1);
}

const ref = readRef();

const RAW = "https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/" + ref + "/";

process.stdout.write("ref: " + ref + "\n\n");


const targets = [
  { path: "Clash/Clash_mi.js", expect: /function main|main\s*=/ },
  { path: "Clash/FlClash.js", expect: /function main|main\s*=/ },
  { path: "Clash/Clash_merge.yaml", expect: /proxy-groups:/ },
  { path: "Shadowrocket/perfect_rules.conf", expect: /\[Proxy Group\]/ },
  { path: "Shadowrocket/ver_02.conf", expect: /\[Proxy Group\]/ },
  { path: "Shadowrocket/ver_02_clean.conf", expect: /\[Proxy Group\]/ },
  { path: "Shadowrocket/rules/ai.list", expect: /DOMAIN-SUFFIX/ },
  { path: "Clash/rules/ai.yaml", expect: /payload:/ },
  { path: "Clash/rules-manifest.json", expect: /ruleFiles/ },
  { path: "Shadowrocket/rules/Max.list", expect: /DOMAIN-SUFFIX/ },
  { path: "V2rayN.json", expect: /outboundTag/ }
];


async function check(url, expect) {

  const response = await fetch(url, {

    redirect: "follow",

    signal: AbortSignal.timeout(20000)

  });

  const body = await response.text();

  const contentType = response.headers.get("content-type") || "";

  const problems = [];

  if (response.status !== 200) {
    problems.push("HTTP " + response.status);
  }

  if (/text\/html/i.test(contentType)) {
    problems.push("返回 HTML（" + contentType + "）而不是配置文本");
  }

  if (/^\s*<!doctype html/i.test(body)) {
    problems.push("响应体是 HTML 文档");
  }

  if (expect && !expect.test(body)) {
    problems.push("响应体不包含预期内容 " + expect);
  }

  return problems;

}


let failures = 0;

let checked = 0;


for (const target of targets) {

  for (const base of [RAW]) {

    const url = base + target.path;

    checked += 1;

    try {

      const problems = await check(url, target.expect);

      if (problems.length > 0) {
        failures += 1;
        process.stdout.write("FAIL " + url + "\n     " + problems.join("; ") + "\n");
      } else {
        process.stdout.write("ok   " + url + "\n");
      }

    } catch (error) {

      failures += 1;

      process.stdout.write("FAIL " + url + "\n     " + error.message + "\n");

    }

  }

}


process.stdout.write("\n" + (checked - failures) + "/" + checked + " URLs ok\n");

if (failures > 0) {
  process.exit(1);
}
