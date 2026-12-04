#!/usr/bin/env node

// ============================================================
// 生成「固定版本」地址清单
//
// 目的：
//   仓库对外发布的地址有两种形态 ——
//     滚动地址（@main）：永远指向最新提交，日常使用。
//     固定地址（@v3.1.0 / @<commit>）：内容不可变，用于可复现安装与回滚。
//
//   固定地址的 tag/sha 必须写进发布说明，否则回滚时没人知道自己当时装的是哪一版。
//   本脚本把当前 ref 下所有对外入口地址一次性打出来，粘贴进 release notes 即可。
//
// 用法：
//   node scripts/pinned-urls.mjs              # 默认取最近的 tag，没有 tag 时用 HEAD 短 sha
//   node scripts/pinned-urls.mjs v3.1.0        # 指定 tag
//   node scripts/pinned-urls.mjs a1b2c3d4      # 指定 commit
//
// 只读：不联网，不发请求。
// ============================================================

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const OWNER = "wainimaoyaao";
const REPO = "Perfect-Rules";

function git(args, options) {

  const merged = { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], ...options };

  return execFileSync("git", args, merged).trim();

}

function resolveRef() {

  const explicit = process.argv[2];

  if (explicit) {
    return explicit;
  }

  try {

    const tag = git(["describe", "--tags", "--abbrev=0"]);

    if (tag) {
      return tag;
    }

  } catch (error) {
    // 还没有任何 tag，回落到 commit
  }

  return git(["rev-parse", "--short", "HEAD"]);

}

const ref = resolveRef();

const entries = [
  { name: "Shadowrocket 配置", path: "Shadowrocket/perfect_rules.conf" },
  { name: "Clash Mi 脚本", path: "Clash/Clash_mi.js" },
  { name: "FlClash 脚本", path: "Clash/FlClash.js" },
  { name: "Clash / Mihomo 合并配置", path: "Clash/Clash_merge.yaml" },
  { name: "V2rayN 规则集", path: "V2rayN.json" },
  { name: "规则文件清单", path: "Clash/rules-manifest.json" }
];

process.stdout.write("ref: " + ref + "\n\n");

process.stdout.write("| 用途 | raw（固定版本） | jsDelivr（固定版本） |\n");
process.stdout.write("| ---- | --------------- | -------------------- |\n");

entries.forEach((entry) => {

  const raw = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + ref + "/" + entry.path;
  const cdn = "https://cdn.jsdelivr.net/gh/" + OWNER + "/" + REPO + "@" + ref + "/" + entry.path;

  process.stdout.write("| " + entry.name + " | " + raw + " | " + cdn + " |\n");

});

process.stdout.write(
  "\n提示：规则 provider 的固定地址形如 " +
    "https://cdn.jsdelivr.net/gh/" + OWNER + "/" + REPO + "@" + ref + "/Clash/rules/<file>.yaml\n"
);

process.stdout.write(
  "下一步：node tests/check-urls.mjs --ref " + ref + "  ← 发布前必须确认这批地址真的能取到配置\n"
);
