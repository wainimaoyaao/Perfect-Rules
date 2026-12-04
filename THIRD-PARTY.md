# 第三方来源、许可证与署名

本文件记录 **本仓库分发或运行时引用** 的外部内容。新增外部规则源、图标源、DNS 服务前请先更新这里。

## 1. 结论摘要

| 类别 | 来源 | 许可证 | 处理方式 |
| ---- | ---- | ------ | -------- |
| Shadowrocket 仍在仓库内的第三方衍生规则 | [blackmatrix7/ios_rule_script](https://github.com/blackmatrix7/ios_rule_script) | **GPL-2.0** | ⚠️ 内容与本仓库文件高度重合，见第 2 节，**待维护者确认许可策略** |
| Shadowrocket 远程规则集（23 个） | blackmatrix7/ios_rule_script | **GPL-2.0** | 当前版本仅以 URL 引用；历史提交不变（见第 3 节） |
| Clash 规则文件（`Clash/rules/*.yaml`） | 本仓库维护 | 与仓库一致 | 内容是对 `GEOSITE` / `GEOIP` 的封装，不含第三方规则文本 |
| 图标（`Clash/icons/*.png`） | Tabler Icons、flag-icons | MIT | 从固定提交转为 PNG，保留两份上游许可（见第 4 节） |
| DNS 上游 | 腾讯 `doh.pub`、阿里 `dns.alidns.com`、Cloudflare、Google | 各服务条款 | 仅在配置中指向，不打包 |
| CDN / 托管 | `raw.githubusercontent.com`、`cdn.jsdelivr.net` | 各服务条款 | 分发通道 |
| 网络检测端点 | `www.gstatic.com`、`www.google.com`、`cp.cloudflare.com`、`http://www.gstatic.com` 的 204 生成地址 | 各服务条款 | 仅用于「网络检测」分组的可用性探测 |

## 2. 本地规则文件的来源核对

当前保留 4 份本地规则。与第 3 节固定提交的 Shadowrocket 版本对照如下（数量按规范化去重后计算）：

| 本地文件 | 条目数 | 保留原因 |
| -------- | ------ | -------- |
| `Apple.list` | 1866 | 上游 Shadowrocket 版 43 条；本地是转换过的 QuantumultX 衍生规则，直接替换会丢失 1836 条 |
| `game.list` | 723 | 上游 `Game` 612 条；直接替换移除 126 条、增加 15 条 |
| `ai.list` | 54 | 来源未确认，无同名等价替换 |
| `Max.list` | 5 | 本仓库新增，无同名等价替换 |

> `Apple.list` 原本是上游的 **QuantumultX** 版本：`HOST`、`HOST-SUFFIX`、`HOST-KEYWORD`、
> `HOST-WILDCARD`、`IP6-CIDR` 这些关键字 Shadowrocket 一个都不认，每行末尾还带有一列
> 策略名（QX 写法）。也就是说改之前它有 1871 / 1881 行是静默失效的。现已转换为
> `DOMAIN` / `DOMAIN-SUFFIX` / `DOMAIN-KEYWORD` / `IP-CIDR6` 并去掉策略列；
> 15 条 `HOST-WILDCARD` 在 Shadowrocket 没有等价写法，已丢弃并记在文件末尾。
> `ai.list` 同样有 3 条 `DOMAIN-WILDCARD`，已换成具体主机或 `DOMAIN-KEYWORD`。

### 保留文件的来源与发布条件

- **Apple**：本仓库在 `422313c` 引入，`0722fd2` 转换格式。已确认来源为 blackmatrix7 的 [QuantumultX Apple](https://github.com/blackmatrix7/ios_rule_script/blob/0b6897dc17e0c513d25449c935a9694818e32f0c/rule/QuantumultX/Apple/Apple.list)，链接仅供对照，原始导入的精确上游提交尚未确认。
- **Game**：本仓库在 `422313c` 引入。逐条比对固定提交 `0b6897dc` 的 Shadowrocket 清单，723 条去重规则均有完全相同的条目：597 条在 [Game](https://github.com/blackmatrix7/ios_rule_script/blob/0b6897dc17e0c513d25449c935a9694818e32f0c/rule/Shadowrocket/Game/Game.list)，剩余 126 条依本地顺序分为 [Sony](https://github.com/blackmatrix7/ios_rule_script/blob/0b6897dc17e0c513d25449c935a9694818e32f0c/rule/Shadowrocket/Sony/Sony.list) 111 条、[SteamCN](https://github.com/blackmatrix7/ios_rule_script/blob/0b6897dc17e0c513d25449c935a9694818e32f0c/rule/Shadowrocket/SteamCN/SteamCN.list) 12 条、[Steam](https://github.com/blackmatrix7/ios_rule_script/blob/0b6897dc17e0c513d25449c935a9694818e32f0c/rule/Shadowrocket/Steam/Steam.list) 3 条。比对证明条目一致，不证明具体导入版本；也不能把四份上游整表直接拼接当作等价替换。
- **AI**：最早见本仓库提交 `196372d`，`0722fd2` 调整过语法，未找到原来源声明。与 `0b6897dc` 下成功取得的同平台候选清单比对，54 条去重规则中有 16 条与 `OpenAI`、`Claude`、`Gemini` 或 `Copilot` 的条目完全一致；其余 38 条在已取得的候选清单中未找到完全相同的条目。这些重合不能证明清单的原始来源或授权；当前仍按来源未确认处理，不作为已获授权的文件公开发布。

Apple 和 Game 已随附 [blackmatrix7 的 GPL-2.0 许可原文](./Shadowrocket/rules/LICENSE-blackmatrix7.txt)。补录许可与来源不等于确认两份文件的全部权利，也不为整个仓库选定许可证。下一次公开发布前，若保留这两份文件，应确认各部分来源并按适用许可保留署名、变更记录和可编辑源文件；若改用上游链接，应先确认替换不会改变分流。仓库自身代码的许可证另行决定。

## 3. 运行时引用的远程规则集

Shadowrocket 配置里引用了以下 blackmatrix7 规则集（GPL-2.0，仅 URL 引用）：

- `Baidu`、`China`、`WeChat`（Shadowrocket 格式）
- `DouBan`、`DouYin`、`NetEaseMusic`、`Sina`、`XiaoHongShu`、`Zhihu`
- 从本地副本迁移的 13 份：`Amazon`、`BiliBili`、`Disney`、`Facebook`、`GitHub`、`Google`、`Microsoft`、`Netflix`、`PayPal`、`Spotify`、`Telegram`、`Twitter`、`YouTube`。迁移前确认规范化后的 4,173 条记录和顺序与上游一致；配置中的策略和位置不变。

除 TikTok 外，其余 22 份上游规则固定到 [提交 `0b6897dc`](https://github.com/blackmatrix7/ios_rule_script/tree/0b6897dc17e0c513d25449c935a9694818e32f0c)。TikTok 指向较早的 [上游提交 `a75313d`](https://github.com/blackmatrix7/ios_rule_script/blob/a75313d36b049b8aca5b26beffafb1b0ec8c564d/rule/Shadowrocket/TikTok/TikTok.list)，与原副本的 32 条规则和顺序一致，不包含较新快照的 3 条 CapCut 规则。升级前逐一检查受影响的固定链接并比对规则，再运行 `node scripts/sync-shadowrocket.mjs` 同步别名。规则仍由上游托管，许可证以上游仓库为准。

> 说明：`WeChat` / `China` 在 2026-12 之前指向上游 `QuantumultX` 目录（`HOST` / `HOST-SUFFIX` 语法），Shadowrocket 不识别这类键，已改为同平台的 `Shadowrocket` 目录。

## 4. 图标

当前版本的 23 个 PNG 均由以下固定上游素材转换，统一放在透明的 144×144 像素画布上。文件名和代理组映射不变，服务组使用通用图形，不使用品牌标志。此替换不改写既有 Git 历史。

- **16 个通用图标**：[Tabler Icons `61253b1`](https://github.com/tabler/tabler-icons/tree/61253b1946364dd4bb187b423eb43ff5b52ed8fd/icons/outline)，MIT，保留[许可原文](./Clash/icons/LICENSE-tabler.txt)。将 `currentColor` 换为 `#517ff0`，按 104×104 像素栅格化。对应关系（PNG 文件名 → 上游 SVG 名）：`AI → sparkles`、`Apple → device-mobile`、`Direct → arrow-right`、`GitHub → git-branch`、`Google → search`、`Microsoft → app-window`、`Netflix → movie`、`Network-test → activity`、`Other → world`、`Proxy → route`、`Speedtest → gauge`、`Spotify → music`、`Steam → device-gamepad-2`、`Telegram → send`、`TikTok → video`、`YouTube → player-play`。
- **7 个地区图标**：[flag-icons `4612960`](https://github.com/lipis/flag-icons/tree/4612960fd030e9e37648ec0f0cd19a663e27831e/flags/4x3)，MIT，保留[许可原文](./Clash/icons/LICENSE-flag-icons.txt)。按 120×90 像素栅格化。对应关系：`China → cn`、`Hong_Kong → hk`、`Japan → jp`、`Korea → kr`、`Singapore → sg`、`Taiwan → tw`、`United_States → us`。

## 5. 其它引用

- **视频教程**：`youtu.be` / `youtube.com` 链接，内容为作者自建，不属于代码分发。
- **机场推广链接**：README 顶部的 `https://n0de.jiuyyq.com` 为推广位，与配置功能无关；包含推广码不影响配置行为，但请自行评估合规要求。
- **网络检测端点**：`http://www.gstatic.com/generate_204`、`https://www.gstatic.com/generate_204`、`https://www.google.com/generate_204`、`https://cp.cloudflare.com`，用于代理组延迟测速与「网络检测」分组，不传输用户数据。
- **DNS 服务**：`doh.pub`（腾讯）、`dns.alidns.com`（阿里）、`cloudflare-dns.com`、`dns.google`，仅作为配置中的上游地址。

## 6. 维护约定

1. 新增外部规则源 / 图标源 / 配置片段时，必须在本文件新增一行，写清来源、许可证与是否复制进仓库。
2. `tests/run-tests.mjs` 会检查配置里出现的每个外部域名都在本文件中被提及，避免「悄悄引入第三方依赖」。
3. 复制（而非引用）第三方内容前，先确认其许可证与仓库许可证兼容。
