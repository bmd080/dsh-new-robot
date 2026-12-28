# 语音助手（dsh-new-robot）

[English](README.en.md) | 中文

**把 DSH 变成随叫随到的语音搭子。**

说一声「大肥鱼」「小胖头」或英文「deepseek」，或按 ⌥Space，就能直接开口提问、交代任务：回复自动朗读、边说边播，15 秒内可连续追问。普通问答由隐藏 Agent 处理，不打扰工作区；需要动手的任务可以交给指定会话或新会话，完成后会播报摘要（可在设置中关闭），开启自动朗读时，长任务等待还会先出声安抚。

- **像聊天一样插话**：外放时用 WebRTC AEC3 消除回声；检测到说话先压低音量，确认是真实请求才停声。「嗯」「好的」这类附和不会打断朗读。
- **不用反复唤醒**：15 秒内直接接着说；支持主人声纹、自定义唤醒词、音色与语言。
- **该干活时真干活**：隐藏 Agent 可使用 DSH 标准工具（联网搜索、文件、命令等）；任务交给其他会话后不用守着，语音助手立即回到待命。

> 版本完善中，当前仅支持 **macOS（Apple Silicon）**。需要 DSH 0.4.0-rc.1 或兼容版本，并启用 DSH 的 **「语音输入」** 与 **「朗读」** 插件。详细安装与配置见下文。

面向使用者的简明说明在 `docs/USAGE.zh.md`（英文：`docs/USAGE.md`），由 `locale/*.json` 的 `meta.detail` 指定为插件详情页。本文件是项目与实现说明。

## 安装与使用

### 环境要求

- **macOS Apple Silicon**：`bin/voice-hotkey` 是 arm64 的 macOS 可执行文件，其他平台暂不支持。
- **DSH 0.4.0-rc.1 或兼容版本**（见 `package.json` 的 `engines.dsh`）。
- 启用 DSH 内置的 **「语音输入」** 与 **「朗读」** 插件，并准备好对应的识别/合成服务（本地或云端，视你的 DSH 配置而定）。
- 需要实时查询（天气、新闻等）时，启用 DSH 的联网搜索能力。
- 首次使用需要允许麦克风权限；声纹验证默认开启，可重新录入。

### 安装步骤

1. **插件市场上架后**：在 DSH 的 **插件 → Discover** 中搜索「语音助手 / Voice assistant」并安装启用。
2. **本地目录安装**：在 DSH 打开 **插件 → 添加插件**，选择本仓库目录；或使用 DSH 的插件管理工具安装本包。
3. 安装后打开 **插件 → 语音助手 → 包含的组件 → 配置 语音助手** 设置快捷键、唤醒词、声纹、自动朗读与任务完成语音提醒。详细使用方法见 [中文使用说明](docs/USAGE.zh.md) / [English guide](docs/USAGE.md)。
4. 底部出现「请先唤醒· 或按 ⌥Space」后即可说唤醒词或按快捷键开始；首次使用会引导录入声纹。

### 目录与数据

- 语音示例与提示：`~/.dsh/voice-loop/voiceprint.json`（声纹）、`~/.dsh/voice-loop/conversation-history.json`（语音对话记录）、`~/.dsh/voice-loop/voice-agent-session.json`（隐藏语音 Agent 会话 ID）。
- 模型文件：`~/.dsh/voice-loop/models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx`（约 38 MB，本地声纹推理）。
- 语音助手自己的隐藏会话（`origin: "side"`）保存在 DSH 的会话存储中，但不会显示在工作区侧边栏，也不出现在会话路由候选中。
- 数据默认只保存在本机；删除插件不会自动删除上述文件，可手动移除。

### 作者与交流

- 作者：bmd080
- 邮箱：[bmd080@163.com](mailto:bmd080@163.com)
- 问题反馈：[GitHub Issues](https://github.com/bmd080/dsh-new-robot/issues)
- 微信群「DSH 语音助手」：

![DSH 语音助手微信群二维码](assets/wechat-group-qr.jpg)

（微信群二维码可能过期或需要更新，可先通过邮件联系。）

## 技术栈

- **DSH 插件框架**：Host 端是 Node.js（ESM）的 Cordis 插件；浏览器端经 DSH 的 Client 模块加载，用 React 的 `createElement` 编写组件并注册 UI 槽位。
- **通信**：同源 HTTP、Server-Sent Events（SSE / `EventSource`）、Fetch、AbortController；Host 用 `child_process` 启动原生辅助程序，通过 stdin/stdout 的 JSON 行通信。
- **浏览器音频**：Web Audio API（`AudioContext`、`OfflineAudioContext`、`ScriptProcessorNode`）、`navigator.mediaDevices.getUserMedia`；手动实现 RMS 人声检测、重采样和 PCM16 WAV 编解码。
- **语音识别**：调用 DSH「语音输入」插件，本地 SenseVoice 负责唤醒词和请求转写。
- **声纹识别**：`sherpa-onnx-node` 加载 3D-Speaker ERes2Net ONNX（16 kHz）提取声纹向量，再用余弦相似度比较。
- **大模型与语音合成**：通过 DSH `llm` / `agentDefaultModel` 生成智能回应、确认语、会话路由和完成通知摘要；通过 `textToSpeech`（Read aloud）使用 DeepSeek TTS，`stella` 为女声、`tide` 为男声。
- **macOS 原生**：Swift、AppKit（`NSStatusItem` 菜单栏图标与设置菜单）、Carbon 全局热键、NSEvent 全局监听、CGEvent tap 兜底；登录自启由 LaunchAgent 提供。
- **配置与存储**：`@deepseek-ai/schemastery` 定义 Config 并投影为 JSON Schema，经 DSH `configEditor` 写回 profile 的 YAML；声纹数据保存在本地 JSON 文件。

## 目录结构

- `index.js` — Host 插件：配置校验、HTTP/SSE、热键辅助进程、声纹、路由、TTS、会话完成通知。
- `client.js` — 浏览器模块：录音、本地唤醒词监听、提交、朗读、通知播放、设置表单与工具栏/状态槽位。
- `helper/voice-hotkey.swift` — macOS 辅助程序；编译产物为 `bin/voice-hotkey`。负责全局热键、录音热键、菜单栏鲸鱼图标和设置菜单。
- `cordis.patch.yml` — bundle 的默认配置层（insert `voice-loop` 行）。
- `locale/zh.json`、`locale/en.json` — 插件显示名、简介和详情文档路径。
- `docs/USAGE.zh.md`、`docs/USAGE.md` — 独立的使用说明。
- `assets/deepseek-whale-white@2x.png`、`icon.svg` — 菜单栏图标和插件图标；`assets/wechat-group-qr.jpg` — 交流群二维码。
- `vendor/aec/` — WebRTC AEC3 WASM 与许可文件；`LICENSE` — 本项目 MIT 许可证。

## 运行流程

1. Host 启动 `bin/voice-hotkey`，从它的 stdout 逐行读取 JSON；把设置写入它的 stdin。
2. Host 在 `/api/voice-loop/events` 维持同源、已认证的 SSE 连接，并通过 `/api/voice-loop/action` 接收页面操作。
3. `client.js` 在对话区注册「语音对话」按钮和底部状态行；`plugins.row.config` 槽位提供组件配置页。
4. 用户说唤醒词：浏览器录音、转写后先由路由判断——普通对话走 `voiceChat`，由语音助手直接调用模型回答并只写入语音历史；只有明确要求新开会话、点名其他会话或明确在当前会话处理时，才切到目标会话并通过 composer 提交，Host 用 `watch` 记住刚提交的 session。按 ⌥Space 或点输入框语音按钮则直接作用于当前会话。
5. Host 监听 `session/event`（`user/message`、`assistant/message`、`turn/end`）。本轮结束时把回复的 messageId 发给页面，页面调用 Read aloud 朗读。语音发起或明确要求「做完通知我」的任务，也会触发完成语音通知。

## Host（index.js）

- 导出 `apply(ctx, rawConfig)`、`inject` 和由 `@deepseek-ai/schemastery` 生成的 `Config`。配置校验失败不会挂载插件。
- HTTP 入口：`GET /api/voice-loop/events` 推送 `hello`、`settings`、`reply`、`notice`、`helper` 等消息；`POST /api/voice-loop/action` 处理录音状态、watch、朗读、声纹、路由和配置保存。
- 主要 action：`watch`、`cancelWatch`、`focus`、`listening`、`ack`、`wakeReply`、`speak`、`routeCommand`、`speakerStatus`、`speakerVerify`、`speakerEnroll`、`speakerReset`、`voiceChat`、`speakStream`、`cancelSpeech`、`getVoiceHistory`、`getVoiceAgentSession`、`getPluginConfig`、`updatePluginConfig`、`ping`。`voiceChat` 处理普通语音对话。主要路径是一个**隐藏的语音专用 DSH Agent 会话**：`ensureVoiceAgent` 用 `ctx.get('agentPresets').resolve('standard')` 并 `mount` 标准工具集，以 `ctx.agents.create({ meta: { origin: 'side', parentSession, agentPreset: 'standard', cwd }, agentOptions, setup })` 创建（会话 ID 持久化到 `~/.dsh/voice-loop/voice-agent-session.json`，再次使用或插件重载后通过 `ctx.agents.resume({ resumeSessionId, ... })` 恢复同一会话并保留上下文）。`origin: "side"` 的会话被 DSH 侧边栏的 `sessionVisible` 排除，不显示在工作区；会话路由候选也会排除 `side` / `subagent`。`runVoiceAgentTurn` 通过 `ctx.sessionController.prompt` 发送带语音回答要求前缀的用户消息，按 `source.rpcId` 确认自己的回合，等待 `turn/end` 并取最后一条非空 `assistant/message` 文本；因此语音助手拥有标准模式的完整工具（联网搜索、文件、命令等），可直接查天气等实时信息。回复会清理 Markdown 链接/标记后朗读。若隐藏 Agent 创建或回答失败，自动回退到 `generateVoiceChatReply`：用当前会话所选模型（缺省 `agentDefaultModel`）带最近 12 条本地语音对话作为上下文字符串回答，对时效性问题用路由给出的 `searchQuery`（缺省时按关键词判断）调用 `ctx.web.search` 获取资料，搜索失败如实说明；系统提示注入当前北京时间。隐藏 Agent 的会话事件不参与 `watch` 记录和完成通知。无论走哪条路径，都记录一条用户输入和一条助手回复（`sessionId: "voice"`），并通过 SSE 广播 `voiceHistory` 让打开的「对话记录」实时刷新。 语音回复改为流式播放：客户端 `speakStream` 生成 `streamId` 后 POST `speakStream`，宿主用 `splitSpeechChunks` 把回复切成短句/短块，逐块异步调用 TTS，并通过 SSE `voiceStream` 事件推送 `start`、`chunk`（base64 PCM + sampleRate）、`end`/`error`；客户端 `onVoiceStream` 创建/复用 `createPcmPlayer`，边收 PCM 边追加播放。`cancelSpeech`（打断/取消时由客户端发送）会置流取消标记，阻止剩余分句的合成与推送。普通对话路由增加快速通道：文本不含新开会话/特定会话措辞且不包含任何可见会话标题时直接返回 `chat`，跳过额外路由 LLM 调用；路由模型只在命中会话相关提示时使用。朗读回复期间，「嗯/对/好的/嗯嗯/ok/yes」等简短附和声会被识别为 backchannel 并忽略，不打断也不触发新一轮。`getVoiceHistory` 只返回语音助手对话记录：在 `watch` 之后收到的下一条真实 `user/message`（即语音转写提交的输入）与其所在回合结束时的最终 `assistant/message` 文本成对保存，另外也包含 `voiceChat` 的直接对话；普通打字聊天不记录，也不读取历史会话日志。记录持久化到 `~/.dsh/voice-loop/conversation-history.json`（上限 4000 条，含 `sessionId`、`turn`、`messageId`、`seq`、时间）。返回包含 `scope: "voice"`、`sessionCount`（不含直接对话）、`total`、`hasMore`、`nextOffset` 和当页 `messages`；默认 `limit=50`、`offset=0`，按时间降序（最新在前）返回；`offset` 增加时向更早翻页，每次可取 10 条。每条消息附带 `sessionTitle`（`readTitle`，缓存 60 秒）和 `sessionMaxTurn`，供「对话记录」弹窗显示会话标签并跳转；弹窗打开时默认加载最新 50 条并按时间降序显示；向下滚动到底部会自动每次加载 10 条更早的记录，底部按钮也可手动加载。`sessionId: "voice"` 的记录属于本地直接对话，不可点击跳转。点击会话记录会关闭弹窗、必要时用 `uiWorkspace.openSession(sessionId)` 切换会话并等待挂接完成，再按 `data-chat-turn` 找到目标：虚拟列表未渲染时先用 wheel 事件暂停自动跟随，按轮次比例与已渲染轮次范围滚动，找到后用消息文本片段精确定位并高亮。
- 轨迹与统计：`getVoiceAgentSession` 返回隐藏语音会话的 ID（未创建时为 `null`）。「对话记录」弹窗的「轨迹」「统计」tab 通过客户端 `ctx.sessions.retain` 绑定这个隐藏会话，并直接读取 DSH 原生 `uiConversation` 的 `trajectory` / `stats` 目标快照，因此与普通 DSH 会话使用同一份事件折叠和统计口径，只覆盖语音助手自己的隐藏会话，不包含路由到其他会话的任务。轨迹展示原生事件（用户输入、上下文、助手回复、工具调用与子调用、耗时）；统计按轮次/步骤展示上下文、输出、缓存命中、首 token、模型用时、输出速度、工具用时与总用时，并可展开查看每一步。
- 会话跟踪：`watches` 按 session 记录是否有新用户消息和最后一条 assistant messageId。`turn/end` 时若 watch 命中，就发 `reply` 事件；页面的 Read aloud 会读最终回复。
- 完成通知：`voiceOriginSessions` 标记由语音发起的会话（在 `watch` 时加入）；`explicitNotifySessions` 在 user/message 文本匹配「做完通知我／完成后告诉我／好了叫我」等说法时加入。`turn/end` 的 `completed` 且符合条件、且回复不会被前台直接朗读时，生成一条简短通知。`completedTurnKeys` 去重；没有客户端连接时 `pendingCompletionNotices` 最多暂存 12 条，新客户端连上后补发。
- 语音识别与路由：根据当前会话、其他会话标题、最近对话和最近 6 条本地语音对话，用 `agentDefaultModel` 所选模型在 `chat` / `current` / `session` / `new` 中判断（`chat` 时附带联网搜索词 `searchQuery` 供回退直答使用）；候选列表排除 `origin` 为 `side` / `subagent` 的隐藏会话。需要操作具体工作区会话（包括涉及交互审批的任务）时，直接点名会话或明确要求新开会话，语音回合会提交到真实 DSH 会话执行并照常记录。`chat` 为默认（普通对话、闲聊、问答），解析失败或置信度不足也回退为 `chat`；只有明确要求新开会话、点名其他会话，或明确在当前会话处理时才选择 `current`/`session`/`new`。本地 SenseVoice 做唤醒词识别。直接对话回复后的追问在 15 秒窗口内继续走同一路由。
- 声纹：本机 3dspeaker ERes2Net 16 kHz 模型，`~/.dsh/voice-loop/voiceprint.json` 保存最多 5 个模板；`speakerVerify` 用余弦相似度与多模板质心比较。`ownerVerifiedAt` 允许已确认的主人在语音任务中按较低分数继续打断（600 秒内）。
- TTS：使用已启用的 Read aloud 的 `textToSpeech`/`llm` 服务；唤醒回应与确认语按命中组的音色合成并缓存。
- 配置通过 `configEditor.edit(ctx.fiber.entry, ...)` 写回 profile 的 `cordis.patch.yml`；菜单栏切换和设置页表单共用这份配置，不再使用旧的 `~/.dsh/voice-loop/settings.json`。保存后普通字段触发插件重新加载。

## 浏览器端（client.js）

- 槽位：`conversation.input.right`（id `voice-loop`）、`conversation.composer.dock`（id `voice-loop-status`）、`plugins.row.config`（key `dsh-new-robot#voice-loop`，打开组件配置页）。
- `voice-loop-status` 状态行现在是可点击按钮：点开 `role=menu` 快捷菜单，可开始/停止语音对话、切换 `autoRead` / `showStatusText` / `completeNotifications` / `voiceControl`、重新录入声纹、打开「对话记录」弹窗，或直接打开内嵌的 `VoiceLoopSettings` 设置弹窗。「对话记录」只汇总通过语音助手提交的语音输入及其对应回复（包括直接对话和转到其他会话执行的语音操作及结果），不包含普通打字聊天，也不回填旧会话日志中无法区分来源的历史消息。弹窗打开时，新问答通过 `voiceHistory` 推送实时追加，并显示「语音助手正在思考并回答…」的等待状态。弹窗外点或按 Escape 可关闭；语音控制关闭时状态行仍保留，可再打开同一菜单重新开启。状态图标使用插件的麦克风图标（`VoiceLoopStatusIcon`），带呼吸缩放和右侧声波闪动动画；`prefers-reduced-motion` 时静止。`showStatusText=false` 时只渲染该图标（仍带 `aria-label`、可点击，按钮宽 20px），其他状态文字和下拉箭头隐藏。`data-kind="error"` 时图标渐变色和声波改为红色，并使用更快的警告呼吸动画。
- 快捷菜单和设置弹窗通过 `useDocumentPortal()` 挂到文档顶层，`position: fixed` 按入口按钮的 `getBoundingClientRect()` 定位（菜单 z-index 100000），因此能盖过右侧分栏；窗口缩放或滚动时菜单自动收起。
- `ConversationController` 持有状态机（idle / starting / recording / transcribing / submitting / waiting / reading / awake 等）、SSE 订阅、watch 提交、朗读中止和设置快照。
- `WakeEngine` 用 Web Audio 采集并做能量 VAD；把语音片段重采样为 16 kHz 单声道 PCM16 WAV，交给本机的 `sensevoice-local`。命中唤醒词后既可听唤醒词，也可直接识别请求；直接对话回复后继续 15 秒「可直接接着说」窗口，追问会再次经过路由（默认仍是直接对话，点到具体会话后则留在该会话）。
- 打断：在 waiting/reading 阶段保留监听；其他会话回复或等待阶段命中唤醒词会中止当前朗读、取消旧 watch 并处理新命令。语音助手直接对话朗读期间唤醒引擎处于 command 模式，由第二阶段智能停止控制器处理：先 duck 再根据 AEC 后的部分转写判断回声/附和声/停止词/真实请求，确认真实打断才停声并保留当前语音段；详见上文「第二阶段」。`setBargeIn` 缩短了最大片段和静音判定，语义端点可再动态调整。
- 提交走 composer 的输入动作 `setDraft()/submit()`，不直接改 DOM。有未发送草稿时拒绝语音录入，不覆盖文字。
- 朗读：`readAloud.plan()/synthesize()` 取 PCM，Web Audio 播放；`waitPlaybackDrained(player, signal)` 必须传 AbortSignal，停止时由 AbortController 中断。
- 完成通知：`notificationQueue` 依次播放；语音忙碌时将 `notificationTimer` 延后。通知播放用独立的 `AudioContext`。

## 第二阶段：全双工音频链路

### 真正的回声消除（WebRTC AEC3）
- 采集与播放共用一个 `AudioContext`。所有助手声音（语音流、朗读、通知、提示音）都经过共享 `master` 增益节点，再连到 `destination`；`master` 的输出同时作为 AEC 的 far-end 参考信号。
- `WakeEngine` 用 `vendor/aec/processor.js`（AudioWorklet）把麦克风（input 0）和播放参考（input 1）送给 vendor 的 WebRTC AEC3 WASM（`@ai-ecoverse/wasm-webrtc-audio-processing`，BSD-3-Clause/Apache-2.0，许可文件见 `vendor/aec/`）。原始麦克风关闭浏览器 AEC/NS/AGC，由 AEC3 做回声消除、噪声抑制与 VAD；AEC3 处理后的音频才进入唤醒/VAD/转写。
- 宿主提供静态路由 `/api/voice-loop/aec/{processor.js,webrtc-aec.js,webrtc-audio-processing.wasm}`。AEC 不可用（加载失败等）自动回退到浏览器 `echoCancellation: true` 路径，语音功能不中断。
- `erleDb`/`delayMs` 统计每约 0.2 秒从 Worklet 回传，控制器节流更新到状态；设置弹窗标题下显示「音频处理：实时回声消除 · ERLE x dB · 回声延迟估计 y ms」或浏览器回退状态。

### 智能停止（不是起音即停）
- `WakeEngine` 在命令模式（朗读直接对话回复期间）仍按帧上报 `onSpeechActive(totalMs)`。控制器先**压低播放音量**（`setPlaybackDuck(0.28)`，约 35ms，不停止播放）；同时唤醒引擎在语音持续期间每约 650ms 用当前累积音频做一次**部分转写**（`schedulePartial` → `onPartialTranscript`）。
- 对部分转写做分层判断：与当前朗读文本高度重合（包含或 bigram 重合 >0.6）当回声忽略；「嗯/对/好的/嗯嗯/ok」等当附和声（backchannel）忽略并恢复音量；「停/停止/等一下/别说了」等停止词或 ≥3 字的真实内容则确认打断。确认后 `stopChatReadingForBarge` 立即停止播放、向宿主发 `cancelSpeech`、使当前 `generation` 失效，但**保留唤醒引擎正在采集的语音段**和命令模式（`bargeKeepListening`），避免丢字；如果本地部分转写不可用，持续说话 ≥1100ms 作为兜底确认。
- 最终转写仍走原有 `onWakeCommand`：回声/附和声恢复音量后继续朗读；停止词只停朗读并保持 15 秒连续监听；真实请求进入正常路由。`cancelActive` 与对话结束都会把共享 master 增益恢复为 1。

### 语义轮次判断 v1（部分转写启发式）
- 正常追问/唤醒命令处于 command 模式时，同样启用部分转写；`onPartialTranscript` 根据语义完整性调整 `WakeEngine.endSilenceMs`：问句/请求/完整句（怎么样、什么、为什么、吗/呢/吧 等结尾或明确请求）降到 300ms；带「因为/然后/还有/那个/的话…」等未完成线索升到 950ms；其他按长度给 550ms 或默认 800ms。
- 这是本地的启发式语义 EoT，尚未接入训练式 EoT 模型（如 Pipecat Smart Turn v3 / Ten Turn Detection）或云端实时语音模型的 `smart_turn_v2`；后续可作为独立模块替换该启发式。说话人条件 VAD（pVAD）也仍是后续增强，目前 AEC 后 VAD 过滤噪声/回声，说话人身份仍在最终转写后由 voiceprint 验证。

### 长任务与智能等待提示
- `voiceChat` 不再保持长 HTTP 请求：记录用户输入后立即返回 `{ok:true, accepted:true, requestId}`，在后台执行隐藏 Agent 回合（或回退直答），完成后记录助手回复并广播 SSE `voiceHistory` 与 `voiceReply {requestId, ok, text|error}`。客户端先注册 `pendingVoiceReply` 再 POST，`onServerMessage` 收到匹配 `requestId` 的 `voiceReply` 后继续处理；取消时 `cancelActive` 会清掉等待。
- 等待中的语音提示（`scheduleFillers`，仅在 `autoRead` 开启时）：1.3 秒还没有回复时若任务像查询（路由 `searchQuery` 非空或包含天气/新闻/查一下等关键词）说「好的，我查一下，请稍等。」，否则说「请等一下哦，可能需要一些时间。」；仍在等待则 15 秒说「还在处理中，请再稍等一会儿哦。」，45 秒说「这个任务比较花时间，还在处理中，请稍等。」。提示通过缓存 TTS 的 `speak` 播放；真实回复到达、取消或新一轮开始时 `clearFiller` 会停止提示音并清除定时器。
- 超时预算：隐藏 Agent 单轮安全超时 30 分钟（`runVoiceAgentTurn`，超时后才回退直答）；客户端等待 `voiceReply` 40 分钟；单次 TTS 合成 60 秒；分句流式播放整体安全截止 10 分钟。当前会话/手动语音流程的等待计时延长到 30 分钟，普通 `watch` TTL 35 分钟；点名其他会话或新开会话则使用上文的无超时完成钩子。DSH 工具自身超时、权限审批/人工确认等仍按其自身规则生效；需要审批的长期任务建议点名进入对应工作区会话处理。

### 其他会话的完成钩子（notifyOnly watch）
- 点名其他会话（`session`）或要求新开会话（`new`）的语音指令：客户端 `submitRoutedTask` 先在目标会话安装 `watch { notifyOnly: true }` hook，再通过 composer 提交语音文本，随后**立即回到 idle**（`followUp:false`）——不再启动 30 分钟 `waitTimer`，也不监听 `reply` 朗读全文，不再持续跟踪会话。
- 宿主 `setWatch(sessionId, notifyOnly)` 在这种模式下不设超时定时器，也不加入 `voiceOriginSessions`（避免把该会话里其他回合的完成误通知）；`watches` 仍是轻量的全局 `session/event` 订阅条目，等“紧跟新 user/message 的那个 turn”结束。
- `turn/end` 时：若 `watch.notifyOnly` 为真，仍记录语音历史（用户语音 + 助手最终回复，供「对话记录」），但不广播 `reply`、不把 `voiceReply` 置真；以 `notifyOnlyCompletion` 触发既有的 `announceSessionCompletion`：在 `voiceControl` 与 `completeNotifications` 开启且 `reason === 'completed'` 时，生成简短摘要并广播 `completionNotice`（带 TTS 音频），客户端作为任务完成语音提醒播放。完整回复不朗读，可打开该会话查看；`completeNotifications` 关闭时只静默完成。
- 钩子是宿主内存态：插件重载或应用退出会丢失未完成 hook（会话任务本身照常继续）；需要审批/人工确认的任务按 DSH 规则处理。点名「在当前会话里处理」或手动语音按钮仍走原有等待并朗读全文的路径（等待计时 30 分钟、普通 watch TTL 35 分钟）。

## 配置

`Config` 由 schemastery 定义并用于插件页表单。`cordis.patch.yml` 提供初始值：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `hotkey` | `option+space` | 主语音快捷键，需至少一个修饰键。 |
| `voiceprintHotkey` | `control+option+v` | 重录声纹快捷键；空字符串禁用。 |
| `autoRead` | `true` | 回复自动朗读。 |
| `showStatusText` | `true` | 状态栏显示图标和状态文字；关闭后只显示可点击的动画图标。 |
| `maxSeconds` | `60` | 手动录音最长秒数（3–120）。 |
| `ackText` | `我在，请说。` | 智能回应失败时的兜底。 |
| `voiceprint` | `true` | 主人声纹验证。 |
| `voiceThreshold` | `0.6`（bundle 当前设为 `0.5`） | 声纹余弦阈值（0.3–0.95）。 |
| `completeNotifications` | `true` | 语音发起或明确要求通知的任务完成后播报。 |
| `voiceControl` | `true` | 语音控制总开关。 |
| `wakeGroups` | 三组 | `word`、`aliases`、`voice`、`language`；空数组关闭唤醒词监听。 |

`wakeGroups` 当前三组：`大肥鱼`（女声 `stella`，含同音别名）、`小胖头`（男声 `tide`，含同音别名）与 `deepseek`（英文识别 `language: en`，含常见误识别别名和短词容错，音色跟随 Read aloud 设置）。前两组 `language` 为 `zh`；`deepseek` 组会进入英文对话模式，即时应答、直接对话、等待安抚和任务完成通知均使用英文。监听时会依次尝试当前语言、各组 `language` 与 `auto`，避免中英混合唤醒词被单一语言提示漏掉。`voice` 省略时沿用 Read aloud 的音色。`language` 可选 `auto`/`zh`/`en`/`yue`/`ja`/`ko`。

设置页字段：语音控制总开关、回复后自动朗读、显示状态文字、主人声纹验证、任务完成语音提醒、声纹严格度、最长录音时间、主语音快捷键、重新录入声纹快捷键、兜底回应文字、唤醒词和同音别名（含音色/语言）。快捷菜单也有「显示状态文字」；关闭后状态栏只保留可点击的麦克风动画图标。

## 启动与数据

- 登录自启：用户级 LaunchAgent `~/Library/LaunchAgents/com.deepseek.dsh.voice-loop.plist` 用 `/usr/bin/open -g -a /Applications/DeepSeek Harness.app` 后台启动 DSH。停用可删 plist，并执行 `launchctl bootout gui/$(id -u)/com.deepseek.dsh.voice-loop`。
- 数据：`~/.dsh/voice-loop/voiceprint.json`（声纹模板）、`conversation-history.json`（语音对话记录）、`voice-agent-session.json`（隐藏语音 Agent 会话 ID）；模型在 `~/.dsh/voice-loop/models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx`（约 38 MB，本地推理）。
- 依赖 DSH 的「语音输入」与「朗读」插件（唤醒词由本地 SenseVoice 识别）；需要联网查询时使用 DSH 的 web 搜索服务；唤醒词监听只在 DSH 桌面应用打开时工作，需要麦克风权限。

## 隐私与计费边界

- 唤醒词匹配使用本机 SenseVoice；声纹比对在本机 Host 完成，声纹模板只保存在本机；AEC3 回声消除在浏览器本地运行（vendor WASM），不上传音频做回声处理。
- 唤醒后的识别使用 DSH「语音输入」当前选定的服务，自动朗读使用 DSH「朗读」插件，语音助手直接对话的 LLM/TTS 与联网搜索使用你配置的 DSH 提供方：这些请求可能发送到相应服务商并产生费用，具体以 DSH 配置与各服务商规则为准。
- 智能应声、路由、等待时的语音提示以及完成通知摘要会调用当前模型/ TTS；隐藏语音 Agent 会使用 DSH 标准工具（可能读写文件、运行命令、访问网络或处理其他会话），其能力与审批/沙箱规则由 DSH 及当前会话权限决定。语音历史与声纹保存在本机 `~/.dsh/voice-loop/`。
- 关闭插件会结束辅助进程、释放麦克风并关闭事件连接；不会删除模型、凭据或原设置；如需清除本地数据可手动删除 `~/.dsh/voice-loop/` 下对应文件。
- 内置「语音输入」「朗读」等 DSH 插件的启用方式、凭据与计费不在本插件范围内。

## 开发与排查

- 语法检查：`node --check index.js && node --check client.js`。
- Swift 辅助程序由 `helper/voice-hotkey.swift` 编译到 `bin/voice-hotkey`（swiftc -O）。
- 故障排查：确认底部显示「请先唤醒· 或按 ⌥Space」；唤醒词是否可用取决于本地 SenseVoice 模型；「语音输入」/「朗读」需启用并有可用凭据；先检查输入框草稿、热键是否被占用、麦克风权限与声纹阈值。
- 语音偶尔听错是同音字误差，可在唤醒词组里补别名；声纹阈值过高会把主人拒掉，过低会误使别人被打断。

## 许可证

本项目自有代码采用 **MIT License**，版权归 bmd080 <bmd080@163.com> 所有；完整文本见 [LICENSE](LICENSE)。

内置的第三方组件保留其原始许可：`vendor/aec/` 中的 WebRTC AEC3 WebAssembly 封装（BSD-3-Clause 与 Apache-2.0）详见 `vendor/aec/LICENSE` 与 `vendor/aec/THIRD-PARTY-NOTICES.md`。
