# **Perfect Rules**

> 客户端请使用下方指向本 fork `main` 的 GitHub Raw 地址。已导入旧地址的设备需要换一次 URL；通过复制粘贴导入的配置仍需手动更新。维护时只需推送到 `main`，不需要打 tag 或创建 Release；刷新时间由客户端设置决定。不要将个人节点或订阅链接提交到仓库。
## ✈️推荐机场
[点击：九云机场8折优惠](https://n0de.jiuyyq.com)
专属优惠码：TowpY74S
- 高性能海外机场，海外团队，无跑路风险
- 集群负载均衡设计，高速专线，极低延迟，无视晚高峰，4K 秒开
- ⭐19.9元 500G，中秋限时优惠⭐
- ⭐29.9元1000G，中秋显示优惠⭐
- 优惠套餐每月仅需 6 元，150G 流量，年付 8 折
- 解锁流媒体及 ChatGPT

**阿尔忒弥斯实验室维护的代理分流配置方案。**

## **🚀 快速开始**

如果你是第一次使用 Perfect Rules，建议按照以下顺序选择：

**① Clash Mi → ② Clash / Mihomo → ③ V2rayN**

| **支持客户端** | **版本** | **客户端** | **功能**              | **配置文件**                                              | **使用方式**             | **教程视频**                 |
| -------------- | -------- | ---------- | --------------------- | --------------------------------------------------------- | ------------------------ | ---------------------------- |
| Shadowrocket   | 3.0      | 苹果端     | 完美分流/DNS防泄露    | [`perfect_rules.conf`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Shadowrocket/perfect_rules.conf) | 一键导入                 | https://youtu.be/zppJJyy6BYo |
| FlClash        | 3.0      | 全平台     | 完美分流/DNS防泄露    | [`FlClash.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash.js)                        | 一键导入                 | https://youtu.be/7RXy43TpjTs |
| **Clash Mi**   | 3.0      | 全平台     | 完美分流 / DNS 防泄漏 | [`Clash_mi.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_mi.js)                      | 一键导入                 | https://youtu.be/jmJiyDSmZE0 |
| Clash / Mihomo | 3.0      | PC         | 完美分流 / DNS 防泄漏 | [`Clash_merge.yaml`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_merge.yaml)            | 复制粘贴（见下方）       | https://youtu.be/2A2SdHP_NKA |
| V2rayN         | 2.0      | PC         | 完美分流              | [`V2rayN.json`](./V2rayN.json)                            | 下载文件后配置（见下方） | https://youtu.be/eaTmKWPyVG4 |

**推荐：** 如果你希望在**不同设备上使用统一的**分流规则，并同时解决 DNS 泄漏问题，可以优先选择 **Clash Mi 3.0**。

------

## Shadowrocket 3.0 ：完美分流 + DNS防泄漏 ——一键配置

macOS和iOS端的Shadowrocket可以使用项目提供的[`perfect_rules.conf`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Shadowrocket/perfect_rules.conf)，一键导入即可使用。

#### **远程配置地址**

**GitHub Raw：**

```text
https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Shadowrocket/perfect_rules.conf
```

#### **使用前置条件**

1. **必须以「配置」模式使用**：Shadowrocket 的「全局路由」保持在「配置」，「代理」由配置里的 `[Rule]` 决定；切到「代理」或「直连」会绕过整套分流。
2. **节点来自你自己的订阅**：本配置的 `[Proxy]` 是空的，导入后请在 Shadowrocket 首页添加机场订阅，分组里的 `PROXY` 会指向你当前选中的节点。
3. **规则集为远程文件**：首次启用需要联网拉取规则，之后按本地缓存命中，离线时使用上次缓存。
4. `update-url` 指向本仓库，可在 Shadowrocket 里直接「更新配置」，更新后你的节点订阅不受影响。

#### **DNS 行为与已知限制**

- `dns-server` 先走 DoH（腾讯 `doh.pub`、阿里 `dns.alidns.com`），后面跟明文 `223.5.5.5`、`119.29.29.29` 作为同一次解析的备用上游。明文只在前面的 DoH 不可用时生效，作用是避免 DNS 全部走 DNS-over-HTTPS 时因为「解析 DoH 域名本身」而卡死。
- `fallback-dns-server = system`、`dns-direct-system = false`：主上游全部失败时才回落到系统 DNS。**代价**：回落期间查询会走系统 DNS，这部分查询不享受 DoH 的防污染能力，只看得到防泄漏（不泄漏给代理服务器之外）。
- `hijack-dns = 8.8.8.8:53,8.8.4.4:53` 与 `block-quic = all-proxy`：把应用写死的 8.8.8.8 查询和 QUIC 流量拉回本机处理，避免应用绕过配置直连。
- **Apple / iCloud 例外**：`[Host]` 段把 `*.apple.com`、`*.icloud.com` 固定交给系统 DNS，同时「苹果服务」组默认 `DIRECT`。这是为了避免 Apple 推送、iCloud 同步、App Store 下载被代理拖慢或触发风控；需要走代理时在「苹果服务」组里手动切到节点即可。
- **广告拦截不在 Shadowrocket 配置里**：本仓库的 Shadowrocket 配置只做分流，不含广告 / 追踪拦截规则（Clash 版本含 `ads` 规则集）。如需拦截，请在 Shadowrocket 里自行添加对应规则集。
- **国内直连覆盖**：`China.list` 使用 blackmatrix7 的 Shadowrocket 版本（`DOMAIN` / `DOMAIN-SUFFIX` 格式），域名条目少于其 QuantumultX 版本，IP 层由 `GEOIP,CN,DIRECT` 兜底。
- **`微软服务` 先于 `游戏平台`**：两条规则集都包含 `bethesda.net`，当前按「先匹配先生效」判定为 `微软服务`（默认 `DIRECT`）。希望 Bethesda 走代理时，把 `game.list` 这一行移到 `Microsoft.list` 之前即可。

## FlClash 3.0：完美分流 + DNS防泄漏——一键配置

FlClash 用户可以使用项目提供的[`FlClash.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash.js)，一键导入完整的 Perfect Rules 配置。

目前FlClash支持多平台（仅iOS不支持），并采用统一的配置逻辑。

### **使用方法**

第一步：打开项目中的[`FlClash.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash.js)，获取脚本的RAW地址。

第二步：打开 FlClash，导入路径为：
```
工具 → 进阶配置 → 脚本 → 右上角“添加” → 外部获取 → 通过URL导入，粘贴下方的RAW地址 → 重命名 → 保存
```
第三步：在配置中设置覆写，点选刚刚导入的脚本。

#### **远程配置地址**

**GitHub Raw：**

```text
https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash.js
```

#### **支持的订阅形式**

+ **内联节点**：订阅里直接带 `proxies:`。
+ **代理集合（proxy-providers）**：订阅只提供 `proxy-providers:` 时，脚本会把集合节点接到「自动选择」组，再把各业务组指向「自动选择」；不会退化成只有 DIRECT 的直连配置。
+ **两种混用**：内联节点与集合节点同时可用。

脚本生成的配置会先做自检：代理组成员、规则策略、规则集名称有悬空引用时直接报错，而不是让客户端加载一份错误配置。

### 单 VPS 精简版（可选）

同一台自建 VPS 配了多个协议或端口时，可以单独导入 [`FlClash_Single_VPS.js`](Clash/FlClash_Single_VPS.js) 作为覆写脚本。不要与原版同时应用；需要回退时切回原版覆写即可。

**精简版 Raw 地址（FlClash 脚本 → 外部获取 → 通过URL导入）：**

```text
https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash_Single_VPS.js
```

导入后在配置的「覆写」里选中这个脚本；它和上面的完整版 [`FlClash.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/FlClash.js) 二选一，不要同时应用。

- 大部分海外流量直接交给订阅原有的「选择代理节点」（也支持「选择代理」「选择节点」），不再额外创建「自建 VPS」。要按延迟选节点，请在该组里选「自动选择」（`url-test`）；测速参数保持订阅原样。
- 配置中的组顺序为「选择代理节点」→「自动选择」→「负载均衡」（如有）→ 其他订阅组 → Apple → Microsoft → 国内直连。卡片换列由 FlClash 决定。不更改订阅组成员；若选择器本来就有 `DIRECT`，手动选中会让交给它的海外流量直连。
- DNS、规则匹配顺序与国内／局域网直连保持不变。Apple 和 Microsoft 仍可单独选用订阅选择器或国内直连。缺少兼容选择器时，请检查订阅或使用通用版。
- 改动原版 DNS 或规则后，运行 `node scripts/build-flclash-single-vps.mjs` 同步精简版。不要把包含真实节点凭据的订阅上传到公开仓库。

真机验收：刷新原有脚本 URL，重新应用覆写，确认「自建 VPS」已不再单列，且「选择代理节点」选中「自动选择」。测速后可在请求页核对实际节点，也可试切负载均衡或切回原版覆写。脚本自动刷新是否可用，以客户端版本及实测为准。


## **① ⭐ Clash Mi 3.0：完美分流 + DNS 防泄漏——懒人版**

Clash Mi 用户可以使用项目提供的 `clash_mi.js`，一键导入完整的 Perfect Rules 配置。

Clash Mi 支持多平台，并采用统一的配置逻辑。
 如果希望在不同设备上使用一致的分流规则和 DNS 防泄漏方案，并且不想折腾，推荐优先使用 Clash Mi 版本。

该脚本包含：

+ 分流规则
  + 🇨🇳 国内网站直连
  + 🌍 海外网站代理
  + 🤖 AI 服务专用代理组
  + ▶️ YouTube 专用代理组
  + 🚫 广告 / 追踪拦截
  + 🏠 局域网直连
+ 🔐 DNS 防泄漏
+ 🌐 Fake-IP / DNS Hijack 等相关配置
+ 🌍 根据机场节点动态生成地区代理组

### **使用方法**

**第一步：** 打开项目中的 [`Clash_mi.js`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_mi.js)。

**第二步：** 获取脚本的 Raw 地址。

**第三步：** 打开 Clash Mi：

```
核心设置 → 覆写 → 右上角 + → 添加配置链接
```

选择 `JS` 类型，粘贴 `clash_mi.js` 的远程地址并保存。

#### **远程配置地址**

**GitHub Raw：**

```text
https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_mi.js
```

⚠️ **重要：**
 添加远程 JS 后，请务必将 `clash_mi.js` 的覆写方式修改为 **「内置-覆写」**，否则脚本可能无法按照预期生效。

**第四步：** 关闭并重新打开代理连接，使配置生效。

**第五步：** 在 Clash Mi 的面板中检查代理组和分流规则，根据自己的机场节点选择默认代理。

**注意：** Clash Mi 的部分版本在导入远程 JS 后，会接管部分覆写配置，这是正常现象。

#### **DNS 与订阅说明**

+ **订阅形式**：内联 `proxies` 与 `proxy-providers` 都支持。只有代理集合时，脚本会生成「自动选择」组（集合全量节点做延迟测速），业务组指向它，不会退化成只有 DIRECT。
+ **自检**：脚本返回前会检查代理组成员、规则策略、规则集名称是否有悬空引用，有问题直接报错，避免客户端加载一份「看起来正常但全部直连」的配置。
+ **DNS**：`enhanced-mode: fake-ip` + `dns-hijack: 0.0.0.0:53`，应用发出的 DNS 由内核应答，域名才能落进规则；`nameserver` 走 DoH，`default-nameserver` 用明文只用来自举（解析 DoH 服务器域名本身），`nameserver-policy` 用 `geosite:cn` / `geosite:geolocation-!cn` 区分国内外，`fallback-filter` 用来丢弃被污染的应答。Fake-IP 段是 `198.18.0.1/16`，请不要在其它软件里把这个网段写死成真实 IP。
+ **需要真机确认的一项**：各版本 Clash Mi 对 DNS 覆写的合并行为不完全一致，导入后在「连接」页确认解析过程里出现的是 `fake-ip`，而不是运营商的真实 IP。

------

## **② ⭐ Clash / Mihomo 完美分流 3.0**

Clash / Mihomo 用户可以使用最新的 **Perfect Rules 3.0**。

核心配置已经整理完成，你不需要自己修改，复制粘贴即可使用。如需新增规则，请提交 Issue。

### **使用方法**

**第一步：** 打开并复制 [`Clash_merge.yaml`](https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_merge.yaml) 的全量代码。

**第二步：** 以 Clash Verge 为例，找到订阅选项卡，双击「全局覆写扩展配置」，粘贴代码并点击保存，完美分流规则即可生效。

**第三步：** 选择你的代理节点，微调代理组即可使用。

#### **DNS 与兼容性说明**

+ **内核要求**：需要 mihomo（Clash Meta）内核。配置使用 `include-all-proxies`、`dns-hijack`、`rule-providers`，原版 Clash Premium 内核不支持，导入后会报 unknown field。
+ **订阅形式**：内联 `proxies` 与 `proxy-providers` 都可以。`include-all-proxies: true` 会把当前配置里的全部节点（含集合节点）纳入代理组，`exclude-type: Direct` 排除内置直连。
+ **DNS 监听范围**：`dns.listen` 是 `127.0.0.1:1053`，只对本机提供解析。TUN 模式的 `dns-hijack` 会把劫持到的查询重定向到这个地址，因此不需要监听 `0.0.0.0`；改成 `0.0.0.0` 等于对局域网开放递归解析，请勿修改。
+ **DNS 上游**：`nameserver` 是 DoH（doh.pub / alidns），`default-nameserver` 用明文 `223.5.5.5` / `223.6.6.6` 只做自举，`proxy-server-nameserver` 负责在连上代理前解析代理服务器域名。
+ **按域名分流 DNS**：`nameserver-policy` 的键必须带 `geosite:` 前缀（`geosite:cn`、`geosite:private`、`geosite:geolocation-!cn`）。写成裸的 `geolocation-!cn` 会被内核当成一个普通域名去精确匹配，海外分支永远不生效 —— 旧版本配置里就是这个问题。
+ **Fake-IP**：`enhanced-mode: fake-ip`，`fake-ip-range` 为 `198.18.0.1/16`，`fake-ip-filter-mode: blacklist` 里保留 `*.lan`，避免局域网设备名被 Fake-IP 顶替。

------

## **③ ⭐ V2rayN 完美分流 2.0****（3.0 版本敬请期待）**

V2rayN 用户目前使用的是完美分流 2.0 版本。下载配置后，需要手动创建代理组和分流规则。

**目标版本（用于验收的基线）**：v2rayN 7.x + Xray-core 25.x。规则集使用的是 v2rayN 的「路由规则集」格式（`port` / `network` / `domain` / `ip` / `outboundTag` 字段），下表中的状态在人工复验前保持「待验证」。

### **使用方法**

**第一步：** 下载项目中的 [`V2rayN.json`](./V2rayN.json) 配置文件。

**第二步：** 打开 V2rayN 👉 设置 👉 路由设置 👉 添加规则集 👉 从文件中导入规则 👉 选择刚刚下载的 `V2rayN.json` 文件。

**第三步：** **保存并选中该规则集**：规则集只是导入还不够，必须在路由设置里把它的复选框勾上（或在主界面把「路由」下拉框切到该规则集）。未选中时 v2rayN 会退回自己的默认路由，看起来像「配置没生效」。

**第四步：** 按需创建自己的专用代理组 / 专用分流规则（根据视频教程），配置好之后即可使用。

### **规则集说明与已知限制**

- 最后一条规则是 `port: "0-65535"` 的兜底规则（`outboundTag: proxy`），作用是让未匹配的流量也有明确出口，避免出现「规则没命中 → 直连」的静默回落。
- 兜底规则在 Xray 的 `IPIfNonMatch` 策略下依赖域名解析结果：先按域名规则匹配，未命中则解析 IP 再走一次规则。纯 IP 直连的流量（如个别 P2P）可能落到兜底规则的 `proxy` 分支，这是预期行为，需要单独放行时自行加 `ip` 规则。
- `outboundTag` 只用到 `proxy` / `direct` / `block` 三个内置标签，不依赖自定义出站；如果你改过出站名称，请同步修改规则集里的 tag。
- 本仓库的 V2rayN 配置只做分流，不含广告拦截与 DNS 防泄漏配置（这两项在 Clash / Shadowrocket 版本里）。

| **验证项** | **方法** | **状态** |
| ---------- | -------- | -------- |
| 规则集可导入 | 路由设置 → 添加规则集 → 从文件导入 | 待人工验证 |
| 规则集被选中后生效 | 访问 `ip.sb` 走代理、访问 `baidu.com` 直连 | 待人工验证 |
| 兜底规则命中 | 关闭所有规则集只留兜底，确认流量仍走 `proxy` | 待人工验证 |
| Xray 版本兼容 | 核心设置为 Xray，确认日志无 `unknown field` 警告 | 待人工验证 |

------

## **🧩 分流内容**

Perfect Rules 已经针对常见使用场景进行了分类：

+ 🇨🇳 国内网站 → **DIRECT**
+ 🌍 海外网站 → **代理**
+ 🤖 AI 服务 → **AI 专用策略**
+ ▶️ YouTube → **YouTube 专用策略**
+ 🚫 广告 / 追踪 → **REJECT**
+ 🏠 局域网 → **DIRECT**

规则会持续更新和优化。

------

## **✅ 客户端验证记录**

本仓库的规则与配置改动都会经过自动校验，但**客户端本身的行为**只能在真机上确认。下表把两类验证分开记录，避免把「CI 通过」当成「客户端已验证」。

| **客户端** | **目标版本** | **自动校验（CI）** | **需人工确认** | **状态** |
| ---------- | ------------ | ------------------ | -------------- | -------- |
| Clash Mi | 3.0（mihomo 内核） | 脚本语法、生成配置的代理组/规则引用完整性、五种订阅输入回归 | 导入后实际生成的分组、DNS 是否走 fake-ip | 配置层已自动校验，客户端待人工验证 |
| FlClash | 3.0 | 同上 | 同上 | 配置层已自动校验，客户端待人工验证 |
| Clash / Mihomo | mihomo 1.18+ | merge 配置结构、分组引用、规则集文件存在性 | 内核加载无 unknown field、fake-ip 生效 | 配置层已自动校验，客户端待人工验证 |
| Shadowrocket | 3.0（iOS / macOS） | 策略引用完整性、规则顺序、规则集格式与本地文件存在性 | 导入后规则命中、DNS 是否按预期回落 | 配置层已自动校验，客户端待人工验证 |
| V2rayN | v2rayN 7.x + Xray-core 25.x | 规则集 JSON 结构、`outboundTag` 合法性、兜底规则存在性 | 规则集选中后是否真正生效、Xray 日志有无警告 | 配置层已自动校验，客户端待人工验证 |

**日常更新检查**：推送前运行 `node tests/run-tests.mjs`；推送后运行 `node tests/check-urls.mjs`，确认公开 Raw 地址返回配置文本而非网页或 404。

## **📌 版本与固定地址（可选）**

个人使用直接跟随 `main` 即可。下列固定地址仅用于有需要时归档或回滚：

| 形态 | 地址示例 | 内容是否可变 | 什么时候用 |
| ---- | -------- | ------------ | ---------- |
| 滚动（默认） | `.../Perfect-Rules/main/Clash/Clash_mi.js` | 跟随 `main` 更新 | 日常使用，规则自动跟随 |
| 仅固定入口 | `.../Perfect-Rules/refs/tags/v3.1.0/Clash/Clash_mi.js`<br>`cdn.jsdelivr.net/gh/wainimaoyaao/Perfect-Rules@v3.1.0/...` | 固定入口文件 | 需要查看或复用旧版配置入口 |
| 固定规则集（推荐用于回滚） | `github.com/wainimaoyaao/Perfect-Rules/releases/download/v3.1.0/Clash_mi.js` 等 Release 附件 | 固定配置和它直接引用的规则集 | 要连规则一起回到那次发布的状态 |

- 仅固定入口的地址在 Release 说明里另列，生成命令：`node scripts/pinned-urls.mjs <tag>`。
- **只把入口换成旧 tag 只固定了配置文件本身**：配置中指向 `main` 的规则仍会更新。要连规则一起回滚，用该 Release 的整套固定产物（`node scripts/build-pinned.mjs <tag>` 生成 `dist/<tag>/`，作为 Release 附件上传；`dist/` 不进 Git，所以地址是 `releases/download/...` 而不是 tag 文件树）。
- **回滚**：在对应 Release 说明中找到四份附件的下载链接，按客户端换回目标版本。Shadowrocket 的第三方规则也固定到具体提交；客户端 GeoIP/GeoSite、DNS 服务和用户订阅不会随之回滚。
- 版本号规则、发布流程、tag 与 `ruleBaseURL` 的关系、回滚步骤见 [`docs/RELEASING.md`](./docs/RELEASING.md)。
- 外部规则源、图标与许可证情况见 [`THIRD-PARTY.md`](./THIRD-PARTY.md)。

## **📺 视频教程**

本项目相关配置会在 **阿尔忒弥斯实验室** YouTube 频道进行详细演示。

[**阿尔忒弥斯实验室 · Artemis Lab**](https://www.youtube.com/@ArtemisLab_Tech)

------

## **⭐ 支持项目**

如果 **Perfect Rules** 对你有帮助，欢迎给项目一个 ⭐ Star。

也欢迎提交 Issue 或 Pull Request，共同完善规则。

------

## **🔄 更新说明**

Perfect Rules 会持续维护。

主要更新内容：

+ 新增网站及服务
+ 新增 AI 域名
+ 优化分流规则
+ 修复错误分流
+ 更新 Clash / Mihomo 配置
+ 根据实际使用反馈调整规则

如果发现规则存在问题，欢迎提交 Issue。

------

## **⚠️ 免责声明**

本项目仅用于网络技术研究、学习以及配置交流。

请遵守所在地法律法规以及相关软件、网络服务的平台规则。

------

**Perfect Rules**

*Make complex routing simple.*

**阿尔忒弥斯实验室 · Artemis Lab**
