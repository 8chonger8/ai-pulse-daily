# AI Pulse · 每小时全网 AI 信号与 GitHub 增速雷达

基于 **`VoltAgent/awesome-design-md`** 官方 **Vercel / Geist 设计规范**（见根目录 [DESIGN.md](DESIGN.md)）打造的个人实时 AI 技术情报看板。每 **1 小时** 自动同步：

1. **X (Twitter) 每小时 AI 新帖**：优先直连官方 **X API v2 (`X_BEARER_TOKEN`)** 按过去 60 分钟窗口精准拉取 AI/LLM/Agent 新帖（兼容 `Apify / RSSHub / Tavily` 级联备选）。
2. **Reddit 每小时 AI 新文章**：覆盖 `r/LocalLLaMA`、`r/MachineLearning`、`r/ClaudeAI`、`r/OpenAI`、`r/artificial`、`r/AI_Agents`、`r/LLMDevs`、`r/singularity` 八大板块，支持免费公开 JSON/RSS 直连与官方 OAuth2 提速。
3. **GitHub 双重实时榜单**：
   - **全站星标最高 Top 100**：直连 GitHub Search API 完整展示全站星标前 100 开源项目（支持一键筛选 AI 相关项目）；
   - **过去 1 小时星标增速最快 Top 50**：内置小时级快照差分引擎（`public/data/state/star-history.json`），每小时追踪 150–250+ 活跃飙升仓库并计算精确 `stars/hr` 增速（首次冷启动结合当日 Trending 与建仓速率估算并透明标注来源）。
4. **国内外 14 位科技大V每日言论**：自由维护 [config/kols.json](config/kols.json)，直连海内外一线科技大V官博与社媒原声。

---

## 本地快速运行

```bash
npm install
cp .env.example .env

# 运行一次真实采集（免费源 + GitHub Top 100 + 1h 增速 Top 50 + Reddit + 大V官博）
npm run pipeline

# 含 X / 抖音 / 小红书演示预览的完整本地运行
npm run pipeline:demo

# 开发预览 & 生产构建
npm run dev
npm run build
```

---

## GitHub Actions 每小时自动刷新部署

1. 将仓库推送至 GitHub，并在 `Settings → Pages` 将部署源设为 **GitHub Actions**。
2. 在 `Settings → Secrets and variables → Actions` 按需添加 Secrets：
   - `X_BEARER_TOKEN`：官方 X Developer Portal Bearer Token（每小时直连 X API v2 抓取过去 1h AI 新帖）
   - `REDDIT_CLIENT_ID` & `REDDIT_CLIENT_SECRET`（可选：提升 Reddit OAuth2 配额）
   - `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`（如 DeepSeek / Gemini / OpenAI；定时任务默认每日北京时间 08:00 调用一次 LLM 生成日报，其余每小时刷新零 LLM 费用）
   - `TAVILY_API_KEY` / `TIKHUB_API_KEY` / `APIFY_API_TOKEN`（可选扩展抖音 / 小红书 / X 备选采集）
3. `.github/workflows/daily-update.yml` 已配置为 `cron: '0 * * * *'`，每小时整点自动采集并提交最新快照 + 增速历史，同时自动触发 GitHub Pages 重新部署。
