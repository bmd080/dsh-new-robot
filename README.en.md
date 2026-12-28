# Voice assistant (dsh-new-robot)

[中文](README.md) | English

**Turn DSH into a voice companion that is always there when you call.**

Say “Dafeiyu”, “Xiaopangtou”, or the English wake word “deepseek” — or press ⌥Space — and start asking questions or giving tasks. Replies are read aloud and streamed sentence by sentence, and you can follow up directly within 15 seconds. Everyday questions are handled by a hidden agent without cluttering your workspace. Hands-on tasks can be handed to a named or new session, with a spoken summary when they finish (this can be disabled in settings). When auto-read is on, the assistant also gives spoken reassurance while long tasks are running.

- **Cut in like a conversation**: on speakers, WebRTC AEC3 cancels echo. The assistant first lowers playback volume, then stops only after confirming a real request. Backchannels such as “嗯” or “好的” do not interrupt reading.
- **No need to wake it again**: keep speaking within 15 seconds. Owner voiceprint verification, custom wake words, voices, and languages are supported.
- **It actually gets work done**: the hidden agent can use standard DSH tools such as web search, files, and commands. After handing a task to another session, you do not have to watch it — the voice assistant returns to standby immediately. The `deepseek` wake group switches to English conversation mode: acknowledgements, direct replies, waiting prompts, and completion notices use English.

> This version is still being refined. Currently, only **macOS (Apple Silicon)** is supported. It requires DSH 0.4.0-rc.1 or a compatible version, with DSH's **Voice input** and **Read aloud** plugins enabled. See installation and configuration below.

The concise user guide is [docs/USAGE.md](docs/USAGE.md) (Chinese: [docs/USAGE.zh.md](docs/USAGE.zh.md)); `locale/*.json` selects the right guide through `meta.detail`. This file describes the project and its implementation.

## Installation and usage

### Requirements

- **macOS on Apple Silicon**: `bin/voice-hotkey` is a macOS arm64 executable; other platforms are not supported yet.
- **DSH 0.4.0-rc.1 or a compatible version** (see `engines.dsh` in `package.json`).
- Enable DSH's built-in **Voice input** and **Read aloud** plugins, and configure the corresponding recognition and synthesis services (local or cloud, depending on your DSH setup).
- Enable DSH web search for live lookups such as weather and news.
- Allow microphone access on first use. Voiceprint verification is enabled by default and can be re-recorded.

### Installation steps

1. **After marketplace listing**: open **Plugins → Discover** in DSH, search for “语音助手 / Voice assistant”, and install and enable it.
2. **Install from a local directory**: open **Plugins → Add plugin** in DSH and choose this repository directory; or install the package with DSH's plugin manager.
3. After installation, open **Plugins → Voice assistant → Components → Configure Voice assistant** to set the hotkeys, wake words, voiceprint, auto-read, and completion voice notices. See the [English guide](docs/USAGE.md) / [中文使用说明](docs/USAGE.zh.md) for details.
4. Once the bottom status shows “请先唤醒· 或按 ⌥Space”, say a wake word or press the hotkey. First use guides you through voiceprint enrollment.

### Files and data

- Local state: `~/.dsh/voice-loop/voiceprint.json` (voiceprint), `~/.dsh/voice-loop/conversation-history.json` (voice conversation history), and `~/.dsh/voice-loop/voice-agent-session.json` (ID of the hidden voice agent session).
- Model file: `~/.dsh/voice-loop/models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx` (about 38 MB, used for local voiceprint inference).
- The voice assistant's hidden session (`origin: "side"`) is stored in DSH's session store, but it does not appear in the workspace sidebar or in session-routing candidates.
- Data is kept locally by default. Removing the plugin does not automatically delete these files; you can remove them manually.

### Author and community

- Author: bmd080
- Email: [bmd080@163.com](mailto:bmd080@163.com)
- Issues: [GitHub Issues](https://github.com/bmd080/dsh-new-robot/issues)
- WeChat group “DSH 语音助手”:

![DSH Voice Assistant WeChat group QR code](assets/wechat-group-qr.jpg)

(The WeChat QR code may expire or need updating; email is the more reliable first contact.)

## Technology stack

- **DSH plugin framework**: the Host half is a Node.js (ESM) Cordis plugin. The browser half is loaded through DSH's Client module, builds components with React `createElement`, and registers UI slots.
- **Communication**: same-origin HTTP, Server-Sent Events (SSE / `EventSource`), Fetch, and AbortController. The Host launches the native helper with `child_process` and communicates over JSON lines on stdin/stdout.
- **Browser audio**: Web Audio API (`AudioContext`, `OfflineAudioContext`, `ScriptProcessorNode`) and `navigator.mediaDevices.getUserMedia`; RMS voice activity detection, resampling, and PCM16 WAV encoding are implemented locally.
- **Speech recognition**: uses the DSH Voice input plugin; local SenseVoice handles wake-word and request transcription.
- **Voiceprint**: `sherpa-onnx-node` loads a 3D-Speaker ERes2Net ONNX model at 16 kHz to extract voiceprint vectors, then compares them by cosine similarity.
- **LLM and speech synthesis**: DSH `llm` / `agentDefaultModel` generate replies, acknowledgements, session routing, and completion summaries. DSH `textToSpeech` (Read aloud) uses DeepSeek TTS; `stella` is female and `tide` is male.
- **Native macOS**: Swift and AppKit (`NSStatusItem` menu-bar icon and menu), Carbon global hotkeys, NSEvent global monitoring, and a CGEvent tap fallback. A LaunchAgent handles login autostart.
- **Configuration and storage**: `@deepseek-ai/schemastery` defines `Config` and projects it to JSON Schema; DSH `configEditor` writes configuration back to the profile YAML. Voiceprint data is stored in a local JSON file.

## Directory layout

- `index.js` — Host plugin: configuration, HTTP/SSE, hotkey helper process, voiceprint, routing, TTS, and session completion notices.
- `client.js` — Browser module: recording, local wake-word listening, submission, read-aloud, notification playback, settings UI, and toolbar/status slots.
- `helper/voice-hotkey.swift` — macOS helper source; compiled to `bin/voice-hotkey`. Handles global hotkeys, the recording hotkey, the menu-bar whale icon, and the settings menu.
- `cordis.patch.yml` — default configuration layer for the bundle (inserts the `voice-loop` row).
- `locale/zh.json`, `locale/en.json` — localized display names, descriptions, and detail-document paths.
- `docs/USAGE.zh.md`, `docs/USAGE.md` — standalone user guides.
- `assets/deepseek-whale-white@2x.png`, `icon.svg` — menu-bar and plugin icons; `assets/wechat-group-qr.jpg` — community QR code.
- `vendor/aec/` — WebRTC AEC3 WASM and license files; `LICENSE` — project MIT license.

## Runtime flow

1. The Host starts `bin/voice-hotkey`, reads JSON lines from its stdout, and writes settings to its stdin.
2. The Host keeps an authenticated same-origin SSE connection at `/api/voice-loop/events` and receives page actions at `/api/voice-loop/action`.
3. `client.js` registers the Voice conversation button and bottom status row in the conversation UI; the `plugins.row.config` slot provides the plugin configuration page.
4. When the user says a wake word, the browser records and transcribes the audio, then routing decides what to do. Ordinary conversation goes through `voiceChat`; the voice assistant calls the model directly and records the exchange only in voice history. Only an explicit request for a new session, a named session, or the current session switches to a real DSH session and submits through the composer. The Host uses `watch` to remember the submitted session. Pressing ⌥Space or clicking the composer voice button acts on the current session directly.
5. The Host listens to `session/event` (`user/message`, `assistant/message`, `turn/end`). At the end of the watched turn, it sends the reply's messageId to the page, which uses Read aloud to speak it. Voice-originated tasks, or tasks where the user asked to be told when done, can also trigger a spoken completion notice.

## Host (`index.js`)

- Exports `apply(ctx, rawConfig)`, `inject`, and `Config` generated from `@deepseek-ai/schemastery`. Failed configuration validation prevents the plugin from mounting.
- HTTP endpoints: `GET /api/voice-loop/events` pushes `hello`, `settings`, `reply`, `notice`, `helper`, and other events. `POST /api/voice-loop/action` handles recording state, watches, read-aloud, voiceprint, routing, and configuration saves.
- Main actions: `watch`, `cancelWatch`, `focus`, `listening`, `ack`, `wakeReply`, `speak`, `routeCommand`, `speakerStatus`, `speakerVerify`, `speakerEnroll`, `speakerReset`, `voiceChat`, `speakStream`, `cancelSpeech`, `getVoiceHistory`, `getVoiceAgentSession`, `getPluginConfig`, `updatePluginConfig`, and `ping`.
- `voiceChat` handles ordinary voice conversation. Its main path is a **hidden DSH agent session dedicated to voice**. `ensureVoiceAgent` resolves the `standard` preset, mounts its standard toolset, and creates the session with `ctx.agents.create({ meta: { origin: 'side', parentSession, agentPreset: 'standard', cwd }, agentOptions, setup })`. The session ID is persisted in `~/.dsh/voice-loop/voice-agent-session.json`; later calls or plugin reloads resume the same session with `ctx.agents.resume({ resumeSessionId, ... })`, preserving context. `origin: "side"` sessions are excluded by the sidebar's `sessionVisible` check and by routing candidates, along with `subagent`. `runVoiceAgentTurn` sends a prompt through `ctx.sessionController.prompt`, tracks its own turn via `source.rpcId`, waits for `turn/end`, and takes the last non-empty `assistant/message`. The hidden agent therefore has the standard toolset (web search, files, commands, and more) and can answer live questions such as weather. Replies are cleaned of Markdown before being read aloud.
- When the `deepseek` group initiated the turn, `voiceChat` passes `language: "en"` through to the hidden agent or the fallback generator. Acknowledgement calls, routing hints, waiting fillers, and completion notices also switch to English for that group. After the turn, both the user input and assistant reply are recorded under `sessionId: "voice"`, and an SSE `voiceHistory` event refreshes any open conversation-history dialog.
- `voiceChat` no longer holds a long HTTP request. It records the user's input and immediately returns `{ ok: true, accepted: true, requestId }`. The hidden agent turn runs in the background, then records the reply and broadcasts SSE `voiceHistory` and `voiceReply { requestId, ok, text|error }`. If the hidden agent fails, the fallback `generateVoiceChatReply` uses the current session's model (or `agentDefaultModel`), recent local voice context, and `ctx.web.search` for time-sensitive queries, with the current Beijing time in its system prompt. The fallback uses English prompts in English mode as well.
- Spoken replies stream over SSE. The client obtains a `streamId` and posts `speakStream`; the Host uses `splitSpeechChunks` to split the reply into short clauses, calls TTS for each chunk, and emits `voiceStream` events (`start`, `chunk` with base64 PCM and sample rate, `end`/`error`). The client reuses a `createPcmPlayer` and appends PCM as it arrives. `cancelSpeech` marks the stream cancelled so remaining chunks are not synthesized or sent.
- The ordinary chat route has a fast path: when the transcript has no new-session/session-specific wording and no visible session title, it goes straight to `chat` without an extra routing LLM call. During direct voice-assistant reading, short backchannels such as “嗯”, “对”, “好的”, “嗯嗯”, “ok”, and “yes” are ignored rather than interrupting or starting a new turn.
- `getVoiceHistory` returns only voice-assistant history: a `user/message` received after a `watch` call and the final `assistant/message` of its turn are stored as a pair, plus direct `voiceChat` exchanges. Ordinary typed chat is not included, nor are old session logs scraped. History is persisted to `~/.dsh/voice-loop/conversation-history.json` (up to 4000 entries; each includes `sessionId`, `turn`, `messageId`, `seq`, and time). Pagination returns `scope: "voice"`, `sessionCount`, `total`, `hasMore`, `nextOffset`, and page `messages` (newest first; the dialog loads 50 entries initially and automatically loads 10 more each time the list is scrolled to the bottom). Session titles are attached for the history dialog and jumping to a session; `sessionId: "voice"` entries are direct voice-assistant conversations without a session jump target.
- Trajectory and statistics: `getVoiceAgentSession` returns the hidden voice session ID (`null` before it is created). The Trajectory and Statistics tabs in the conversation-history dialog retain that hidden session through the client `ctx.sessions.retain` and read the native DSH `uiConversation` `trajectory` / `stats` target snapshots directly. They therefore use the same event folding and metric semantics as an ordinary DSH conversation, scoped only to the voice assistant’s own hidden session and excluding tasks routed to other sessions. Trajectory shows native events (user input, context, assistant replies, root and child tool calls, durations); Statistics shows per-turn and per-step context, output, cache hit, first token, model time, output speed, tool time, and total time, with expandable steps. Conversation still shows the voice-request history described above.
- Session watches: `watches` tracks each session, whether a new user message was seen, and the latest assistant messageId. When a watched turn ends, the Host emits `reply`; the page reads the final message aloud.
- Completion notices: `voiceOriginSessions` marks sessions started by voice (added when watching). `explicitNotifySessions` is also set when user text matches phrases such as “做完通知我／完成后告诉我／好了叫我” (or English “tell me when done”). When a watched turn ends with `completed` and the reply will not be read aloud in the foreground, the Host generates a short notice. `completedTurnKeys` deduplicates notices; up to 12 pending notices are kept for when no client is connected. Notices use English when the waking group was `deepseek` and a watch carries that language.
- Speech recognition and routing: using the current session, other visible session titles, recent conversation, and the last six local voice exchanges, the routing model selects `chat` / `current` / `session` / `new` (with a `searchQuery` for fallback direct answers when `chat` is selected). `side` and `subagent` sessions are excluded from candidates. `chat` is the default for ordinary conversation, including when parsing fails or confidence is low. When a real workspace session is explicitly requested (including approval-needed work), the transcript is submitted there and recorded normally. Local SenseVoice handles wake-word recognition. After a direct reply, the 15-second follow-up window keeps using the same routing rules.
- Voiceprint: the local 3dspeaker ERes2Net model at 16 kHz, with templates stored in `~/.dsh/voice-loop/voiceprint.json`; `speakerVerify` compares the normalized multi-template centroid by cosine similarity. `ownerVerifiedAt` lets a previously verified owner use a lower score while interrupting a voice task for a short period (600 seconds).
- TTS: uses the enabled Read aloud `textToSpeech` service. Wake acknowledgements and confirmations use the matched group's voice and are cached.
- Configuration is written back to the profile's `cordis.patch.yml` through `configEditor.edit(ctx.fiber.entry, ...)`. The menu-bar toggles and the settings dialog share that configuration; the old `~/.dsh/voice-loop/settings.json` is no longer used. Saving a normal field reloads the plugin.

## Browser half (`client.js`)

- Slots: `conversation.input.right` (id `voice-loop`), `conversation.composer.dock` (id `voice-loop-status`), and `plugins.row.config` (key `dsh-new-robot#voice-loop`, opening the component configuration page).
- The `voice-loop-status` row is a clickable menu (`role=menu`): start or stop voice conversation, toggle `autoRead`, `showStatusText`, `completeNotifications`, and `voiceControl`, re-record the voiceprint, open the conversation-history dialog, or open the inline `VoiceLoopSettings` dialog. History contains only voice inputs and their corresponding replies, including direct chat and voice-driven work in other sessions — not ordinary typed chat, and not old logs where voice and typed input cannot be distinguished. While the dialog is open, new exchanges and a thinking/waiting state update live through `voiceHistory`. Click outside or press Escape to close. When voice control is off, the row remains available to reopen the menu. The status icon uses the plugin's microphone glyph with breathing scale and sound-wave animation; `prefers-reduced-motion` disables motion. With `showStatusText=false`, only the icon remains (still clickable and labelled, 20px wide). `data-kind="error"` switches the icon gradient and waveform to red with a faster warning animation.
- The quick menu and settings dialog portal to the document root via `useDocumentPortal()` and position with `position: fixed` from the trigger's `getBoundingClientRect()` (menu z-index 100000), so they overlay side panes. The menu closes on resize or scroll.
- `ConversationController` owns the state machine (idle / starting / recording / transcribing / submitting / waiting / reading / awake and error states), SSE subscription, watch submission, playback cancellation, and settings snapshots.
- `WakeEngine` captures audio with Web Audio, runs frame-level VAD, resamples speech segments to 16 kHz mono PCM16 WAV, and sends them to local `sensevoice-local`. When a wake phrase matches, it can start listening for a command or keep the rest of the same utterance as the request. On wake listening it tries the current language, each group's `language`, and `auto`, so mixed Chinese/English wake-word groups are not limited by a single language hint. The `deepseek` group also has known misrecognition aliases and whole-utterance short variants. After a direct reply, the 15-second follow-up window remains available; follow-ups re-enter routing (default `chat`).
- Interruptions: listening continues during `waiting`/`reading`. A wake word while waiting or during another session's reading cancels playback, clears the old watch, and handles the new command. During direct voice-assistant reading the wake engine runs in command mode, where the echo-cancelled partial transcript is classified before playback stops; the engine keeps recording the current utterance and stays in command mode to avoid clipping the new request. `setBargeIn` shortens the maximum segment and silence timeout, and semantic endpointing adjusts them dynamically.
- Submission uses the composer's `setDraft()` / `submit()` input actions, never direct DOM mutation. Voice input refuses to start when an unsent draft exists, so text is never overwritten.
- Read-aloud uses `readAloud.plan()` / `synthesize()` for PCM playback through Web Audio. `waitPlaybackDrained(player, signal)` requires an AbortSignal; stopping aborts through an AbortController.
- Completion notices: `notificationQueue` plays notices in order, delaying them while voice work is active. Notice playback uses a separate `AudioContext`.

## Phase 2: full-duplex audio path

### Real echo cancellation (WebRTC AEC3)

- Capture and playback share one `AudioContext`. All assistant sounds (speech streams, read-aloud, notifications, and chimes) pass through a shared `master` gain node before `destination`; the `master` output is also the far-end reference for AEC.
- `WakeEngine` loads `vendor/aec/processor.js` as an AudioWorklet and feeds the microphone (input 0) plus playback reference (input 1) to the vendored WebRTC AEC3 WASM (`@ai-ecoverse/wasm-webrtc-audio-processing`, BSD-3-Clause / Apache-2.0; licenses in `vendor/aec/`). Browser AEC/NS/AGC is disabled on the raw microphone; AEC3 handles echo cancellation, noise suppression, and VAD. Only AEC3-processed audio reaches wake-word detection and transcription.
- The Host serves `/api/voice-loop/aec/{processor.js,webrtc-aec.js,webrtc-audio-processing.wasm}`. If AEC is unavailable (for example, module load failure), the plugin falls back to the browser's `echoCancellation: true` path without interrupting voice features.
- `erleDb` and `delayMs` arrive from the Worklet about every 0.2 seconds; the controller throttles status updates. The settings dialog shows the active mode and metrics, for example `real-time echo cancellation · ERLE 0.2 dB · echo delay estimate 8 ms`.

### Smart stopping (not stop-on-any-sound)

- In command mode during direct-reply reading, `WakeEngine` reports `onSpeechActive(totalMs)`. The controller first ducks playback volume (`setPlaybackDuck(0.28)`, about 35 ms) without stopping it. While speech continues, the wake engine performs a **partial transcription** of the accumulated audio about every 650 ms (`schedulePartial` → `onPartialTranscript`).
- Partial transcripts are classified: text closely overlapping the current spoken reply (containment or bigram overlap > 0.6) is treated as echo and ignored; backchannels such as “嗯/对/好的/嗯嗯/ok” are ignored and volume is restored; stop commands such as “停/停止/等一下/别说了” or real content of at least three characters confirm an interruption. On confirmation, `stopChatReadingForBarge` stops playback immediately, sends `cancelSpeech` to the Host, and invalidates the current `generation`, while **keeping the utterance the wake engine is already capturing** and command mode (`bargeKeepListening`) so no words are lost. If partial transcription is unavailable, sustained speech for at least 1100 ms is the fallback confirmation.
- Final transcription still flows through `onWakeCommand`: ignored echo/backchannels restore volume and reading; stop words stop reading and keep the 15-second follow-up window; real requests go through normal routing. `cancelActive` and conversation end also restore the shared master gain to 1.

### Semantic endpointing v1 (partial-transcript heuristics)

- In command mode, `onPartialTranscript` adjusts `WakeEngine.endSilenceMs` by semantic completeness: questions, requests, and complete sentences go to 300 ms when they end with cues such as 怎么样、什么、为什么、吗、呢、吧 or contain a clear request; unfinished cues such as 因为、然后、还有、那个、的话 raise it to 950 ms; otherwise length gives 550 ms or the default 800 ms.
- This is a local heuristic semantic end-of-turn detector, not a trained EoT model (such as Pipecat Smart Turn v3 / Ten Turn Detection) or cloud real-time `smart_turn_v2`. It can later be replaced by a separate module. Speaker-conditioned VAD (pVAD) is also a future enhancement; for now AEC + VAD filters noise and echo, and speaker identity is verified by the voiceprint after the final transcript.

### Long tasks and spoken waiting prompts

- `voiceChat` returns as soon as the input is accepted and runs the hidden agent turn (or fallback) in the background. The finished answer is recorded and sent via SSE `voiceHistory` and `voiceReply`. While waiting, `scheduleFillers` can speak short updates; at 1.3 seconds it chooses a lookup-style acknowledgement if `searchQuery` is present or the request looks like a lookup, otherwise a generic “this may take a moment”. At 15 seconds it says it is still processing, and at 45 seconds it notes the task is taking longer. Real replies, cancellation, or a new turn call `clearFiller` to stop those timers and audio.
- In English mode these fillers use English lines such as “Let me look that up for you. One moment.”, “One moment, this may take a little while.”, “Still working on it. Please give me a moment.”, and “This is taking a little longer. I'm still working on it, thanks for waiting.”
- Timeout budgets: the hidden agent turn has a 30-minute safety timeout; the client waits up to 40 minutes for `voiceReply`; a single TTS synthesis has 60 seconds; streamed chunk playback has a 10-minute safety deadline. Current-session/manual voice waits use 30 minutes, and a normal `watch` TTL is 35 minutes. Named or new sessions use the no-timeout completion hook below. DSH tool timeouts, permissions, and manual approvals still follow DSH's own rules; long tasks that need approvals should be sent to a real workspace session.

### Completion hooks for other sessions (`notifyOnly` watch)

- For commands sent to a named session (`session`) or a new session (`new`), the client's `submitRoutedTask` first installs `watch { notifyOnly: true }` on the target, submits the transcript through the composer, and then **returns to idle immediately** (`followUp: false`). It does not start the 30-minute `waitTimer`, does not read the full reply, and does not keep tracking the session.
- With `notifyOnly`, `setWatch(sessionId, notifyOnly, language)` sets no timeout and does not add the session to `voiceOriginSessions`, avoiding notices for unrelated turns in that session. `watches` remains a lightweight global `session/event` listener waiting for the turn that follows the new `user/message`.
- At `turn/end`, a `notifyOnly` watch still records voice history (the user input and final assistant reply for the History dialog) but does not broadcast `reply` or set `voiceReply`. It triggers `announceSessionCompletion` via `notifyOnlyCompletion`: when `voiceControl` and `completeNotifications` are on and `reason === 'completed'`, the Host generates a short summary and broadcasts `completionNotice` with TTS audio. The full reply is not read aloud; open the session to see it. With `completeNotifications` off, the hook is silent.
- Hooks live in Host memory: reloading the plugin or exiting DSH loses unfinished hooks (the session's work continues). Tasks needing interactive approval follow DSH rules. “In this session” commands and the manual voice button still use the normal wait-and-read-full-reply path (30-minute wait, 35-minute normal watch TTL).

## Configuration

`Config` is defined with schemastery for the plugin settings form. `cordis.patch.yml` supplies initial values:

| Field | Default | Description |
| --- | --- | --- |
| `hotkey` | `option+space` | Main voice shortcut; needs at least one modifier. |
| `voiceprintHotkey` | `control+option+v` | Re-record voiceprint shortcut; empty string disables it. |
| `autoRead` | `true` | Read replies aloud automatically. |
| `showStatusText` | `true` | Show icon and status text in the status row; when off, only the clickable animated icon remains. |
| `maxSeconds` | `60` | Maximum manual recording length in seconds (3–120). |
| `ackText` | `我在，请说。` | Fallback acknowledgement when the smart reply fails. English mode uses its own built-in English fallback. |
| `voiceprint` | `true` | Owner voiceprint verification. |
| `voiceThreshold` | `0.6` (bundle currently sets `0.5`) | Voiceprint cosine threshold (0.3–0.95). |
| `completeNotifications` | `true` | Speak a completion notice for voice-originated or explicitly notify-me tasks. |
| `voiceControl` | `true` | Master switch for voice control. |
| `wakeGroups` | Three groups | `word`, `aliases`, `voice`, `language`; an empty array disables wake listening. |

The current three `wakeGroups` are `大肥鱼` (female `stella`, with homophone aliases), `小胖头` (male `tide`, with homophone aliases), and `deepseek` (English recognition `language: en`, with common misrecognition aliases and short-word fallback; its voice follows the Read aloud setting). The first two use `language: zh`; the `deepseek` group enters English conversation mode, so acknowledgements, direct replies, waiting prompts, and completion notices use English. Wake listening tries the current language, each group's `language`, and `auto`, so mixed Chinese/English wake groups are not missed because of a single language hint. `voice` omitted or empty follows the Read aloud voice. `language` accepts `auto`, `zh`, `en`, `yue`, `ja`, or `ko`.

Settings users can change: voice control master switch, read replies aloud, show status text, owner voiceprint verification, completion voice notice, voiceprint strictness, maximum recording length, main voice shortcut, re-record voiceprint shortcut, fallback acknowledgement, and wake words with aliases, voice, and language. The quick menu also has “Show status text”; when off, the status row keeps only the clickable animated microphone icon.

## Startup and data

- Login autostart: the user-level LaunchAgent `~/Library/LaunchAgents/com.deepseek.dsh.voice-loop.plist` runs `/usr/bin/open -g -a /Applications/DeepSeek Harness.app` to start DSH in the background. To disable it, remove the plist and run `launchctl bootout gui/$(id -u)/com.deepseek.dsh.voice-loop`.
- Data: `~/.dsh/voice-loop/voiceprint.json` (voiceprint templates), `conversation-history.json` (voice history), and `voice-agent-session.json` (hidden agent session ID). The model lives at `~/.dsh/voice-loop/models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx` (about 38 MB, local inference).
- Dependencies: DSH Voice input and Read aloud (wake phrases are recognized by local SenseVoice); live lookups use DSH's web search service. Wake listening runs while the DSH desktop app is open and needs microphone permission.

## Privacy and billing boundaries

- Wake-word matching uses local SenseVoice. Voiceprint comparison runs in the local Host and templates stay on this machine. AEC3 echo cancellation runs locally in the browser (vendored WASM) and does not upload audio for echo processing.
- After waking, recognition uses the service currently selected in DSH Voice input; read-aloud uses DSH Read aloud. Direct voice-assistant LLM/TTS and web search use the DSH providers you configured; these requests may reach those providers and incur charges under their terms.
- Smart acknowledgements, routing, waiting prompts, and completion summaries use the current model/TTS. The hidden voice agent can use standard DSH tools (files, commands, network, other sessions); permissions, approvals, and sandbox rules come from DSH and the current session. Voice history and voiceprints live locally under `~/.dsh/voice-loop/`.
- Disabling the plugin stops the helper process, releases the microphone, and closes event connections. It does not delete models, credentials, or settings. Delete the relevant files under `~/.dsh/voice-loop/` manually to remove local data.
- Enabling and paying for built-in DSH plugins such as Voice input and Read aloud is outside this plugin's scope.

## Development and troubleshooting

- Syntax checks: `npm run check` (or `node --check index.js && node --check client.js`).
- Build the Swift helper from `helper/voice-hotkey.swift` into `bin/voice-hotkey` (`swiftc -O`).
- Troubleshooting: confirm the bottom status says “请先唤醒· 或按 ⌥Space”; wake-word availability depends on the local SenseVoice model; Voice input and Read aloud must be enabled and have usable credentials. Check for unsent draft text, occupied hotkeys, microphone permission, and the voiceprint threshold.
- Occasional misrecognized words are homophone errors; add aliases to the wake group. A threshold that is too high rejects the owner; one that is too low lets other speakers interrupt.
## License

Project-owned code is released under the **MIT License**, copyright bmd080 &lt;bmd080@163.com&gt;. The full text is in [LICENSE](LICENSE).

Third-party components keep their original licenses. The WebRTC AEC3 WebAssembly wrapper in `vendor/aec/` is BSD-3-Clause / Apache-2.0; see `vendor/aec/LICENSE` and `vendor/aec/THIRD-PARTY-NOTICES.md`.
