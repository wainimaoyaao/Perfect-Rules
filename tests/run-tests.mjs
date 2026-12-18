// Offline regression suite for Perfect-Rules.
//
// Everything here runs without network access: the two Clash "config
// script" files are executed in-process against a handful of synthetic
// subscriptions, and the static client configs are parsed and checked
// for references that point nowhere.
//
// Usage: node tests/run-tests.mjs

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";

import path from "node:path";
import os from "node:os";

import { fileURLToPath } from "node:url";

import { parseYaml } from "./yaml-lite.mjs";


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");


let passed = 0;

const failures = [];

let currentGroup = "";


function group(name) {
  currentGroup = name;
  process.stdout.write("\n" + name + "\n");
}


function test(name, fn) {

  try {

    fn();

    passed += 1;

    process.stdout.write("  ok   " + name + "\n");

  } catch (error) {

    failures.push(currentGroup + " → " + name + ": " + error.message);

    process.stdout.write("  FAIL " + name + "\n       " + error.message + "\n");

  }

}


function assert(condition, message) {

  if (!condition) {
    throw new Error(message);
  }

}


// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

const BUILTIN_TARGETS = new Set([
  "DIRECT",
  "REJECT",
  "REJECT-DROP",
  "PASS",
  "COMPATIBLE",
  "GLOBAL",
  // Shadowrocket built-in policies.
  "PROXY"
]);


function read(relativePath) {

  return fs.readFileSync(path.join(root, relativePath), "utf8");

}


// The account that actually publishes this repository. Every install and
// update URL must use it: this repo is a fork, and an address that points at
// the upstream owner never receives the fixes published here.

const CANONICAL_OWNER = "wainimaoyaao";


// The published URL patterns in this repo. Anything matching them must
// point at a file that exists in the checkout.

const REPO_URL_PATTERNS = [
  new RegExp("raw\\.githubusercontent\\.com/" + CANONICAL_OWNER + "/Perfect-Rules/main/(.+)$"),
  new RegExp("raw\\.githubusercontent\\.com/" + CANONICAL_OWNER + "/Perfect-Rules/refs/heads/main/(.+)$"),
  new RegExp("cdn\\.jsdelivr\\.net/gh/" + CANONICAL_OWNER + "/Perfect-Rules@main/(.+)$"),
  new RegExp("github\\.com/" + CANONICAL_OWNER + "/Perfect-Rules/raw/refs/heads/main/(.+)$")
];


// Text files that either carry published addresses or document them.
// Icons and binary assets are out of scope.

const PUBLISHED_EXTENSIONS = [".md", ".js", ".mjs", ".yaml", ".yml", ".conf", ".json"];


function publishedFiles() {

  const found = [];

  (function walk(dir) {

    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach((entry) => {

      const relative = dir === "" ? entry.name : dir + "/" + entry.name;

      if (entry.isDirectory()) {

        if (entry.name !== ".git" && entry.name !== "node_modules") {
          walk(relative);
        }

        return;

      }

      if (PUBLISHED_EXTENSIONS.some((extension) => entry.name.endsWith(extension))) {
        found.push(relative);
      }

    });

  })("");

  return found.sort();

}


function localPathFor(url) {

  for (const pattern of REPO_URL_PATTERNS) {

    const match = url.match(pattern);

    if (match) {
      return match[1];
    }

  }

  return null;

}


function loadScript(relativePath) {

  const source = read(relativePath);

  return function run(config) {

    // Fresh object per call so a run cannot mutate the fixture.
    const input = JSON.parse(JSON.stringify(config));

    const factory = new Function("config", source + "\n;return main(config);");

    return factory(input);

  };

}


function ruleTarget(rule) {

  const parts = String(rule).split(",");

  const type = parts[0];

  if (type === "RULE-SET") {
    return { provider: parts[1], target: parts[2] };
  }

  if (type === "MATCH") {
    return { target: parts[1] };
  }

  return { target: parts[2] };

}


// Structural checks shared by every generated Clash config.

function assertClashConfigValid(config, label) {

  assert(Array.isArray(config["proxy-groups"]), label + ": proxy-groups 不是数组");

  const groupNames = new Set();

  const duplicateGroups = [];

  config["proxy-groups"].forEach((groupEntry) => {

    assert(groupEntry && groupEntry.name, label + ": 存在没有 name 的代理组");

    if (groupNames.has(groupEntry.name)) {
      duplicateGroups.push(groupEntry.name);
    }

    groupNames.add(groupEntry.name);

  });

  assert(
    duplicateGroups.length === 0,
    label + ": 代理组重名 " + duplicateGroups.join(", ")
  );


  const proxyNames = new Set(
    (Array.isArray(config.proxies) ? config.proxies : []).map((proxy) => {
      return proxy && proxy.name;
    })
  );

  const providerNames = new Set(
    Object.keys(config["proxy-providers"] || {})
  );

  const ruleProviderNames = new Set(
    Object.keys(config["rule-providers"] || {})
  );


  function knownTarget(name) {

    return (
      !!name &&
      (
        BUILTIN_TARGETS.has(name) ||
        groupNames.has(name) ||
        proxyNames.has(name) ||
        providerNames.has(name)
      )
    );

  }


  const dangling = [];

  const empty = [];


  config["proxy-groups"].forEach((groupEntry) => {

    const members = groupEntry.proxies;

    const selfExpanding =
      groupEntry["include-all-proxies"] ||
      groupEntry["include-all"] ||
      Array.isArray(groupEntry.use);

    if (!Array.isArray(members)) {

      if (!selfExpanding) {
        empty.push(groupEntry.name);
      }

      return;

    }

    if (members.length === 0 && !selfExpanding) {
      empty.push(groupEntry.name);
    }

    members.forEach((member) => {

      if (!knownTarget(member)) {
        dangling.push(groupEntry.name + " → " + member);
      }

    });

  });


  assert(
    empty.length === 0,
    label + ": 代理组没有成员 " + empty.join(", ")
  );

  assert(
    dangling.length === 0,
    label + ": 代理组引用不存在 " + dangling.join("; ")
  );


  const ruleProblems = [];

  (config.rules || []).forEach((rule) => {

    if (typeof rule !== "string") {
      ruleProblems.push("非字符串规则");
      return;
    }

    const parsedRule = ruleTarget(rule);

    if (parsedRule.provider && !ruleProviderNames.has(parsedRule.provider)) {
      ruleProblems.push(
        "规则引用了未定义的 rule-provider: " + parsedRule.provider
      );
    }

    if (!knownTarget(parsedRule.target)) {
      ruleProblems.push("规则指向不存在的策略: " + rule);
    }

  });

  assert(ruleProblems.length === 0, label + ": " + ruleProblems.join("; "));


  // Same-repo rule provider files must exist locally.

  Object.keys(config["rule-providers"] || {}).forEach((name) => {

    const url = config["rule-providers"][name].url;

    assert(
      typeof url === "string" && url.startsWith("https://"),
      label + ": rule-provider " + name + " 没有 https url"
    );

    const localPath = localPathFor(url);

    if (localPath) {

      assert(
        fs.existsSync(path.join(root, localPath)),
        label + ": rule-provider " + name + " 指向不存在的文件 " + localPath
      );

    }

  });

}


// ----------------------------------------------------------------
// Fixtures
// ----------------------------------------------------------------

function inlineFixture() {

  return {

    proxies: [
      { name: "🇭🇰 香港01", type: "ss", server: "hk1.example.com", port: 443 },
      { name: "🇭🇰 香港02", type: "ss", server: "hk2.example.com", port: 443 },
      { name: "🇺🇸 美国01", type: "ss", server: "us1.example.com", port: 443 },
      { name: "🇺🇸 美国02", type: "ss", server: "us2.example.com", port: 443 },
      { name: "🇯🇵 日本01", type: "ss", server: "jp1.example.com", port: 443 },
      { name: "🇯🇵 日本02", type: "ss", server: "jp2.example.com", port: 443 }
    ],

    "proxy-groups": [
      {
        name: "节点选择",
        type: "select",
        proxies: [
          "🇭🇰 香港01",
          "🇭🇰 香港02",
          "🇺🇸 美国01",
          "🇺🇸 美国02",
          "🇯🇵 日本01",
          "🇯🇵 日本02"
        ]
      }
    ],

    rules: ["MATCH,节点选择"]

  };

}


function providerFixture() {

  return {

    "proxy-providers": {

      airport: {

        type: "http",

        url: "https://example.com/subscription?token=demo",

        path: "./providers/airport.yaml",

        interval: 3600,

        "health-check": { enable: true, url: "https://www.gstatic.com/generate_204" }

      }

    },

    rules: ["MATCH,DIRECT"]

  };

}


// A preserved parent ("机场自动测速") that points at a child group the
// script would otherwise drop.

function nestedFixture() {

  return {

    proxies: inlineFixture().proxies,

    "proxy-groups": [

      {
        name: "机场自动测速",
        type: "select",
        proxies: [
          "🇭🇰 香港01",
          "🇭🇰 香港02",
          "🇺🇸 美国01",
          "🇺🇸 美国02",
          "🇯🇵 日本01",
          "🇯🇵 日本02",
          "机场内部组"
        ]
      },

      {
        name: "机场内部组",
        type: "select",
        proxies: ["🇭🇰 香港01", "🇭🇰 香港02"]
      }

    ],

    rules: ["MATCH,机场自动测速"]

  };

}


// An airport selector that the script does not keep, but which it would
// otherwise pick as the 网络检测 target.

function droppedSelectorFixture() {

  const proxies = [
    { name: "🇭🇰 香港01", type: "ss", server: "hk1.example.com", port: 443 },
    { name: "🇭🇰 香港02", type: "ss", server: "hk2.example.com", port: 443 },
    { name: "🇭🇰 香港03", type: "ss", server: "hk3.example.com", port: 443 }
  ];

  return {

    proxies,

    "proxy-groups": [

      {
        name: "节点选择",
        type: "select",
        proxies: ["🇭🇰 香港01", "🇭🇰 香港02", "机场内部组"]
      },

      {
        name: "机场内部组",
        type: "select",
        proxies: ["🇭🇰 香港03"]
      }

    ],

    rules: ["MATCH,节点选择"]

  };

}


// Groups that must stay reachable without falling back to DIRECT.

const MUST_ROUTE_GROUPS = ["一键代理", "AI", "网络检测"];


function assertHasProxyPath(config, label, groupName) {

  const proxies = (config.proxies || []).map((proxy) => proxy && proxy.name).filter(Boolean);

  const providers = Object.keys(config["proxy-providers"] || {});

  const groups = new Map();

  (config["proxy-groups"] || []).forEach((group) => {
    if (group && group.name) {
      groups.set(group.name, group);
    }
  });

  const placeholder = [];

  // 只看得到「组里写了 include-all-proxies」是不够的：该字段只收顶层
  // proxies，provider 节点要 use / include-all-providers 才会进来。所以这里
  // 顺着成员一路走到真实节点或 provider，走不到就算不通。
  function reachesRealNode(name, depth) {

    if (!name || depth > 8) {
      return false;
    }

    const group = groups.get(name);

    if (!group) {

      if (BUILTIN_TARGETS.has(name)) {
        placeholder.push(name);

        return false;

      }

      return proxies.indexOf(name) !== -1;

    }

    if (Array.isArray(group.use) && group.use.some((provider) => providers.indexOf(provider) !== -1)) {
      return true;
    }

    if (group["include-all-providers"] === true && providers.length > 0) {
      return true;
    }

    if (group["include-all"] === true && (providers.length > 0 || proxies.length > 0)) {
      return true;
    }

    if (group["include-all-proxies"] === true && proxies.length > 0) {
      return true;
    }

    const members = Array.isArray(group.proxies) ? group.proxies : [];

    return members.some((member) => reachesRealNode(member, depth + 1));

  }

  const groupEntry = groups.get(groupName);

  assert(groupEntry, label + ": 缺少代理组 " + groupName);

  assert(
    reachesRealNode(groupName, 0),
    label + ": " + groupName + " 顺着成员走不到任何真实节点或 provider" +
      "（成员: " + (groupEntry.proxies || []).join(", ") + "；" +
      "use: " + JSON.stringify(groupEntry.use || []) + "；" +
      "provider 数: " + providers.length + "）。" +
      "内核在这种情况下会回退到 COMPATIBLE，而它是直连实现。"
  );

}


// ----------------------------------------------------------------
// Clash config scripts
// ----------------------------------------------------------------

const scripts = ["Clash/Clash_mi.js", "Clash/FlClash.js"];


scripts.forEach((scriptPath) => {

  const run = loadScript(scriptPath);

  const shortName = path.basename(scriptPath);


  group(shortName);


  test("inline proxies: 生成结构合法", () => {

    const output = run(inlineFixture());

    assertClashConfigValid(output, "inline");

    MUST_ROUTE_GROUPS.forEach((name) => {
      assertHasProxyPath(output, "inline", name);
    });

  });


  test("inline proxies: 地区组由节点名生成", () => {

    const output = run(inlineFixture());

    const names = output["proxy-groups"].map((entry) => entry.name);

    assert(
      names.some((name) => /香港/.test(name)),
      "缺少香港地区组: " + names.join(", ")
    );

  });


  test("provider only: 生成结构合法", () => {

    const output = run(providerFixture());

    assertClashConfigValid(output, "provider");

  });


  test("provider only: 默认/AI/网络检测 仍可代理", () => {

    const output = run(providerFixture());

    MUST_ROUTE_GROUPS.forEach((name) => {
      assertHasProxyPath(output, "provider", name);
    });

  });


  test("provider only: 组用 use 绑定 provider，而不是只写 include-all-proxies", () => {

    const output = run(providerFixture());

    const providerNames = Object.keys(providerFixture()["proxy-providers"]);

    // include-all-proxies 只覆盖顶层 proxies；纯 provider 订阅必须靠 use
    // （或 include-all-providers）才会真正拿到节点。
    const bindsProvider = output["proxy-groups"].some((groupEntry) => {

      return Array.isArray(groupEntry.use) && groupEntry.use.length > 0;

    });

    assert(bindsProvider, "没有任何组用 use 引入 proxy-providers，纯 provider 订阅会落到 COMPATIBLE（直连）");

    const namedCorrectly = output["proxy-groups"].some((groupEntry) => {

      return Array.isArray(groupEntry.use) && providerNames.every((name) => groupEntry.use.indexOf(name) !== -1);

    });

    assert(namedCorrectly, "use 里没有包含全部 provider：" + providerNames.join(", "));

  });


  test("mixed: 结构合法且可代理", () => {

    const mixed = inlineFixture();

    mixed["proxy-providers"] = providerFixture()["proxy-providers"];

    const output = run(mixed);

    assertClashConfigValid(output, "mixed");

    MUST_ROUTE_GROUPS.forEach((name) => {
      assertHasProxyPath(output, "mixed", name);
    });

  });


  test("nested: 保留父组引用的子组", () => {

    const output = run(nestedFixture());

    assertClashConfigValid(output, "nested");

    const names = output["proxy-groups"].map((entry) => entry.name);

    assert(
      names.indexOf("机场内部组") !== -1,
      "子组 机场内部组 被丢弃，父组产生悬空引用: " + names.join(", ")
    );

  });


  test("nested: 未被保留的机场选择器不会让网络检测悬空", () => {

    const output = run(droppedSelectorFixture());

    assertClashConfigValid(output, "dropped-selector");

    const networkTest = output["proxy-groups"].find((entry) => {
      return entry.name === "网络检测";
    });

    assert(networkTest, "缺少 网络检测 组");

    assert(
      Array.isArray(networkTest.proxies) && networkTest.proxies.length > 0,
      "网络检测 没有成员"
    );

  });


  test("empty: 明确报错而不是静默直连", () => {

    let message = null;

    try {

      run({ rules: ["MATCH,DIRECT"] });

    } catch (error) {

      message = error.message;

    }

    assert(message !== null, "空订阅没有报错");

    assert(
      /没有任何节点/.test(message),
      "报错内容不可操作: " + message
    );

  });

});


// ----------------------------------------------------------------
// FlClash single VPS
// ----------------------------------------------------------------

group("FlClash 单 VPS");
const singleVps = loadScript("Clash/FlClash_Single_VPS.js");
const regularFlClash = loadScript("Clash/FlClash.js");
const vpsNodes = [
  {name: "入口 A", type: "ss", server: "192.0.2.10", port: 443},
  {name: "入口 B", type: "ss", server: "192.0.2.10", port: 8443}
];
const vpsGroups = [
  {name: "负载均衡", type: "load-balance", strategy: "consistent-hashing", proxies: ["入口 A", "入口 B"]},
  {name: "自动选择", type: "url-test", proxies: ["入口 A", "入口 B"], url: "https://example.com/generate_204", interval: 120, tolerance: 30},
  {name: "🌍选择代理节点", type: "select", proxies: ["自动选择", "负载均衡", "DIRECT", "入口 A", "入口 B"]}
];

test("派生脚本与原版同步", () => {
  execFileSync(process.execPath, ["scripts/build-flclash-single-vps.mjs", "--check"], {cwd: root});
});

test("保留 DNS、规则集、匹配顺序和直连，仅合并出站", () => {
  const input = () => ({proxies: structuredClone(vpsNodes), "proxy-groups": structuredClone(vpsGroups)});
  const original = regularFlClash(input());
  const single = singleVps(input());
  for (const key of ["dns", "tun", "sniffer", "rule-providers", "proxies"]) {
    assert(JSON.stringify(original[key]) === JSON.stringify(single[key]), key + " 发生变化");
  }
  const kept = new Set(["DIRECT", "国内直连", "Apple", "Microsoft"]);
  const expected = original.rules.map((rule) => {
    const parts = rule.split(",");
    const policy = parts[0] === "MATCH" ? 1 : 2;
    if (!kept.has(parts[policy])) parts[policy] = "🌍选择代理节点";
    return parts.join(",");
  });
  assert(JSON.stringify(single.rules) === JSON.stringify(expected), "规则内容、顺序或出站不符");
  const groups = single["proxy-groups"];
  assert(groups.map(g => g.name).join(",") === "🌍选择代理节点,自动选择,负载均衡,Apple,Microsoft,国内直连", "常用组在前，且不得新建自建 VPS 组");
  assert(JSON.stringify(groups.slice(0, 3)) === JSON.stringify(vpsGroups.slice().reverse()), "订阅组成员及测速/均衡参数不得改写");
  assert(groups[5].proxies.join(",") === "DIRECT", "国内直连不可绕代理");
  assert(groups.slice(3, 5).every(g => g.proxies.join(",") === "🌍选择代理节点,国内直连"), "业务例外仍可选直连");
});

test("保留测速组的 provider 引用和 provider 参数", () => {
  const auto = {...vpsGroups[1], proxies: [], use: ["VPS 订阅"]};
  const providers = {"VPS 订阅": {type: "file", path: "./fixture.yaml", "health-check": {enable: true, url: auto.url, interval: 120}}};
  for (const name of ["选择代理", "选择节点"]) {
    const selector = {name, type: "select", proxies: ["自动选择"]};
    const result = singleVps({"proxy-groups": [structuredClone(auto), selector], "proxy-providers": structuredClone(providers)});
    assert(JSON.stringify(result["proxy-groups"][1]) === JSON.stringify(auto), "测速组不得改写 provider 引用");
    assert(result.rules.includes("MATCH," + name), "兜底规则须引用订阅实际组名");
    assert(JSON.stringify(result["proxy-providers"]) === JSON.stringify(providers), "不得改写 provider 参数");
  }
});

test("缺失兼容选择组、缺失有效测速组或策略重名时明确报错", () => {
  for (const groups of [[], [vpsGroups[1]], [vpsGroups[1], {...vpsGroups[2], proxies: ["DIRECT"]}], [{...vpsGroups[1], type: "fallback"}, vpsGroups[2]], [...vpsGroups, vpsGroups[1]], [...vpsGroups, {name: "国内直连"}]]) {
    let rejected = false;
    try { singleVps({proxies: vpsNodes, "proxy-groups": groups}); } catch (error) { rejected = /单 VPS/.test(error.message); }
    assert(rejected, "不兼容的订阅分组没有被拒绝");
  }
});

// ----------------------------------------------------------------
// Shadowrocket configs
// ----------------------------------------------------------------

const shadowrocketFiles = [
  "Shadowrocket/perfect_rules.conf",
  "Shadowrocket/ver_02.conf",
  "Shadowrocket/ver_02_clean.conf"
];


function parseShadowrocket(text) {

  const policies = {};

  const rules = [];

  let section = "";

  text.split(/\r?\n/).forEach((rawLine) => {

    const line = rawLine.trim();

    if (line === "" || line.startsWith("#") || line.startsWith(";")) {
      return;
    }

    const header = line.match(/^\[(.+)\]$/);

    if (header) {
      section = header[1];
      return;
    }

    if (section === "Proxy Group") {

      const match = line.match(/^([^=]+?)\s*=\s*(.+)$/);

      if (!match) {
        return;
      }

      const parts = match[2].split(",").map((part) => part.trim());

      policies[match[1].trim()] = {
        type: parts[0],
        members: parts
          .slice(1)
          .filter((part) => part !== "" && part.indexOf("=") === -1)
          .map((part) => part.replace(/^policy-.*$/, "PROXY"))
      };

      return;

    }

    if (section === "Rule") {

      rules.push(line);

    }

  });


  return { policies, rules };

}


const SROCKET_URL = "https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Shadowrocket/perfect_rules.conf";


group("Shadowrocket");


shadowrocketFiles.forEach((file) => {

  test(path.basename(file) + ": 规则策略均已定义", () => {

    const parsed = parseShadowrocket(read(file));

    const dangling = [];

    parsed.rules.forEach((rule) => {

      const parts = rule.split(",").map((part) => part.trim());

      const target = parts[0] === "FINAL" ? parts[1] : parts[parts.length - 1];

      if (!target) {
        dangling.push(rule + " (缺少策略)");
        return;
      }

      const known =
        BUILTIN_TARGETS.has(target) ||
        Object.prototype.hasOwnProperty.call(parsed.policies, target);

      if (!known) {
        dangling.push(rule + " → " + target);
      }

    });

    assert(dangling.length === 0, "未定义策略: " + dangling.join("; "));

  });


  test(path.basename(file) + ": GitHub 规则先于 Amazon", () => {

    const lines = read(file).split(/\r?\n/);

    const githubIndex = lines.findIndex((line) => {
      return /\/GitHub\.list,/.test(line);
    });

    const amazonIndex = lines.findIndex((line) => {
      return /\/Amazon\.list,/.test(line);
    });

    assert(githubIndex !== -1, "缺少 GitHub 规则");

    assert(amazonIndex !== -1, "缺少 Amazon 规则");

    assert(
      githubIndex < amazonIndex,
      "GitHub 规则(" + githubIndex + ")必须排在 Amazon(" + amazonIndex + ")之前"
    );

  });


  test(path.basename(file) + ": 同仓库规则文件存在", () => {

    const missing = [];

    const text = read(file);

    const matches = text.match(/https:\/\/[^\s,]+/g) || [];

    matches.forEach((url) => {

      const localPath = localPathFor(url);

      if (localPath && !fs.existsSync(path.join(root, localPath))) {
        missing.push(localPath);
      }

    });

    assert(missing.length === 0, "引用不存在的文件: " + missing.join(", "));

  });

});


test("迁移规则引用固定上游，保持原有策略与匹配顺序", () => {
  const rules = parseShadowrocket(read("Shadowrocket/perfect_rules.conf")).rules;
  const appRules = [
    ["ai", "AI", true], ["YouTube", "YouTube"], ["Netflix", "Netflix"], ["Disney", "Disney+"],
    ["Max", "Max", true], ["Spotify", "Spotify"], ["Telegram", "Telegram"], ["PayPal", "PayPal"],
    ["Twitter", "Twitter"], ["Facebook", "Facebook"], ["GitHub", "GitHub"], ["Amazon", "Amazon"],
    ["Microsoft", "微软服务"], ["Google", "谷歌服务"], ["Apple", "苹果服务", true],
    ["BiliBili", "哔哩哔哩"], ["TikTok", "TikTok"], ["game", "游戏平台", true]
  ];
  const pinned = /^https:\/\/raw\.githubusercontent\.com\/blackmatrix7\/ios_rule_script\/[a-f0-9]{40}\/rule\/Shadowrocket\//;
  assert(rules[16] === "RULE-SET,https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/a75313d36b049b8aca5b26beffafb1b0ec8c564d/rule/Shadowrocket/TikTok/TikTok.list,TikTok", "TikTok 不得升级到会引入 CapCut 规则的快照");
  appRules.forEach(([name, policy, local], i) => {
    const [type, url, target] = (rules[i] || "").split(",");
    const expected = local
      ? url === "https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Shadowrocket/rules/" + name + ".list"
      : pinned.test(url) && url.replace(pinned, "") === name + "/" + name + ".list";
    assert(type === "RULE-SET" && expected && target === policy, "规则引用、顺序或策略变化：" + name);
  });
});

test("perfect_rules.conf: update-url 指向自身", () => {

  const text = read("Shadowrocket/perfect_rules.conf");

  assert(
    text.indexOf("update-url = " + SROCKET_URL) !== -1,
    "update-url 未指向 Shadowrocket/perfect_rules.conf"
  );

});


test("ver_02_clean.conf: update-url 指向自身", () => {

  const text = read("Shadowrocket/ver_02_clean.conf");

  assert(
    text.indexOf("update-url = " + SROCKET_URL) !== -1,
    "update-url 未指向 Shadowrocket/perfect_rules.conf"
  );

});


// ----------------------------------------------------------------
// Clash merge override
// ----------------------------------------------------------------

group("Clash_merge.yaml");


const mergeText = read("Clash/Clash_merge.yaml");

const merge = parseYaml(mergeText);


test("YAML 可解析且关键段落齐全", () => {

  assert(merge && typeof merge === "object", "YAML 解析失败");

  ["proxy-groups", "rules", "rule-providers", "dns"].forEach((key) => {
    assert(key in merge, "缺少段落 " + key);
  });

});


test("规则引用的 rule-provider 与策略均已定义", () => {

  const groupNames = new Set((merge["proxy-groups"] || []).map((entry) => {
    return entry.name;
  }));

  const ruleProviderNames = new Set(Object.keys(merge["rule-providers"] || {}));

  const problems = [];

  (merge.rules || []).forEach((rule) => {

    const parsedRule = ruleTarget(rule);

    if (parsedRule.provider && !ruleProviderNames.has(parsedRule.provider)) {
      problems.push("未定义 rule-provider " + parsedRule.provider);
    }

    const target = parsedRule.target;

    const known =
      BUILTIN_TARGETS.has(target) ||
      groupNames.has(target);

    if (!known) {
      problems.push("未定义策略 " + target + "（规则 " + rule + "）");
    }

  });

  assert(problems.length === 0, problems.join("; "));

});


test("代理组成员均已定义", () => {

  const groupNames = new Set((merge["proxy-groups"] || []).map((entry) => {
    return entry.name;
  }));

  const problems = [];

  (merge["proxy-groups"] || []).forEach((groupEntry) => {

    if (!Array.isArray(groupEntry.proxies)) {
      return;
    }

    groupEntry.proxies.forEach((member) => {

      const known =
        BUILTIN_TARGETS.has(member) ||
        groupNames.has(member);

      if (!known) {
        problems.push(groupEntry.name + " → " + member);
      }

    });

  });

  assert(problems.length === 0, "成员未定义: " + problems.join("; "));

});


test("rule-provider 同仓库文件存在", () => {

  const missing = [];

  Object.keys(merge["rule-providers"] || {}).forEach((name) => {

    const url = merge["rule-providers"][name].url;

    const localPath = localPathFor(url);

    if (localPath && !fs.existsSync(path.join(root, localPath))) {
      missing.push(localPath);
    }

  });

  assert(missing.length === 0, "引用不存在的文件: " + missing.join(", "));

});


test("兼容 proxy-providers（include-all-proxies）", () => {

  const expands = (merge["proxy-groups"] || []).some((groupEntry) => {

    return groupEntry["include-all-proxies"] === "true" ||
      groupEntry["include-all-proxies"] === true;

  });

  assert(expands, "没有任何组启用 include-all-proxies");

});


// ----------------------------------------------------------------
// V2rayN
// ----------------------------------------------------------------

group("V2rayN.json");


test("JSON 可解析且规则结构合法", () => {

  const parsed = JSON.parse(read("V2rayN.json"));

  assert(Array.isArray(parsed), "顶层应为规则数组");

  assert(parsed.length > 0, "规则为空");

  const outboundTags = new Set(["proxy", "direct", "block"]);

  parsed.forEach((rule, index) => {

    assert(
      rule && typeof rule === "object",
      "第 " + index + " 条规则不是对象"
    );

    assert(
      outboundTags.has(rule.outboundTag),
      "第 " + index + " 条规则 outboundTag 非法: " + JSON.stringify(rule.outboundTag)
    );

    const hasMatcher =
      rule.port !== undefined ||
      rule.network !== undefined ||
      Array.isArray(rule.domain) ||
      Array.isArray(rule.ip);

    assert(hasMatcher, "第 " + index + " 条规则没有任何匹配条件");

  });

  const catchAll = parsed.some((rule) => {

    return rule && /^0-65535$/.test(String(rule.port));

  });

  assert(catchAll, "缺少兜底规则（port 0-65535）");

});


// ----------------------------------------------------------------
// Repo-wide rule file checks
// ----------------------------------------------------------------

group("规则文件");


test("Clash 规则文件均为 payload 列表", () => {

  const dir = path.join(root, "Clash/rules");

  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".yaml"));

  assert(files.length > 0, "Clash/rules 下没有规则文件");

  files.forEach((name) => {

    const parsed = parseYaml(fs.readFileSync(path.join(dir, name), "utf8"));

    assert(
      parsed && Array.isArray(parsed.payload),
      name + ": 缺少 payload 列表"
    );

    assert(parsed.payload.length > 0, name + ": payload 为空");

    parsed.payload.forEach((entry) => {

      assert(
        typeof entry === "string" && entry.split(",").length >= 2,
        name + ": 非法条目 " + JSON.stringify(entry)
      );

    });

  });

});


test("Shadowrocket 规则文件均为 TYPE,VALUE 行", () => {

  const dir = path.join(root, "Shadowrocket/rules");

  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".list"));

  assert(files.length > 0, "Shadowrocket/rules 下没有规则文件");

  files.forEach((name) => {

    const lines = fs.readFileSync(path.join(dir, name), "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));

    assert(lines.length > 0, name + ": 文件为空");

    lines.forEach((line) => {

      assert(
        line.split(",").length >= 2,
        name + ": 非法条目 " + line
      );

    });

  });

});


// ----------------------------------------------------------------
// PR2: DNS 行为、规则集格式与文档一致性
// ----------------------------------------------------------------

group("DNS");

scripts.forEach((scriptPath) => {

  const run = loadScript(scriptPath);

  const shortName = path.basename(scriptPath);

  test(shortName + ": nameserver-policy 使用 geosite: 前缀", () => {

    const output = run(inlineFixture());

    const policy = (output.dns || {})["nameserver-policy"] || {};

    const keys = Object.keys(policy);

    assert(
      keys.indexOf("geosite:geolocation-!cn") !== -1,
      "缺少 geosite:geolocation-!cn 分支: " + keys.join(", ")
    );

    // 裸写 "geolocation-!cn" 会被 mihomo 当成一个普通域名，永远匹配不上，
    // 海外分支等于没配。
    assert(
      keys.indexOf("geolocation-!cn") === -1,
      "nameserver-policy 的键缺少 geosite: 前缀: " + keys.join(", ")
    );

    assert(
      keys.indexOf("geosite:cn") !== -1 && keys.indexOf("geosite:private") !== -1,
      "缺少国内/内网 DNS 分支: " + keys.join(", ")
    );

  });

  test(shortName + ": fake-ip-range 不落在 TUN 排除的私有网段内", () => {

    const output = run(inlineFixture());

    const range = ((output.dns || {})["fake-ip-range"]) || "";

    assert(
      range === "198.18.0.1/16",
      "fake-ip-range 应为 198.18.0.1/16（当前 " + range +
      "）；172.16.0.0/12 被 FlClash 绕过私有路由地址时排除出 TUN，fake-IP 落在其中会导致连接超时"
    );

  });

});

test("Clash_merge.yaml: DNS 仅监听本机", () => {

  const dns = merge["dns"] || {};

  assert(
    dns["listen"] === "127.0.0.1:1053",
    "dns.listen 应为 127.0.0.1:1053（当前 " + dns["listen"] + "），监听 0.0.0.0 会向局域网开放递归解析"
  );

  assert(dns["enhanced-mode"] === "fake-ip", "DNS 未启用 fake-ip");

  assert(dns["fake-ip-range"] === "198.18.0.1/16", "fake-ip-range 变更，请同步 README");

});

group("Shadowrocket 规则集格式");

shadowrocketFiles.forEach((relativePath) => {

  const shortName = path.basename(relativePath);

  const text = read(relativePath);

  test(shortName + ": 不使用 QuantumultX 格式规则集", () => {

    const offenders = text
      .split(/\r?\n/)
      .filter((line) => line.indexOf("/QuantumultX/") !== -1);

    assert(
      offenders.length === 0,
      "仍引用 QuantumultX 规则集（Shadowrocket 不认 HOST/HOST-SUFFIX）: " + offenders.join(" | ")
    );

  });

  test(shortName + ": WeChat / China 使用 Shadowrocket 规则集", () => {

    ["WeChat", "China"].forEach((name) => {

      assert(
        text.indexOf("/rule/Shadowrocket/" + name + "/" + name + ".list") !== -1,
        name + " 未指向 Shadowrocket 格式规则集"
      );

    });

  });

  test(shortName + ": Max 分组被规则命中", () => {

    assert(
      text.indexOf("/Shadowrocket/rules/Max.list,Max") !== -1,
      "Max 分组没有被任何规则引用（空分组）"
    );

  });

  test(shortName + ": 微软服务先于游戏平台（bethesda.net 归属）", () => {

    const microsoftIndex = text.indexOf("/Microsoft.list,");
    const gameIndex = text.indexOf("/Shadowrocket/rules/game.list");

    assert(microsoftIndex !== -1 && gameIndex !== -1, "缺少 Microsoft.list 或 game.list 规则");

    assert(
      microsoftIndex < gameIndex,
      "Microsoft.list 已不在 game.list 之前：bethesda.net 会落到「游戏平台」。" +
        "如果这是有意的优先级调整，请同步更新 README 的「微软服务先于游戏平台」说明。"
    );

  });

});

test("Shadowrocket/rules/Max.list: 条目格式合法", () => {

  const lines = read("Shadowrocket/rules/Max.list")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));

  assert(lines.length > 0, "Max.list 为空");

  lines.forEach((line) => {

    assert(
      /^(DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|USER-AGENT|IP-CIDR6?|IP-ASN|GEOIP|RULE-SET|FINAL),/.test(line) === true ||
        /^FINAL$/.test(line) === true,
      "Max.list 含非法条目: " + line
    );

  });

});

group("文档");

test("README: 记录客户端验证状态与 DNS 说明", () => {

  const text = read("README.md");

  [
    "客户端验证记录",
    "使用前置条件",
    "127.0.0.1:1053",
    "geosite",
    "微软服务",
    "QuantumultX"
  ].forEach((token) => {

    assert(text.indexOf(token) !== -1, "README 缺少说明: " + token);

  });

});

// ----------------------------------------------------------------
// PR3: 公共规则清单（三份 Clash 配置的一致性来源）
// ----------------------------------------------------------------

group("规则清单");

const manifest = JSON.parse(read("Clash/rules-manifest.json"));

const manifestFiles = Object.keys(manifest["ruleFiles"] || {});

test("清单覆盖 Clash/rules 下全部规则文件", () => {

  const onDisk = fs
    .readdirSync(path.join(root, "Clash/rules"))
    .filter((name) => name.endsWith(".yaml") || name.endsWith(".yml"))
    .sort();

  const missing = onDisk.filter((name) => manifestFiles.indexOf(name) === -1);
  const extra = manifestFiles.filter((name) => onDisk.indexOf(name) === -1);

  assert(missing.length === 0, "规则文件未登记到清单: " + missing.join(", "));
  assert(extra.length === 0, "清单登记了不存在的规则文件: " + extra.join(", "));

});

test("清单中的规则文件都被至少一个客户端引用或标记为保留", () => {

  manifestFiles.forEach((name) => {

    const entry = manifest["ruleFiles"][name];
    const clients = Object.keys(entry).filter((key) => key !== "reserved" && key !== "reservedReason");

    assert(
      clients.length > 0 || entry["reserved"] === true,
      name + " 没有任何客户端引用，也没有标记 reserved"
    );

    if (entry["reserved"] === true) {
      assert(
        typeof entry["reservedReason"] === "string" && entry["reservedReason"] !== "",
        name + " 标记为 reserved 但没有写原因"
      );
    }

  });

});

Object.keys(manifest["clients"] || {}).forEach((clientId) => {

  const client = manifest["clients"][clientId];
  const configText = read(client["config"]);

  test(clientId + ": 规则清单与配置一致", () => {

    manifestFiles.forEach((name) => {

      const providerName = manifest["ruleFiles"][name][clientId];

      if (!providerName) {
        assert(
          configText.indexOf("/Clash/rules/" + name) === -1 &&
            configText.indexOf('createRuleProvider("' + name + '")') === -1,
          clientId + " 引用了清单里未登记的规则文件 " + name
        );
        return;
      }

      assert(
        configText.indexOf("/Clash/rules/" + name) !== -1 ||
          configText.indexOf('createRuleProvider("' + name + '")') !== -1,
        clientId + " 缺少规则文件 " + name + " 的 provider 声明"
      );

      assert(
        configText.indexOf("RULE-SET," + providerName + ",") !== -1,
        clientId + " 声明了 provider " + providerName + " 但没有任何规则命中"
      );

    });

    assert(
      configText.indexOf(client["providerBase"]) !== -1,
      clientId + " 的 providerBase 与清单不一致（应为 " + client["providerBase"] + "）"
    );

  });

});

// ----------------------------------------------------------------
// PR3: 发布形态（固定版本 / 别名）与第三方依赖记录
// ----------------------------------------------------------------

group("发布形态");

test("Shadowrocket 兼容别名与正文逐字节一致", () => {

  const canonical = read("Shadowrocket/perfect_rules.conf");

  ["Shadowrocket/ver_02.conf", "Shadowrocket/ver_02_clean.conf"].forEach((relativePath) => {

    assert(
      read(relativePath) === canonical,
      relativePath + " 与 Shadowrocket/perfect_rules.conf 不一致；" +
        "别名由 node scripts/sync-shadowrocket.mjs 生成，请改正文后重新同步"
    );

  });

});

test("docs/RELEASING.md: 覆盖固定地址、发布与回滚", () => {

  const text = read("docs/RELEASING.md");

  [
    "固定的",
    "scripts/pinned-urls.mjs",
    "--ref",
    "回滚",
    "GPL-2.0",
    "tag"
  ].forEach((token) => {

    assert(text.indexOf(token) !== -1, "发布文档缺少: " + token);

  });

});

test("scripts/pinned-urls.mjs 生成固定地址", () => {

  const output = execFileSync(process.execPath, ["scripts/pinned-urls.mjs", "v0.0.0-test"], {
    cwd: root,
    encoding: "utf8"
  });

  [
    "Clash/Clash_mi.js",
    "Clash/FlClash.js",
    "Clash/Clash_merge.yaml",
    "Shadowrocket/perfect_rules.conf",
    "V2rayN.json"
  ].forEach((file) => {

    assert(
      output.indexOf("/v0.0.0-test/" + file) !== -1,
      "固定地址清单缺少 " + file
    );

  });

  assert(
    output.indexOf("@v0.0.0-test/") !== -1,
    "固定地址清单缺少 jsDelivr 形态"
  );

});

group("第三方记录");

test("配置里引用的外部域名都已记录在 THIRD-PARTY.md", () => {

  const doc = read("THIRD-PARTY.md");

  const configFiles = [
    "Shadowrocket/perfect_rules.conf",
    "Clash/Clash_mi.js",
    "Clash/FlClash.js",
    "Clash/Clash_merge.yaml",
    "V2rayN.json"
  ];

  const hosts = new Set();

  configFiles.forEach((relativePath) => {

    const text = read(relativePath);

    (text.match(/https?:\/\/[^"'\s,)]+/g) || []).forEach((url) => {

      const match = url.match(/^https?:\/\/([^/]+)/);

      if (match) {
        hosts.add(match[1]);
      }

    });

  });

  const missing = [...hosts].filter((host) => doc.indexOf(host) === -1);

  assert(
    missing.length === 0,
    "以下外部依赖没有写进 THIRD-PARTY.md: " + missing.join(", ")
  );

});

test("THIRD-PARTY.md: 记录上游来源与许可证", () => {

  const text = read("THIRD-PARTY.md");

  [
    "ios_rule_script",
    "GPL-2.0",
    "图标",
    "LICENSE"
  ].forEach((token) => {

    assert(text.indexOf(token) !== -1, "第三方说明缺少: " + token);

  });

});

// Shadowrocket 认得的规则类型。QuantumultX 的 HOST/HOST-SUFFIX/HOST-KEYWORD/
// HOST-WILDCARD/IP6-CIDR 在这里一条都不生效，整行会被静默忽略。
const SHADOWROCKET_RULE_TYPES = [
  "DOMAIN",
  "DOMAIN-SUFFIX",
  "DOMAIN-KEYWORD",
  "IP-CIDR",
  "IP-CIDR6",
  "IP-ASN",
  "USER-AGENT",
  "URL-REGEX",
  "GEOIP",
  "PROCESS-NAME"
];


test("Shadowrocket 规则只用同平台支持的规则类型", () => {

  const dir = path.join(root, "Shadowrocket/rules");

  const offenders = [];

  fs.readdirSync(dir).filter((name) => name.endsWith(".list")).forEach((name) => {

    read("Shadowrocket/rules/" + name).split(/\r?\n/).forEach((raw, index) => {

      const line = raw.trim();

      if (line === "" || line.startsWith("#")) {
        return;
      }

      const parts = line.split(",").map((part) => part.trim());

      if (SHADOWROCKET_RULE_TYPES.indexOf(parts[0]) === -1) {
        offenders.push(name + ":" + (index + 1) + " 类型 " + parts[0] + " 在 Shadowrocket 不生效 → " + line);

        return;

      }

      // 第三列只能是 no-resolve；写成策略名（QuantumultX 风格）同样无效
      if (parts.length >= 3 && parts[2] !== "no-resolve") {
        offenders.push(name + ":" + (index + 1) + " 第三列只能是 no-resolve → " + line);
      }

    });

  });

  assert(
    offenders.length === 0,
    "以下条目在 Shadowrocket 里不会生效：" + offenders.slice(0, 8).join("; ")
  );

});


// ----------------------------------------------------------------
// 固定版本产物：入口之外的依赖也必须固定
// ----------------------------------------------------------------

const releaseSources = ["Clash/Clash_mi.js", "Clash/FlClash.js", "Clash/Clash_merge.yaml", "Shadowrocket/perfect_rules.conf"];
const releaseTag = "v0.0.0-test";

function withReleaseFixture(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "perfect-rules-release-"));
  try {
    for (const file of [...releaseSources, "scripts/build-pinned.mjs", "tests/check-urls.mjs"]) {
      const dest = path.join(dir, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(root, file), dest);
    }
    const git = (...args) => execFileSync("git", args, { cwd: dir, stdio: "ignore" });
    git("init", "-q");
    git("add", ".");
    git("-c", "user.name=Release Test", "-c", "user.email=release@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "release fixture");
    git("tag", releaseTag);
    const run = (...args) => spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
    fn({ dir, run });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("发布生成只读 tag，固定全部 Shadowrocket 规则并打印附件清单", () => {
  withReleaseFixture(({ dir, run }) => {
    const file = path.join(dir, "Clash/FlClash.js");
    const source = fs.readFileSync(file, "utf8");
    fs.appendFileSync(file, "\n// worktree-only sentinel\n");
    const build = run("scripts/build-pinned.mjs", releaseTag);
    assert(build.status === 0, build.stderr);
    const out = path.join(dir, "dist", releaseTag);
    const base = "https://github.com/wainimaoyaao/Perfect-Rules/releases/download/" + releaseTag + "/";
    for (const file of releaseSources) {
      const name = path.basename(file);
      assert(build.stdout.includes("[" + name + "](" + base + name + ")"), "缺少附件下载链接：" + name);
      assert(!/@main|\/main\//.test(fs.readFileSync(path.join(out, name), "utf8")), "产物仍引用 main：" + name);
    }
    const raw = "https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/";
    const expected = source.replaceAll(raw + "main/", raw + "refs/tags/" + releaseTag + "/");
    assert(expected !== source, "测试源必须包含滚动地址");
    assert(fs.readFileSync(path.join(out, "FlClash.js"), "utf8") === expected, "生成结果与预期固定快照不一致");
    const conf = fs.readFileSync(path.join(out, "perfect_rules.conf"), "utf8");
    assert(conf.includes("update-url = " + base + "perfect_rules.conf"), "自更新没有指回附件");
    const upstream = Array.from(conf.matchAll(/^RULE-SET,https:\/\/raw\.githubusercontent\.com\/blackmatrix7\/ios_rule_script\/([^/]+)\//gm), (match) => match[1]);
    assert(upstream.length === 23 && upstream.every((ref) => /^[0-9a-f]{40}$/.test(ref)), "23 个上游规则必须引用完整 commit SHA");
    const missing = run("scripts/build-pinned.mjs", "v0.0.0-missing");
    assert(missing.status === 1 && !fs.existsSync(path.join(dir, "dist/v0.0.0-missing")), "缺少 tag 不得生成可发布的产物");
    const preview = run("scripts/build-pinned.mjs", "--preview", "v0.0.0-missing");
    assert(preview.status === 0 && fs.existsSync(path.join(dir, "dist/preview/v0.0.0-missing/perfect_rules.conf")), "预览应与正式产物分开");
  });
});

function mockReleaseFetch() {
  const { readFileSync } = require("node:fs");
  const { createHash } = require("node:crypto");
  const tag = process.argv[3];
  const output = "dist/" + tag + "/";
  const names = ["Clash_mi.js", "FlClash.js", "Clash_merge.yaml", "perfect_rules.conf"];
  const scenario = process.argv.pop();
  const contents = new Map(names.map((name) => [name, readFileSync(output + name)]));
  if (scenario === "wrong-format") contents.set(names[0], Buffer.from("not a configuration: " + tag));
  if (scenario === "wrong-update") contents.set(names[3], Buffer.from(contents.get(names[3]).toString().replace(/^update-url.*$/m, "update-url = https://example.invalid/")));
  const assets = names.filter((name) => scenario !== "deleted" || name !== names[3]).map((name) => ({
    name, state: "uploaded", size: contents.get(name).length,
    digest: "sha256:" + createHash("sha256").update(contents.get(name)).digest("hex")
  }));
  if (scenario === "byte-different") {
    // BOM would be stripped by response.text(); byte comparison must still fail.
    contents.set(names[0], Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), contents.get(names[0])]));
    assets[0].size = contents.get(names[0]).length;
    assets[0].digest = undefined;
  }
  if (scenario === "bad-digest") assets[0].digest = "sha256:" + "0".repeat(64);
  if (scenario === "missing-local" || scenario === "links-only") require("node:fs").unlinkSync(output + names[3]);
  globalThis.fetch = async (url) => {
    if (scenario === "missing-local") throw new Error("must not access network with missing local artifact");
    if (url.startsWith("https://api.github.com/")) return Response.json({ tag_name: tag, draft: false, assets });
    const name = url.split("/").pop();
    if (scenario === "deleted" && name === names[3]) throw new Error("missing asset must not be downloaded");
    return new Response(contents.get(name));
  };
  import("./tests/check-urls.mjs");
}

test("Release 验收缺文件、缓存假阳性、错误内容或不同字节时失败", () => {
  withReleaseFixture(({ dir, run }) => {
    const build = run("scripts/build-pinned.mjs", releaseTag);
    assert(build.status === 0, build.stderr);
    const scenarios = [
      ["pass", "--release", 0, "4/4"],
      ["deleted", "--release", 1, "缺少已上传的附件"],
      ["wrong-format", "--release-links", 1, "预期配置"],
      ["wrong-update", "--release-links", 1, "指回该附件"],
      ["bad-digest", "--release-links", 1, "附件摘要不一致"],
      ["byte-different", "--release", 1, "不逐字节一致"],
      ["missing-local", "--release", 1, "无法读取"],
      ["links-only", "--release-links", 0, "仅检查附件可用性"]
    ];
    for (const [scenario, mode, status, message] of scenarios) {
      const local = path.join(dir, "dist", releaseTag, "perfect_rules.conf");
      const saved = fs.readFileSync(local);
      const result = run("--eval", "(" + mockReleaseFetch.toString() + ")()", "--", "tests/check-urls.mjs", mode, releaseTag, scenario);
      fs.writeFileSync(local, saved);
      assert(result.status === status && (result.stdout + result.stderr).includes(message), scenario + ": " + result.stdout + result.stderr);
      assert(!/must not (?:access|be downloaded)/.test(result.stderr), result.stderr);
    }
  });
});

test("发布文档区分「只固定入口」与「整套固定」", () => {

  const doc = fs.readFileSync(path.join(root, "docs/RELEASING.md"), "utf8");

  ["build-pinned", "releases/download", "只固定入口", "整套", "check-urls.mjs --release"].forEach((needle) => {
    assert(
      doc.indexOf(needle) !== -1,
      "docs/RELEASING.md 缺少说明：" + needle + "（回滚时容易误以为切回旧 tag 就恢复了当时的规则）"
    );
  });

});


// ----------------------------------------------------------------
// Summary
// ----------------------------------------------------------------

process.stdout.write("\n");

if (failures.length > 0) {

  process.stdout.write("FAILED " + failures.length + " / " + (passed + failures.length) + "\n");

  failures.forEach((failure) => {
    process.stdout.write("  - " + failure + "\n");
  });

  process.exit(1);

}

process.stdout.write("PASSED " + passed + " tests\n");
