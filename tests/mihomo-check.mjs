// 用真实的 Mihomo 内核加载生成的配置，确认「订阅只有 proxy-providers
// 没有顶层 proxies」时，流量确实落到 provider 的节点上。
//
// 为什么需要这个检查：脚本生成的组看起来没问题（include-all-proxies 在），
// 但内核只把该字段当作「引入顶层 proxies」。provider 节点要靠 use 或
// include-all-providers 才会进来；两者都没有时组是空的，内核回退到
// COMPATIBLE，而 COMPATIBLE 是直连实现——又回到静默直连。
//
// 需要 mihomo 可执行文件：
//   MIHOMO_BIN=/path/to/mihomo node tests/mihomo-check.mjs
// 找不到二进制时跳过（退出码 0），不阻塞本地与常规 CI。

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseYaml } from "./yaml-lite.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const NODES = ["测试节点A", "测试节点B"];

const PROVIDER_FILE = `proxies:
  - name: ${NODES[0]}
    type: ss
    server: 127.0.0.1
    port: 18388
    cipher: aes-128-gcm
    password: testpass
  - name: ${NODES[1]}
    type: ss
    server: 127.0.0.1
    port: 18389
    cipher: aes-128-gcm
    password: testpass
`;

const PROVIDERS = {
  airport: { type: "file", path: "./nodes.yaml" }
};

function findMihomo() {

  const candidates = [
    process.env.MIHOMO_BIN,
    path.join(os.tmpdir(), "mihomo"),
    "/usr/local/bin/mihomo",
    "/opt/homebrew/bin/mihomo"
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch (error) {
      continue;
    }
  }

  return null;
}

function loadGenerator(relativePath) {

  const source = fs.readFileSync(path.join(root, relativePath), "utf8");

  return new Function("config", source + "\n;return main(config);");

}

function withRuntime(config, port) {

  const runtime = Object.assign({}, config);

  runtime["external-controller"] = "127.0.0.1:" + port;

  runtime["mixed-port"] = port + 1;

  runtime["log-level"] = "warning";

  delete runtime.tun;

  // GEOIP 规则与 nameserver-policy 里的 geosite 需要 GeoSite.dat / MMDB，
  // 冷启动时内核会去下载（几十秒），和本检查要验证的路由无关。
  delete runtime.dns;

  runtime.rules = (runtime.rules || []).filter((rule) => String(rule).indexOf("GEOIP") !== 0);

  return runtime;

}

async function startWith(workdir, name, config) {

  const file = path.join(workdir, name + ".json");

  fs.writeFileSync(file, JSON.stringify(config, null, 2));

  const port = 21000 + Math.floor(Math.random() * 2000);

  const runtime = withRuntime(config, port);

  fs.writeFileSync(file, JSON.stringify(runtime, null, 2));

  const child = spawn(MIHOMO_BIN, ["-d", workdir, "-f", file], {
    stdio: ["ignore", "pipe", "pipe"]
  });

  let log = "";

  child.stdout.on("data", (chunk) => { log += chunk.toString(); });

  child.stderr.on("data", (chunk) => { log += chunk.toString(); });

  const deadline = Date.now() + 90000;

  while (Date.now() < deadline) {

    try {
      const response = await fetch("http://127.0.0.1:" + port + "/version", { signal: AbortSignal.timeout(1000) });

      if (response.ok) {
        return { child, port, log: () => log };
      }

    } catch (error) {
      // 还没起来
    }

    await new Promise((resolve) => setTimeout(resolve, 250));

  }

  child.kill("SIGKILL");

  throw new Error(name + ": mihomo 没能启动。日志：\n" + log.slice(-1200));

}

async function groupMembers(port, groupName) {

  const response = await fetch("http://127.0.0.1:" + port + "/proxies");

  const data = await response.json();

  const group = (data.proxies || {})[groupName];

  if (!group) {
    return null;
  }

  return { now: group.now, all: group.all || [] };

}

const MIHOMO_BIN = findMihomo();

if (MIHOMO_BIN === null) {

  process.stdout.write("SKIP: 未找到 mihomo 可执行文件（设置 MIHOMO_BIN 后重跑）\n");

  process.exit(0);

}

// geodata（GeoSite.dat / GeoIP.dat）放在固定目录里复用：放临时目录会让
// 内核每次冷启动都去校验并重新下载，几秒内起不来。
const workdir = path.join(os.tmpdir(), "pr-mihomo-cache");

fs.mkdirSync(workdir, { recursive: true });

fs.writeFileSync(path.join(workdir, "nodes.yaml"), PROVIDER_FILE);

const cases = [];

for (const scriptPath of ["Clash/Clash_mi.js", "Clash/FlClash.js"]) {

  const run = loadGenerator(scriptPath);

  cases.push({
    name: path.basename(scriptPath),
    config: run({
      "proxy-providers": PROVIDERS,
      "rules": ["GEOIP,CN,DIRECT", "MATCH,一键代理"]
    })
  });

}

function coerce(value) {

  if (Array.isArray(value)) {
    return value.map(coerce);
  }

  if (value && typeof value === "object") {
    const out = {};

    Object.keys(value).forEach((key) => { out[key] = coerce(value[key]); });

    return out;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  if (value === "null") {
    return null;
  }

  if (/^-?\d+$/.test(value)) {
    return Number(value);

  }

  return value;

}

// yaml-lite 为结构比对而写成纯字符串，内核需要真实类型，这里还原。
const mergeConfig = coerce(parseYaml(fs.readFileSync(path.join(root, "Clash/Clash_merge.yaml"), "utf8")));

mergeConfig["proxy-providers"] = Object.assign({}, mergeConfig["proxy-providers"] || {}, PROVIDERS);

cases.push({ name: "Clash_merge.yaml", config: mergeConfig });

const failures = [];

for (const testCase of cases) {

  let started = null;

  try {

    started = await startWith(workdir, testCase.name.replace(/[^\w.-]/g, "_"), testCase.config);

    const names = (testCase.config["proxy-groups"] || []).map((group) => group && group.name).filter(Boolean);

    const autoTestName = names.find((name) => name.indexOf("自动选择") !== -1);

    if (!autoTestName) {
      failures.push(testCase.name + ": 没有找到「自动选择」组");

      continue;
    }

    const members = await groupMembers(started.port, autoTestName);

    if (members === null) {
      failures.push(testCase.name + ": 内核里没有 " + autoTestName + " 组");

      continue;
    }

    const missing = NODES.filter((node) => members.all.indexOf(node) === -1);

    if (missing.length > 0) {
      failures.push(
        testCase.name + ": " + autoTestName + " 没拿到 provider 节点（缺 " + missing.join(", ") +
        "，实际成员 " + JSON.stringify(members.all) + "，当前选择 " + members.now + "）"
      );

      continue;
    }

    if (members.now === "COMPATIBLE") {
      failures.push(testCase.name + ": " + autoTestName + " 落到了 COMPATIBLE（直连实现）");

      continue;
    }

    process.stdout.write("ok   " + testCase.name + ": " + autoTestName + " → " + members.all.join(", ") + "\n");

  } catch (error) {

    failures.push(testCase.name + ": " + error.message);

  } finally {

    if (started && started.child) {
      started.child.kill("SIGKILL");
    }

  }

}

fs.rmSync(workdir, { recursive: true, force: true });

if (failures.length > 0) {

  process.stdout.write("FAILED " + failures.length + "\n");

  failures.forEach((failure) => process.stdout.write("  - " + failure + "\n"));

  process.exit(1);

}

process.stdout.write("PASSED mihomo provider-only 路由检查\n");
