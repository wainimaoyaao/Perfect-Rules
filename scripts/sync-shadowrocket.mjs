#!/usr/bin/env node

// ============================================================
// 同步 Shadowrocket 配置的兼容别名
//
// 背景：
//   Shadowrocket/perfect_rules.conf 是唯一维护的配置正文。
//   ver_02.conf、ver_02_clean.conf 是历史链接，仍在 README 之外被引用，
//   但它们的内容此前是正文的手工副本，长期会漂移（实际上是「少一行
//   update-url、多几行空行」这种无意义差异）。
//
//   这里把别名文件重写成正文的逐字节副本：内容只有一个来源，
//   别名只负责让旧地址继续可用。
//
// 用法：
//   node scripts/sync-shadowrocket.mjs          # 写入
//   node scripts/sync-shadowrocket.mjs --check  # 只检查是否已经同步
//
// 退出码：0 = 已同步（或写入成功），1 = --check 下发现漂移。
// ============================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const canonical = path.join(root, "Shadowrocket/perfect_rules.conf");

const aliases = [
  path.join(root, "Shadowrocket/ver_02.conf"),
  path.join(root, "Shadowrocket/ver_02_clean.conf")
];

const checkOnly = process.argv.includes("--check");

const source = fs.readFileSync(canonical, "utf8");

let drifted = 0;

aliases.forEach((aliasPath) => {

  const current = fs.existsSync(aliasPath) ? fs.readFileSync(aliasPath, "utf8") : "";

  const relative = path.relative(root, aliasPath);

  if (current === source) {

    process.stdout.write("ok    " + relative + "\n");

    return;

  }

  drifted += 1;

  if (checkOnly) {

    process.stdout.write("drift " + relative + " 与 " + path.relative(root, canonical) + " 不一致\n");

    return;

  }

  fs.writeFileSync(aliasPath, source);

  process.stdout.write("write " + relative + "\n");

});

if (checkOnly && drifted > 0) {

  process.exit(1);

}

process.stdout.write(
  checkOnly
    ? "PASSED 别名与正文一致\n"
    : "DONE 已同步 " + drifted + " 个别名文件\n"
);
