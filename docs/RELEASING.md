# 发布与固定版本

日常使用只需更新 `main`，不需要打 tag 或发 Release。本文档仅适用于需要固定版本时。

## 1. 两种地址：滚动与固定

同一份配置有两种发布地址，用途不同：

| 形态 | 示例 | 内容是否可变 | 适用场景 |
| ---- | ---- | ------------ | -------- |
| 滚动 | `https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/main/Clash/Clash_mi.js` | 会变（跟随 `main`） | 日常使用、跟随规则更新 |
| 仅固定入口 | `.../raw/refs/tags/v3.1.0/Clash/Clash_mi.js`<br>`@v3.1.0` 或 `@<commit-sha>` | 入口文件不变 | 查看或复用旧版配置入口 |

「固定的」地址指的是内容不会随着 `main` 变化的地址 —— 它对应某个 tag 或某个 commit，只保证这个地址所指的文件本身，不保证它引用的资源也固定。

固定地址的关键点：

- **jsDelivr 的 `@<tag>` / `@<sha>` 是不可变缓存**，一旦发布就无法用新内容覆盖同一个 tag；需要修版本就发新 tag。
- **raw 的 `refs/tags/<tag>` 与滚动地址指向同一份内容**，tag 被强制移动时内容会变，因此**禁止移动已发布的 tag**。
- 规则 provider 的固定地址形如 `https://raw.githubusercontent.com/wainimaoyaao/Perfect-Rules/refs/tags/v3.1.0/Clash/rules/ai.yaml`。注意 `Clash_mi.js`、`FlClash.js` 里的 `ruleBaseURL` 目前是滚动地址 `/main/`，**要把规则也一起冻结，用第 3 节的生成脚本**（脚本是单文件分发，无法从外部注入）。

生成某个 ref 下的固定地址清单：

```bash
node scripts/pinned-urls.mjs            # 默认取最近的 tag，没有 tag 时用 HEAD 短 sha
node scripts/pinned-urls.mjs v3.1.0     # 指定 tag / commit
```

把输出表格贴进 Release 说明的「仅固定入口」小节；附件链接另见第 3 节。

## 2. 版本号

`vMAJOR.MINOR.PATCH`，tag 打在 `main` 上：

- **MAJOR**：发布形态变更，例如更换分发方式、配置需要重新导入。
- **MINOR**：配置结构或分流行为变更，例如新增代理组、增删规则集、改默认策略。
- **PATCH**：只新增/修正规则域名、文案、图标等不影响结构的改动。

## 3. 发布流程

```text
1. node tests/run-tests.mjs                  # 必须全绿（离线，CI 也跑这一套）
2. node tests/check-urls.mjs                 # main 的滚动地址必须 200 且返回配置文本
3. git tag -a v3.1.0 -m "..." && git push origin v3.1.0
4. node tests/check-urls.mjs --ref v3.1.0     # 固定地址必须同样可用（tag 工作流也会自动跑）
5. node scripts/build-pinned.mjs v3.1.0   # 生成「整套规则集固定」的配置到 dist/v3.1.0/
6. 创建 Release v3.1.0：把 dist/v3.1.0/ 的四个文件作为附件上传，
   把第 5 步输出的四个附件下载链接贴到 Release 说明的「整套规则集固定」小节；
   第 4 步对应的入口地址表格（node scripts/pinned-urls.mjs v3.1.0）另列，
   并记录本次验收结果（见第 5 节）及已知问题。
7. node tests/check-urls.mjs --release v3.1.0   # 四个附件必须 200 且与本地产物逐字节一致
```

第 4 步不能省：**只验证 `main` 不能证明 tag 地址可用**，而回滚依赖的正是 tag 地址。第 7 步必须保留四个本地产物，缺一即失败。附件没传或传错版本时，tag 地址好着但用户的固定地址是 404，`--release` 会把这种情况挡下来（它还会逐字节比对本机 `dist/<tag>/` 与线上附件）。`--release` 先问 GitHub API 该 Release 的附件清单再逐个下载：**已删除的附件仍可能被 CDN 缓存返回 200**，只看下载地址会给出假阳性。

`tests/check-urls.mjs --ref <ref>` 与 tag 触发的 `.github/workflows/release-check.yml` 检查的都是同一件事：地址返回的是配置文本，而不是 HTML 错误页或 404。

### 只固定入口 vs 整套规则集固定

这两件事不一样，发布时别混：

| 形态 | 做法 | 固定了什么 | 没固定什么 |
| --- | --- | --- | --- |
| **只固定入口** | 把入口 URL 换成 `refs/tags/<tag>/...` | 入口文件本身 | 入口内部引用的规则集地址（两份 Clash JS 仍用 `/main/`，Shadowrocket 主配置仍从 `/main/` 拉规则集） |
| **整套规则集固定** | `node scripts/build-pinned.mjs <tag>` 生成 `dist/<tag>/`，作为 Release 附件上传 | 入口、仓库内规则、Shadowrocket 的 23 个第三方规则（固定到上游 commit） | 客户端 GeoIP/GeoSite 数据、DNS 服务、用户订阅与节点 |

所以「切回旧 tag 的入口地址」只回到旧配置文件的**代码**，其中仍指向滚动地址的规则不会回滚。要回滚发布时引用的规则集，用对应 Release 的附件地址：

```text
https://github.com/wainimaoyaao/Perfect-Rules/releases/download/v3.1.0/Clash_mi.js
https://github.com/wainimaoyaao/Perfect-Rules/releases/download/v3.1.0/FlClash.js
https://github.com/wainimaoyaao/Perfect-Rules/releases/download/v3.1.0/Clash_merge.yaml
https://github.com/wainimaoyaao/Perfect-Rules/releases/download/v3.1.0/perfect_rules.conf
```

**为什么不是 `.../refs/tags/v3.1.0/dist/v3.1.0/...`**：`dist/` 在 `.gitignore` 里，附件不会进入 tag 的 Git 文件树，那种地址必然 404。固定版本产物只存在于 Release 附件中。

正式生成要求本地存在该 tag；`--preview <版本名>` 只生成到 `dist/preview/<版本名>/`，不能用于发布。早期 tag 如果仍引用第三方 `master`，生成会失败；不要移动旧 tag，改用含快照的版本发布。不要覆盖已发布的同名附件；修订请发新版本。

`dist/<tag>/` 里的 Shadowrocket 配置已把 `update-url` 指向它自己，所以客户端里点「更新配置」不会把用户拉回跟着 `main` 走的源文件。

## 4. 回滚

1. **客户端侧**：把订阅/覆写地址改回目标版本。要连发布时引用的规则集一起回滚，就用那个 Release 的附件（`.../releases/download/v3.0.1/...`）；只把入口换成旧 tag 只回滚了入口文件，指向 `main` 的规则不会回滚。
2. **仓库侧**：`git revert` 出问题的提交并在 `main` 上重新发布 PATCH 版本；**不要移动或删除已发布的 tag**（固定地址和缓存都依赖它不可变）。
3. **规则 provider**：若问题出在规则文件，把 `ruleBaseURL` 指回上一个 tag 并发布 PATCH 版本，或将 `Clash/rules/<file>.yaml` 恢复到旧内容。
4. **验证**：回滚前运行 `node tests/check-urls.mjs --release-links <目标tag>`，确认四个附件可下载、有正确的配置标识，且 Shadowrocket 自更新地址指回原附件。此模式不要求本地产物，也不替代 `--release` 的发布逐字节验收。

## 5. 验收记录要写什么

每次发布在 Release 说明里记录：

- 支持的客户端与目标版本（与 [README 的「客户端验证记录」](../README.md#-客户端验证记录) 对应）。
- 哪些项是**自动校验通过**（`tests/run-tests.mjs` 覆盖的内容），哪些是**真机人工验证通过**（客户端导入、DNS 是否走 Fake-IP、规则是否命中）。
- 已知问题与影响范围。

自动校验不能替代真机验证：CI 证明的是「配置结构与引用自洽」，不是「客户端行为符合预期」。

## 6. 第三方依赖

规则/图标的外部来源与许可证见 [THIRD-PARTY.md](../THIRD-PARTY.md)。发布前如果新增了外部规则源或图标源，必须同步更新该文件。

公开发布前，按第三方清单第 2 节确认 Apple、Game 的再分发条件，并确认 AI 规则的来源与授权。仓库内附带上游 GPL-2.0 许可原文，但这不代表所有条目的来源均已确认，也不等于为整个仓库选定许可证。
