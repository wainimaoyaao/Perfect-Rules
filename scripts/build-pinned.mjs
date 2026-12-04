// 生成「规则集也固定」的配置：把本仓库规则集地址从 @main / main
// 换成某个 tag，输出到 dist/<tag>/，作为 **Release 附件** 发布。
//
// 为什么不把产物提交进 Git：dist/ 被 .gitignore 忽略，tag 的文件树里没有
// 这些文件，所以 `.../raw/refs/tags/<tag>/dist/<tag>/x.js` 一定是 404。
// 固定版本产物只存在于 Release 附件里，地址形态是
//   https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
//
// 源文件从 tag 读（git show <tag>:<path>），不是从工作区读：补发旧版时
// 才不会把新配置和旧 tag 混在一起。没有 tag 时只允许显式预览。
//
// 用法：
//   node scripts/build-pinned.mjs v1.0.0
//   node scripts/build-pinned.mjs            # 用 git describe 的最近 tag
//   node scripts/build-pinned.mjs --preview v1.0.0  # 工作区预览，不用于发布

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const OWNER = "wainimaoyaao";
const REPO = "Perfect-Rules";

function git(args, options) {

  return execFileSync("git", args, Object.assign({ cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }, options)).trim();

}

// 取文件内容不能 trim：少一个结尾换行就与 tag 里的原文不一致。
function gitRaw(args) {

  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

}

const preview = process.argv[2] === "--preview";

function resolveRef() {

  const fromArgv = process.argv[preview ? 3 : 2];

  if (fromArgv) {
    return fromArgv;
  }

  try {
    if (preview) throw new Error("预览需指定版本名");
    return git(["describe", "--tags", "--abbrev=0"]);
  } catch (error) {
    process.stderr.write("请指定 tag：node scripts/build-pinned.mjs v1.0.0\n");
    process.exit(1);
  }

}

const ref = resolveRef();

if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(ref) || process.argv.length > (preview ? 4 : 3)) {
  console.error("请使用版本标签，例如 v3.1.0。");
  process.exit(1);
}

let commit;
if (!preview) {
  try {
    commit = git(["rev-parse", "--verify", "refs/tags/" + ref + "^{commit}"]);
  } catch (error) {
    console.error(ref + " 不是已存在的 tag；正式产物必须从 tag 生成。仅预览可使用 --preview " + ref);
    process.exit(1);
  }
}

function readSource(file) {
  return preview ? fs.readFileSync(path.join(root, file), "utf8") : gitRaw(["show", commit + ":" + file]);
}

const OUT = path.join(root, "dist", ...(preview ? ["preview", ref] : [ref]));

// 只固定本仓库的 Raw 资源，避免改写无关的第三方地址。
const RAW_BASE = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/";
const TARGETS = [
  { file: "Clash/Clash_mi.js" },
  { file: "Clash/FlClash.js" },
  { file: "Clash/Clash_merge.yaml" },
  { file: "Shadowrocket/perfect_rules.conf" }
];

const ASSET_BASE = "https://github.com/" + OWNER + "/" + REPO + "/releases/download/" + ref + "/";

const artifacts = TARGETS.map((target) => {

  let pinned = readSource(target.file).replaceAll(RAW_BASE + "main/", RAW_BASE + "refs/tags/" + ref + "/");

  // Shadowrocket 的 update-url 必须指向这份固定版本文件本身，否则客户端
  // 「更新配置」会把用户拉回跟着 main 走的源文件。产物只存在于 Release
  // 附件里，所以这里写 Release 下载地址，而不是 tag 的 Git 文件树地址。
  const tagUpdateUrl =
    "https://raw.githubusercontent.com/" + OWNER + "/" + REPO +
    "/refs/tags/" + ref + "/Shadowrocket/perfect_rules.conf";

  pinned = pinned.split(tagUpdateUrl).join(ASSET_BASE + "perfect_rules.conf");

  const leftovers = pinned.match(/@main|\/main\//g) || [];

  if (leftovers.length > 0) {
    process.stderr.write(
      target.file + ": 仍残留 " + leftovers.length + " 处未固定（" + Array.from(new Set(leftovers)).join(", ") + "）\n"
    );

    process.exit(1);

  }

  const badUpdate = pinned.match(/refs\/tags\/[^/"']*\/dist\//g) || [];

  if (badUpdate.length > 0) {
    process.stderr.write(
      target.file + ": 仍在用 tag 文件树地址引用产物（那些文件不存在于 Git 里）→ " + badUpdate[0] + "\n"
    );

    process.exit(1);

  }

  if (target.file.endsWith(".conf")) {
    const updates = Array.from(pinned.matchAll(/^[ \t]*update-url[ \t]*=[ \t]*(\S+)[ \t]*\r?$/gm));
    if (updates.length !== 1 || updates[0][1] !== ASSET_BASE + "perfect_rules.conf") {
      throw new Error(target.file + ": update-url 未指回 Release 附件");
    }
    for (const [, url] of pinned.matchAll(/^[ \t]*RULE-SET[ \t]*,([^,]+),/gmi)) {
      const own = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/refs/tags/" + ref + "/";
      const upstream = /^https:\/\/raw\.githubusercontent\.com\/blackmatrix7\/ios_rule_script\/[a-f0-9]{40}\//;
      if (!url.trim().startsWith(own) && !upstream.test(url.trim())) {
        throw new Error(target.file + ": 规则地址未固定或来源未登记 → " + url);
      }
    }
  }

  return [path.basename(target.file), pinned];
});

fs.mkdirSync(OUT, { recursive: true });
for (const [name, content] of artifacts) {
  fs.writeFileSync(path.join(OUT, name), content);
}

if (preview) {
  console.log("已生成 dist/preview/" + ref + "/（工作区预览，不能用于发布）");
  process.exit(0);
}

console.log("已生成 dist/" + ref + "/（源文件取自 tag " + ref + "）\n");
console.log("上传四个附件，并把以下链接贴进 Release 说明：\n");
for (const [name] of artifacts) {
  console.log("- [" + name + "](" + ASSET_BASE + name + ")");
}
console.log("\n上传后逐字节验收：\n  node tests/check-urls.mjs --release " + ref);
