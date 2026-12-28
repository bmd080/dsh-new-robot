/**
 * Browser half of the voice loop.
 *
 *   global hotkey (Host) -> this page records -> speech.transcribe()
 *   -> composer inputActions.setDraft()/submit() -> Host watches the turn
 *   -> readAloud.plan()/synthesize() -> Web Audio playback
 *
 * It deliberately uses the composer's normal submission action and the
 * installed voice-input / read-aloud Remote APIs instead of private DOM.
 */
window.__ModuleLoader__.load({
  id: 'dsh-new-robot',
  factory(require) {
    const React = require('react')
    let MarkdownText = null
    let UserMessageBubble = null
    try {
      const primitives = require('@deepseek-ai/dsh-client-ui-primitives/client')
      MarkdownText = primitives.MarkdownText ?? null
      UserMessageBubble = primitives.UserMessageBubble ?? null
    } catch {}
    const h = React.createElement
    const NS = 'voice-loop'
    const EVENTS_PATH = '/api/voice-loop/events'
    const ACTION_PATH = '/api/voice-loop/action'
    const VOICE_CHAT_SESSION_ID = 'voice'

    const zh = {
      label: '语音对话',
      'label.idle': '语音对话',
      'label.starting': '请求麦克风…',
      'label.recording': '结束并发送',
      'label.transcribing': '识别中…',
      'label.submitting': '提交中…',
      'label.waiting': '等待回复…',
      'label.reading': '停止朗读',
      'label.awake': '已唤醒，请说…',
      'markdown.copy': '复制',
      'markdown.copied': '复制成功',
      'markdown.codeBlock': '代码块',
      'markdown.wrap': '自动换行',
      'markdown.unwrap': '取消自动换行',
      'markdown.footnotes': '脚注',
      dismiss: '关闭',
      'dock.starting': '正在请求麦克风… 再按 {hotkey} 取消',
      'dock.recording': '正在听… 再按 {hotkey} 结束并发送',
      'dock.transcribing': '正在识别… 再按 {hotkey} 取消',
      'dock.submitting': '正在提交…',
      'dock.waiting': '等待助手回复… 再按 {hotkey} 取消',
      'dock.reading': '正在朗读回复… 再按 {hotkey} 停止',
      'dock.wakeStarting': '正在启动唤醒词监听…',
      'dock.wakeWatching': '请先唤醒· 或按 {hotkey}',
      'dock.awake': '已唤醒，请说你的请求… 再按 {hotkey} 取消',
      'dock.followUp': '正在听你说话… 可以直接接着说',
      'notice.microphonePermission': '麦克风权限被拒绝。请在系统设置 → 隐私与安全性 → 麦克风中允许使用麦克风。',
      'notice.microphoneUnavailable': '无法使用麦克风：{message}',
      'notice.noDevice': '没有找到可用的麦克风。',
      'notice.emptyTranscript': '没有识别到语音，请再试一次。',
      'notice.tooShort': '录音太短，请说长一点，再按 {hotkey} 结束。',
      'notice.locked': '输入框现在不可用，请稍后再试。',
      'notice.draftNotEmpty': '输入框里已有草稿。请先发送或清空它，再使用语音对话。',
      'notice.noSession': '没有找到当前会话。',
      'notice.sttUnavailable': '语音识别服务不可用。请确认「语音输入」插件已启用并准备好识别服务。',
      'notice.sttFailed': '语音识别失败：{message}',
      'notice.hostUnavailable': '无法通知语音循环服务。识别结果已放进草稿，请手动发送。',
      'notice.ttsUnavailable': '朗读不可用。请确认「朗读」插件已启用，并已登录 DeepSeek 或配置 API Key。',
      'notice.ttsFailed': '朗读失败：{message}',
      'notice.noReadableText': '这条回复没有可朗读的文字。',
      'notice.waitTimeout': '没有等到助手回复，已取消这次语音对话。',
      'notice.replyFailed': '助手没有生成可朗读的回复（{reason}）。',
      'notice.hotkeyFailed': '全局热键不可用：{message}。仍可点击工具栏的「语音对话」按钮。',
      'notice.hotkeyConfig': '全局热键配置无效：{message}。仍可点击工具栏的「语音对话」按钮。',
      'notice.connection': '无法连接语音对话服务。请检查插件是否已启用，然后刷新页面重试。',
      'notice.cancelled': '已取消语音对话。',
      'notice.wakeUnavailable': '唤醒词监听不可用：{message}。可以继续用 {hotkey} 或点「语音对话」。',
      'notice.wakeFailed': '唤醒词识别失败：{message}。可以继续用 {hotkey}。',
      'notice.wakeAckFailed': '唤醒语音回复播放失败：{message}。请直接说你的请求。',
      'notice.routeFailed': '没判断出该在哪个 DSH 会话里处理，这次没有提交。请明确说出会话名，或切到目标会话后再叫我。',
      'notice.chatFailed': '语音助手回答失败：{message}',
      'notice.enrolling': '正在重新录入声纹：请自然说一句话（已录 {detail}/3）。',
      'notice.enrollingTimeout': '重新录入声纹超时，已取消。下一次说「大肥鱼」时会重新自动建档。',
      'notice.voiceprintResetFailed': '重新录入声纹失败：{message}',
      'notice.voiceControlOff': '大肥鱼语音控制已关闭。点击菜单栏的鲸鱼图标，在菜单里重新开启。',
      'title': '语音对话（{hotkey}）',
    }

    const en = {
      label: 'Voice loop',
      'label.idle': 'Voice loop',
      'label.starting': 'Requesting microphone…',
      'label.recording': 'Stop and send',
      'label.transcribing': 'Transcribing…',
      'label.submitting': 'Submitting…',
      'label.waiting': 'Waiting for reply…',
      'label.reading': 'Stop reading',
      'label.awake': 'Awake — speak…',
      'markdown.copy': 'Copy',
      'markdown.copied': 'Copied',
      'markdown.codeBlock': 'Code block',
      'markdown.wrap': 'Wrap',
      'markdown.unwrap': 'Unwrap',
      'markdown.footnotes': 'Footnotes',
      dismiss: 'Dismiss',
      'dock.starting': 'Requesting the microphone… press {hotkey} to cancel',
      'dock.recording': 'Listening… press {hotkey} to stop and send',
      'dock.transcribing': 'Transcribing… press {hotkey} to cancel',
      'dock.submitting': 'Submitting…',
      'dock.waiting': 'Waiting for the assistant… press {hotkey} to cancel',
      'dock.reading': 'Reading the reply aloud… press {hotkey} to stop',
      'dock.wakeStarting': 'Starting wake-word listening…',
      'dock.wakeWatching': 'Listening for the wake word “{word}” · press {hotkey} to talk',
      'dock.awake': 'Awake — say your request… press {hotkey} to cancel',
      'dock.followUp': 'Listening for your follow-up… just keep talking',
      'notice.microphonePermission': 'Microphone permission was denied. Allow microphone access in System Settings → Privacy & Security → Microphone.',
      'notice.microphoneUnavailable': 'Cannot use the microphone: {message}',
      'notice.noDevice': 'No microphone is available.',
      'notice.emptyTranscript': 'No speech was recognized. Try again.',
      'notice.tooShort': 'The recording was too short. Speak a little longer, then press {hotkey} to stop.',
      'notice.locked': 'The composer is busy. Please try again in a moment.',
      'notice.draftNotEmpty': 'The composer already has a draft. Send or clear it before using the voice loop.',
      'notice.noSession': 'No current session was found.',
      'notice.sttUnavailable': 'Speech recognition is unavailable. Make sure the Voice input plugin is enabled and its recognizer is ready.',
      'notice.sttFailed': 'Speech recognition failed: {message}',
      'notice.hostUnavailable': 'Could not reach the voice loop service. The transcript is in the draft; send it manually.',
      'notice.ttsUnavailable': 'Read aloud is unavailable. Make sure the Read aloud plugin is enabled and a DeepSeek account or API key is signed in.',
      'notice.ttsFailed': 'Read aloud failed: {message}',
      'notice.noReadableText': 'This reply has no text to read aloud.',
      'notice.waitTimeout': 'No assistant reply arrived, so the voice loop was cancelled.',
      'notice.replyFailed': 'The assistant produced no readable reply ({reason}).',
      'notice.hotkeyFailed': 'The global hotkey is unavailable: {message}. You can still click the Voice loop button in the composer toolbar.',
      'notice.hotkeyConfig': 'The global hotkey setting is invalid: {message}. You can still click the Voice loop button in the composer toolbar.',
      'notice.connection': 'Could not connect to the voice loop service. Check that the plugin is enabled, then reload the page.',
      'notice.cancelled': 'Voice loop cancelled.',
      'notice.wakeUnavailable': 'Wake-word listening is unavailable: {message}. You can still use {hotkey} or the Voice loop button.',
      'notice.wakeFailed': 'Wake-word recognition failed: {message}. You can still use {hotkey}.',
      'notice.wakeAckFailed': 'The wake acknowledgement could not play: {message}. Just say your request.',
      'notice.routeFailed': 'I could not determine which DSH session this belongs to, so nothing was sent. Name the session or switch to it and ask again.',
      'notice.chatFailed': 'The voice assistant could not answer: {message}',
      'notice.enrolling': 'Re-enrolling voiceprint: say a natural sentence (recorded {detail}/3).',
      'notice.enrollingTimeout': 'Voiceprint enrollment timed out and was cancelled. The next “Dafeiyu” will start a fresh voiceprint automatically.',
      'notice.voiceprintResetFailed': 'Voiceprint enrollment failed: {message}',
      'notice.voiceControlOff': 'Voice control is off. Click the whale in the menu bar and turn it on from its menu.',
      'title': 'Voice loop ({hotkey})',
    }

    const CSS = `
.dsh-vl-trigger {
  display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 7px;
  border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280);
  font: inherit; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; flex: none;
}
.dsh-vl-trigger:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.12));
}
.dsh-vl-trigger:disabled { opacity: 0.5; cursor: default; }
.dsh-vl-trigger[data-phase="recording"], .dsh-vl-trigger[data-phase="reading"] {
  color: var(--dsw-alias-brand-primary, #4477dd);
}
.dsh-vl-trigger svg { display: block; flex: none; }
.dsh-vl-spinner {
  display: inline-block; width: 13px; height: 13px; box-sizing: border-box; flex: none;
  border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%;
  animation: dsh-vl-spin 0.8s linear infinite;
}
@keyframes dsh-vl-spin { to { transform: rotate(360deg); } }
.dsh-vl-dock {
  position: relative; display: flex; align-items: center; gap: 8px; min-height: 22px; padding: 0 10px 6px;
  font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-vl-dock[data-kind="error"] { color: var(--dsw-alias-state-error-primary, #c74444); }
.dsh-vl-dock-icon {
  display: inline-flex; flex: none; width: 16px; height: 16px;
  animation: dsh-vl-icon-breathe 1.55s ease-in-out infinite;
  transform-origin: 50% 55%;
}
.dsh-vl-dock-icon svg { display: block; width: 100%; height: 100%; overflow: visible; }
.dsh-vl-dock-icon-wave { animation: dsh-vl-icon-wave 1.55s ease-in-out infinite; }
.dsh-vl-dock[data-kind="error"] .dsh-vl-dock-icon { animation: dsh-vl-icon-error 1.05s ease-in-out infinite; }
.dsh-vl-dock[data-kind="error"] .dsh-vl-dock-icon-stop-a { stop-color: #FF7A7A; }
.dsh-vl-dock[data-kind="error"] .dsh-vl-dock-icon-stop-b { stop-color: #D93636; }
.dsh-vl-dock[data-kind="error"] .dsh-vl-dock-icon-wave { stroke: #FF7A7A; animation-duration: 0.9s; }
@keyframes dsh-vl-icon-breathe {
  0%, 100% { opacity: 0.68; transform: scale(0.94); }
  50% { opacity: 1; transform: scale(1.08); }
}
@keyframes dsh-vl-icon-wave {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 1; }
}
@keyframes dsh-vl-icon-error {
  0%, 100% { opacity: 0.62; transform: scale(0.93); }
  50% { opacity: 1; transform: scale(1.13); }
}
.dsh-vl-dock-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dsh-vl-dock-main {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
  border: 0; padding: 0; margin: 0; background: transparent; color: inherit;
  font: inherit; line-height: inherit; text-align: left; cursor: pointer;
  border-radius: 5px;
}
.dsh-vl-dock-main:hover .dsh-vl-dock-text { text-decoration: underline; text-underline-offset: 2px; }
.dsh-vl-dock-main:hover .dsh-vl-dock-caret { opacity: 1; }
.dsh-vl-dock-main-icon-only { flex: none; width: auto; gap: 0; padding: 2px; }
.dsh-vl-dock-caret { flex: none; opacity: 0.55; font-size: 10px; line-height: 1; }
.dsh-vl-dock-menu {
  position: fixed; left: 8px; bottom: 8px; z-index: 100000;
  width: min(270px, calc(100vw - 16px)); box-sizing: border-box; padding: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  border-radius: 10px; background: var(--dsw-alias-bg-layer-2, #242424);
  color: var(--dsw-alias-label-primary, #eeeeee);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.28); font-size: 13px;
}
.dsh-vl-dock-menu-title { padding: 5px 8px; font-size: 11px; opacity: 0.65; }
.dsh-vl-dock-menu-btn {
  display: flex; width: 100%; align-items: center; justify-content: space-between;
  gap: 12px; border: 0; border-radius: 6px; padding: 6px 8px; margin: 0;
  background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.dsh-vl-dock-menu-btn:hover { background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.12)); }
.dsh-vl-dock-menu-btn:disabled { opacity: 0.45; cursor: default; }
.dsh-vl-dock-menu-state { flex: none; color: var(--dsw-alias-label-secondary, #8a8a8a); font-size: 12px; }
.dsh-vl-dock-menu-sep { height: 1px; margin: 4px 0; background: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25)); }
.dsh-vl-dock-menu-error { padding: 4px 8px; color: var(--dsw-alias-state-error-primary, #c74444); font-size: 12px; }
.dsh-vl-settings-backdrop {
  position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center;
  justify-content: center; padding: 24px; background: rgba(0, 0, 0, 0.35);
}
.dsh-vl-settings-panel {
  width: min(760px, 100%); max-height: min(84vh, 760px); overflow: auto;
  box-sizing: border-box; padding: 16px 20px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  background: var(--dsw-alias-bg-layer-2, #242424);
  color: var(--dsw-alias-label-primary, #eeeeee);
  box-shadow: 0 16px 60px rgba(0, 0, 0, 0.45); font-size: 13px;
}
.dsh-vl-settings-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 4px; font-size: 15px; font-weight: 600;
}
.dsh-vl-history-panel {
  display: flex; flex-direction: column; overflow: hidden;
  width: min(760px, 100%); height: min(84vh, 760px); max-height: min(84vh, 760px);
  padding: 0; border-radius: var(--dsw-radius-panel, 16px);
  background: var(--dsw-alias-bg-base, #1b1b1b);
}
.dsh-vl-history-panel .dsh-vl-settings-head {
  flex: none; margin: 0; padding: 14px 20px 8px;
}
.dsh-vl-history-panel .dsh-vl-dock-close {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; padding: 0; border-radius: var(--dsw-radius-sm, 6px);
  font-size: 18px; line-height: 1; opacity: 0.65;
}
.dsh-vl-history-tabs {
  flex: none; display: flex; align-items: center; gap: 22px; padding: 0 20px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.2));
}
.dsh-vl-history-tab {
  position: relative; padding: 8px 0 9px; border: 0; background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9));
  font: inherit; font-size: 13px; line-height: 20px; cursor: pointer;
}
.dsh-vl-history-tab:hover { color: var(--dsw-alias-label-primary, #eeeeee); }
.dsh-vl-history-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary, #eeeeee); font-weight: 600;
}
.dsh-vl-history-tab[aria-selected="true"]::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: -0.5px; height: 2px;
  border-radius: 1px; background: var(--dsw-alias-brand-primary, #4477dd);
}
.dsh-vl-history-tab:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #4477dd); outline-offset: 2px; border-radius: 4px;
}
.dsh-vl-history-tab-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.dsh-vl-history-meta {
  flex: none; margin: 0; padding: 10px 20px 0;
  font-size: 12px; line-height: 18px; opacity: 1;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.75));
}
.dsh-vl-history-list {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
  gap: 18px; padding: 16px 20px 22px; scrollbar-gutter: stable;
  overscroll-behavior: contain;
}
.dsh-vl-history-item {
  flex: none; display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
  width: 100%; box-sizing: border-box; padding: 0; margin: 0;
  border: 0; border-radius: 0; background: transparent;
  color: inherit; font: inherit; text-align: left; appearance: none; -webkit-appearance: none;
}
.dsh-vl-history-item[data-role="user"] { align-items: flex-end; }
.dsh-vl-history-jump { cursor: pointer; }
.dsh-vl-history-local { cursor: default; }
.dsh-vl-history-bubble {
  max-width: min(var(--dsh-chat-bubble-max-width, 525px), 82%); box-sizing: border-box;
  padding: 10px 16px; border-radius: var(--dsw-radius-xl, 18px);
  background: var(--dsw-specific-bubble, rgba(128, 128, 128, 0.18));
  color: var(--dsw-alias-label-primary, #eeeeee);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: calc(22px + var(--dsh-content-font-delta, 0px));
  white-space: pre-wrap; word-break: break-word;
}
.dsh-vl-history-item[data-role="user"] .dsh-vl-history-bubble-host {
  max-width: min(var(--dsh-chat-bubble-max-width, 525px), 82%);
}
.dsh-vl-history-message {
  width: 100%; min-width: 0; padding: 1px 0; color: var(--dsw-alias-label-primary, #eeeeee);
}
.dsh-vl-history-plain {
  font-size: var(--dsh-content-font-size, 14px);
  line-height: calc(24px + var(--dsh-content-font-delta, 0px));
  white-space: pre-wrap; overflow-wrap: anywhere;
}
.dsh-vl-history-role {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin: 0 2px; font-size: 11px; line-height: 16px; opacity: 1;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.75));
}
.dsh-vl-history-role-name {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%);
  white-space: nowrap; border: 0;
}
.dsh-vl-history-session {
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  border-radius: 999px; padding: 0 7px; font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-secondary, rgba(200, 200, 200, 0.85));
}
.dsh-vl-history-time { opacity: 0.7; }
.dsh-vl-history-jump:hover .dsh-vl-history-session,
.dsh-vl-history-jump:focus-visible .dsh-vl-history-session {
  border-color: var(--dsw-alias-brand-primary, #67c7fe);
  color: var(--dsw-alias-brand-primary, #67c7fe);
}
.dsh-vl-history-jump:hover .dsh-vl-history-bubble,
.dsh-vl-history-jump:hover .dsh-vl-history-bubble-host,
.dsh-vl-history-jump:focus-visible .dsh-vl-history-bubble,
.dsh-vl-history-jump:focus-visible .dsh-vl-history-bubble-host {
  background: var(--dsw-specific-bubble-highlight, var(--dsw-specific-bubble, rgba(128, 128, 128, 0.25)));
}
.dsh-vl-history-jump:focus-visible { outline: none; }
.dsh-vl-history-jump:focus-visible .dsh-vl-history-bubble,
.dsh-vl-history-jump:focus-visible .dsh-vl-history-bubble-host,
.dsh-vl-history-jump:focus-visible .dsh-vl-history-message {
  outline: 2px solid var(--dsw-alias-brand-primary, #4477dd); outline-offset: 4px;
  border-radius: var(--dsw-radius-md, 8px);
}
.dsh-vl-history-pending {
  display: block; align-self: flex-start; padding: 1px 2px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.75));
  font-size: var(--dsh-content-font-size, 14px);
  line-height: calc(24px + var(--dsh-content-font-delta, 0px));
  font-style: italic; cursor: default; opacity: 1;
}
.dsh-vl-history-status {
  padding: 40px 20px; text-align: center; font-size: 13px; line-height: 20px; opacity: 1;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.8));
}
.dsh-vl-history-status[data-kind="error"] { color: var(--dsw-alias-state-error-primary, #c74444); }
.dsh-vl-history-more { flex: none; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.dsh-vl-history-more-btn {
  font: inherit; font-size: 12px; line-height: 18px; cursor: pointer;
  padding: 4px 12px; border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08));
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-vl-history-more-btn:hover:not(:disabled) {
  border-color: var(--dsw-alias-brand-primary, #67c7fe);
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-vl-history-more-btn:disabled { opacity: 0.6; cursor: default; }
.dsh-vl-history-more-error { font-size: 12px; color: var(--dsw-alias-state-error-primary, #c74444); }
.dsh-vl-native-warning {
  flex: none; margin: 0 20px 8px; padding: 8px 10px; border-radius: var(--dsw-radius-md, 8px);
  background: rgba(212, 155, 47, 0.12); color: var(--dsw-alias-state-warn-primary, #d49b2f);
  font-size: 12px; line-height: 18px;
}
.dsh-vl-native-trace-list {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
  padding: 4px 20px 22px; overscroll-behavior: contain;
}
.dsh-vl-native-trace-row {
  flex: none; padding: 9px 0 10px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.2));
}
.dsh-vl-native-trace-row:last-child { border-bottom: 0; }
.dsh-vl-native-trace-head {
  display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
  font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.8));
}
.dsh-vl-native-trace-label {
  font-weight: 600; color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9));
}
.dsh-vl-native-trace-row[data-kind="tool"] .dsh-vl-native-trace-label { color: var(--dsw-alias-state-warn-primary, #d49b2f); }
.dsh-vl-native-trace-title {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px;
  color: var(--dsw-alias-label-primary, #eeeeee);
}
.dsh-vl-native-trace-error { color: var(--dsw-alias-state-error-primary, #c74444); }
.dsh-vl-native-trace-time {
  margin-left: auto; white-space: nowrap; font-variant-numeric: tabular-nums;
}
.dsh-vl-native-trace-duration { white-space: nowrap; font-variant-numeric: tabular-nums; }
.dsh-vl-native-trace-meta {
  margin-top: 2px; font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.8));
}
.dsh-vl-native-trace-text {
  margin-top: 4px; font-size: 13px; line-height: 20px;
  color: var(--dsw-alias-label-primary, #eeeeee); white-space: pre-wrap; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
}
.dsh-vl-native-stats-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.dsh-vl-native-stats-bar {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 20px; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.2));
  font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.8));
}
.dsh-vl-native-stats-note { min-width: 0; }
.dsh-vl-native-stats-bar .dsh-vl-history-more-btn { flex: none; }
.dsh-vl-native-stats-scroll {
  flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain;
}
.dsh-vl-native-stats-table {
  width: 100%; min-width: 1080px; border-collapse: collapse; table-layout: auto;
  font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary, #eeeeee);
}
.dsh-vl-native-stats-table th {
  position: sticky; top: 0; z-index: 2; padding: 8px 10px; text-align: right;
  font-size: 11px; line-height: 16px; font-weight: 500; white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
  background: var(--dsw-alias-bg-base, #1b1b1b);
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3));
}
.dsh-vl-native-stats-table td {
  padding: 8px 10px; vertical-align: top;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.18));
}
.dsh-vl-native-stat-left { text-align: left !important; }
.dsh-vl-native-stat-num {
  text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums;
}
.dsh-vl-native-stat-scope { white-space: nowrap; }
.dsh-vl-native-stat-toggle {
  display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0;
  background: transparent; color: var(--dsw-alias-label-primary, #eeeeee);
  font: inherit; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.dsh-vl-native-stat-toggle:hover { color: var(--dsw-alias-brand-primary, #67c7fe); }
.dsh-vl-native-stat-toggle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4477dd); outline-offset: 2px; border-radius: 4px; }
.dsh-vl-native-stat-caret { font-size: 10px; opacity: 0.7; }
.dsh-vl-native-stat-running {
  display: inline-block; margin-left: 5px; font-size: 10px; line-height: 14px;
  color: var(--dsw-alias-state-warn-primary, #d49b2f);
}
.dsh-vl-native-stat-prompt, .dsh-vl-native-stat-did {
  max-width: 220px; min-width: 90px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.dsh-vl-native-stat-prompt { color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9)); }
.dsh-vl-native-stat-did { color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9)); }
.dsh-vl-native-stat-time {
  white-space: nowrap; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.8));
}
.dsh-vl-native-stat-step td {
  padding-top: 6px; padding-bottom: 6px; font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.9));
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.05));
}
.dsh-vl-native-step-scope {
  display: inline-block; padding-left: 16px; white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
}
.dsh-vl-native-stat-total td {
  position: sticky; bottom: 0; z-index: 1; padding-top: 9px; padding-bottom: 9px;
  font-weight: 600; white-space: nowrap;
  background: var(--dsw-alias-bg-layer-2, #242424);
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
  border-bottom: 0;
}
@keyframes dsh-vl-jump-flash {
  0% { outline: 2px solid rgba(103, 199, 254, 0.85); background-color: rgba(103, 199, 254, 0.12); }
  100% { outline: 2px solid transparent; background-color: transparent; }
}
.dsh-vl-jump-highlight { animation: dsh-vl-jump-flash 1.8s ease-out; border-radius: 8px; }
.dsh-vl-dock-close {
  flex: none; border: 0; border-radius: 5px; padding: 1px 5px; background: transparent;
  color: inherit; font: inherit; font-size: 12px; cursor: pointer; opacity: 0.75;
}
.dsh-vl-dock-close:hover { opacity: 1; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.12)); }
.dsh-vl-dock-close:focus-visible, .dsh-vl-dock-main:focus-visible,
.dsh-vl-dock-menu-btn:focus-visible, .dsh-vl-trigger:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #4477dd); outline-offset: 2px;
}
@media (max-width: 560px) { .dsh-vl-label { display: none; } }
@media (prefers-reduced-motion: reduce) { .dsh-vl-spinner, .dsh-vl-dock-icon, .dsh-vl-dock-icon-wave { animation: none; } }
`

    function errorMessage(error) {
      if (error && typeof error === 'object') {
        if (typeof error.details?.reason === 'string') return error.details.reason
        if (typeof error.message === 'string' && error.message !== '') return error.message
      }
      return String(error)
    }

    function codedError(code, detail) {
      const error = new Error(detail ?? code)
      error.voiceLoopCode = code
      return error
    }

    function classifyCaptureError(error) {
      if (error && error.voiceLoopCode) return error.voiceLoopCode
      if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
        if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'permission'
        if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return 'noDevice'
        if (error.name === 'NotReadableError' || error.name === 'TrackStartError') return 'unavailable'
      }
      return 'unavailable'
    }

    function encodeWave(samples) {
      const bytes = new Uint8Array(44 + samples.length * 2)
      const view = new DataView(bytes.buffer)
      const text = (at, value) => { for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i) }
      text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt ')
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
      view.setUint32(24, 16000, true); view.setUint32(28, 32000, true)
      view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data')
      view.setUint32(40, samples.length * 2, true)
      for (let i = 0; i < samples.length; i++) {
        const sample = Math.max(-1, Math.min(1, samples[i]))
        view.setInt16(44 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true)
      }
      return bytes
    }

    function audioBase64(bytes) {
      let text = ''
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
      return btoa(text)
    }

    function bytesFromBase64(text) {
      const binary = atob(text)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      return bytes
    }

    /**
     * The capture/resampling path mirrors DSH's MIT-licensed voice-input
     * recorder: MediaRecorder -> decodeAudioData -> 16 kHz mono PCM16 WAV.
     */
    class VoiceCapture {
      constructor(onProblem) {
        this.onProblem = onProblem
        this.stream = undefined
        this.recorder = undefined
        this.context = undefined
        this.chunks = []
        this.disposed = false
        this.disposal = undefined
        this.disappearing = false
      }

      async start() {
        const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
        if (!devices || typeof devices.getUserMedia !== 'function') throw codedError('unavailable')
        if (typeof MediaRecorder === 'undefined') throw codedError('unavailable')
        let stream
        try {
          stream = await devices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false,
          })
        } catch (error) {
          const code = classifyCaptureError(error)
          throw codedError(code, error instanceof Error ? error.message : String(error))
        }
        if (this.disposed) {
          stream.getTracks().forEach((track) => { track.stop() })
          throw codedError('cancelled')
        }
        this.stream = stream
        this.context = new AudioContext()
        try {
          this.recorder = new MediaRecorder(stream)
          this.recorder.ondataavailable = (event) => {
            if (!this.disposed && event.data.size > 0) this.chunks.push(event.data)
          }
          this.recorder.onerror = () => { this.problem('interrupted') }
          this.recorder.start()
          for (const track of stream.getAudioTracks()) {
            track.addEventListener('ended', () => { this.problem('interrupted') }, { once: true })
          }
        } catch (error) {
          await this.dispose()
          throw error
        }
      }

      problem(code) {
        if (this.disposed || this.disappearing) return
        this.disappearing = true
        try { this.onProblem?.(code) } catch {}
      }

      async stop(maxSeconds) {
        const recorder = this.recorder
        const context = this.context
        if (!recorder || !context || recorder.state !== 'recording') {
          await this.dispose()
          throw codedError('tooShort')
        }
        try {
          await new Promise((resolve, reject) => {
            recorder.onstop = () => { resolve() }
            recorder.onerror = () => { reject(codedError('interrupted')) }
            recorder.stop()
          })
          this.stream?.getTracks().forEach((track) => { track.stop() })
          if (this.disposed) throw codedError('cancelled')
          const blob = new Blob(this.chunks, { type: recorder.mimeType })
          if (blob.size === 0) throw codedError('emptyTranscript')
          const decoded = await context.decodeAudioData(await blob.arrayBuffer())
          if (this.disposed) throw codedError('cancelled')
          if (decoded.duration < 0.2) throw codedError('tooShort')
          const frames = Math.max(1, Math.floor(Math.min(decoded.duration, maxSeconds) * 16000))
          const offline = new OfflineAudioContext(1, frames, 16000)
          const source = offline.createBufferSource()
          source.buffer = decoded
          source.connect(offline.destination)
          source.start()
          const resampled = await offline.startRendering()
          if (this.disposed) throw codedError('cancelled')
          return encodeWave(resampled.getChannelData(0))
        } finally {
          await this.dispose()
        }
      }

      dispose() {
        if (this.disposal) return this.disposal
        this.disposed = true
        this.disposal = (async () => {
          if (this.recorder?.state === 'recording') {
            try { this.recorder.stop() } catch {}
          }
          try { this.stream?.getTracks().forEach((track) => { track.stop() }) } catch {}
          this.stream = undefined
          const context = this.context
          this.context = undefined
          this.analyser = undefined
          this.chunks = []
          try { if (context && context.state !== 'closed') await context.close() } catch {}
        })()
        return this.disposal
      }
    }

    /**
     * One shared AudioContext for capture and playback. The master gain feeds
     * the destination and doubles as the far-end reference for AEC3, and lets
     * the barge-in controller duck playback instead of stopping on first sound.
     */
    let sharedAudioContext = null
    let sharedPlaybackMaster = null
    function getSharedAudioBus() {
      if (sharedAudioContext === null || sharedAudioContext.state === 'closed') {
        sharedAudioContext = new AudioContext()
        sharedPlaybackMaster = sharedAudioContext.createGain()
        sharedPlaybackMaster.gain.value = 1
        sharedPlaybackMaster.connect(sharedAudioContext.destination)
      }
      return { context: sharedAudioContext, master: sharedPlaybackMaster }
    }
    function setPlaybackDuck(level, ms = 60) {
      const bus = getSharedAudioBus()
      const target = Math.max(0, Math.min(1, Number(level)))
      try {
        const now = bus.context.currentTime
        bus.master.gain.cancelScheduledValues(now)
        bus.master.gain.setValueAtTime(bus.master.gain.value, now)
        bus.master.gain.linearRampToValueAtTime(target, now + Math.max(0.01, (Number(ms) || 60) / 1000))
      } catch { bus.master.gain.value = target }
    }

    /** Web Audio playback adapted from DSH's MIT-licensed read-aloud player. */
    function createPcmPlayer() {
      const bus = getSharedAudioBus()
      const context = bus.context
      const playing = new Set()
      let end = 0
      let closed = false
      return {
        context,
        async resume() { if (context.state === 'suspended') await context.resume() },
        enqueue(pcm, sampleRate) {
          if (closed || pcm.byteLength < 2) return
          const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
          const buffer = context.createBuffer(1, pcm.byteLength >> 1, sampleRate)
          const channel = buffer.getChannelData(0)
          for (let i = 0; i < channel.length; i++) channel[i] = view.getInt16(i * 2, true) / 32768
          const source = context.createBufferSource()
          source.buffer = buffer
          source.connect(bus.master)
          const start = Math.max(end, context.currentTime + 0.03)
          source.start(start)
          end = start + buffer.duration
          playing.add(source)
          source.addEventListener('ended', () => { playing.delete(source) }, { once: true })
        },
        bufferedSeconds: () => Math.max(0, end - context.currentTime),
        close() {
          if (closed) return
          closed = true
          for (const source of playing) { try { source.stop() } catch {} }
          playing.clear()
          // The AudioContext is shared across players and persists.
        },
      }
    }

    function sleep(ms, signal) {
      return new Promise((resolve) => {
        let timer
        const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve() }
        timer = setTimeout(done, ms)
        signal?.addEventListener('abort', done, { once: true })
        if (signal?.aborted) done()
      })
    }

    async function waitBufferedBelow(player, targetMs, signal) {
      for (;;) {
        if (signal.aborted) return
        const excess = player.bufferedSeconds() * 1000 - targetMs
        if (excess <= 0) return
        await sleep(Math.max(20, Math.ceil(excess) + 20), signal)
      }
    }

    async function waitPlaybackDrained(player, signal) {
      for (;;) {
        if (signal.aborted) return
        const left = player.bufferedSeconds()
        if (left <= 0.005) return
        await sleep(Math.max(20, Math.ceil(left * 1000)), signal)
      }
    }

    function normalizeWakeText(text) {
      return String(text ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
    }

    function spokenOverlap(text, spoken) {
      if (!spoken) return 0
      if (spoken.includes(text)) return 1
      if (text.length < 4) return 0
      let hits = 0
      const total = text.length - 1
      for (let i = 0; i < total; i += 1) {
        if (spoken.includes(text.slice(i, i + 2))) hits += 1
      }
      return hits / total
    }

    const BACKCHANNEL_RE = /^(?:嗯+|啊+|哦+|噢+|喔+|好+|好的|好吧|行|行吧|对|对的|是|是的|没错|明白|明白了|知道了|我知道了|了解|没问题|哦哦|嗯嗯|ok|okay|yeah|yes|uh-huh|mm+)$/i
    const STOP_COMMAND_RE = /^(?:停|停一下|停止|停下|别说了|不要说了|安静|闭嘴|等一下|等等|够了|可以了|stop|wait)$/i

    /**
     * SenseVoice often clips very short English wake words into a near spelling
     * (for example "deepseek" -> "deepse" / "deep sea"). Accept the known short
     * forms only when the whole utterance is just the wake word, so normal
     * sentences that happen to contain a similar word do not start a turn.
     */
    const WAKE_WHOLE_VARIANTS = new Map([
      ['deepseek', ['deepse', 'deeps', 'deepsea', 'deepseat']],
    ])

    /**
     * Turn configured wake groups into normalized term entries. Every term
     * keeps the voice and language hint of the group it belongs to, because
     * e.g. Dafeiyu can be female while Xiaopangtou is male.
     */
    function buildWakeTerms(groups) {
      const byTerm = new Map()
      for (const group of Array.isArray(groups) ? groups : []) {
        if (!group || typeof group.word !== 'string') continue
        const option = {
          wakeWord: group.word,
          voice: typeof group.voice === 'string' ? group.voice : '',
          language: typeof group.language === 'string' ? group.language : '',
        }
        const add = (raw) => {
          if (typeof raw !== 'string') return
          const normalized = normalizeWakeText(raw)
          if (normalized === '') return
          byTerm.set(normalized, { term: normalized, option })
          // SenseVoice writes an English D as d/D, but may pick a homophone in Chinese.
          if (normalized.includes('d')) {
            for (const homophone of ['迪', '狄', '笛', '蒂', '地', '底', '弟', '第', '滴', '递', '帝', '低']) {
              const variant = normalized.replaceAll('d', homophone)
              if (!byTerm.has(variant)) byTerm.set(variant, { term: variant, option })
            }
          }
        }
        add(group.word)
        for (const alias of Array.isArray(group.aliases) ? group.aliases : []) add(alias)
        const primary = normalizeWakeText(group.word)
        for (const variant of WAKE_WHOLE_VARIANTS.get(primary) ?? []) {
          if (!byTerm.has(variant)) byTerm.set(variant, { term: variant, option, wholeOnly: true })
        }
      }
      return [...byTerm.values()].sort((a, b) => b.term.length - a.term.length)
    }

    /**
     * Find a wake phrase in a transcript while keeping a map back to the
     * original characters, so the rest of a one-shot utterance survives
     * without punctuation or wake-word leftovers.
     */
    function matchWakePhrase(text, terms, leadingOnly = false) {
      const chars = []
      const map = []
      for (let i = 0; i < text.length; i++) {
        const lower = text[i].toLowerCase()
        if (/[\s\p{P}\p{S}]/u.test(lower)) continue
        chars.push(lower)
        map.push(i)
      }
      const normalized = chars.join('')
      let best = null
      for (const entry of terms) {
        const term = typeof entry === 'string' ? entry : entry.term
        if (typeof term !== 'string' || term === '') continue
        const at = normalized.indexOf(term)
        if (at < 0) continue
        if (typeof entry === 'object' && entry !== null && entry.wholeOnly === true
            && (at !== 0 || at + term.length !== normalized.length)) continue
        if (leadingOnly && at !== 0) continue
        if (best === null || at < best.at || (at === best.at && term.length > best.term.length)) {
          best = { term, at, end: at + term.length, entry }
        }
      }
      if (best === null) return null
      const leading = best.at === 0
      // Only a wake word at the very beginning is a wake invocation to strip.
      // A mid-sentence mention (for example "你的名字就叫大肥鱼") is content:
      // keep the whole utterance instead of dropping everything before it.
      const rest = leading
        ? text.slice(map[best.end - 1] + 1).replace(/^[\s\p{P}\p{S}]+/u, '').trim()
        : text.trim()
      return { term: best.term, rest, option: typeof best.entry === 'string' ? null : best.entry.option, leading }
    }

    async function samplesToWakeWave(samples, sampleRate) {
      const frames = Math.max(1, Math.round(samples.length * 16000 / sampleRate))
      const offline = new OfflineAudioContext(1, frames, 16000)
      const buffer = offline.createBuffer(1, Math.max(1, samples.length), sampleRate)
      if (samples.length > 0) buffer.copyToChannel(samples, 0)
      const source = offline.createBufferSource()
      source.buffer = buffer
      source.connect(offline.destination)
      source.start()
      const rendered = await offline.startRendering()
      return encodeWave(rendered.getChannelData(0))
    }

    /**
     * Always-on local wake-word listener.
     *
     * Raw microphone blocks never leave the page. A cheap RMS voice-activity
     * gate accumulates one spoken utterance after a pause, then asks the
     * Host-local SenseVoice provider to transcribe that short 16 kHz WAV.
     * Only the matched wake word switches the engine into command mode (or a
     * same-utterance request is submitted whole).
     */
    class WakeEngine {
      constructor(controller, options) {
        this.controller = controller
        this.providerId = options.providerId
        this.language = options.language
        this.baseLanguage = options.language
        this.terms = options.terms
        this.stopped = false
        this.running = false
        this.mode = 'wake'
        this.paused = false
        this.stream = undefined
        this.context = undefined
        this.source = undefined
        this.processor = undefined
        this.sink = undefined
        this.sampleRate = 48000
        this.silenceMs = 0
        this.totalMs = 0
        this.blocks = []
        this.preRoll = []
        this.aboveCount = 0
        this.active = false
        this.activeThreshold = 0.012
        this.noiseFloor = 0.004
        this.endSilenceMs = 800
        this.baseEndSilenceMs = 800
        this.maxSegmentMs = 8000
        this.segmentSeq = 0
        this.partialAt = 0
        this.partialBusy = false
        this.aecMode = undefined
        this.abort = new AbortController()
      }

      async start() {
        if (this.running) return
        const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
        if (!devices || typeof devices.getUserMedia !== 'function') throw codedError('unavailable')
        const bus = getSharedAudioBus()
        const context = bus.context
        this.context = context
        this.sampleRate = context.sampleRate
        this.aecMode = 'browser'
        let stream = null
        try {
          if (context.state === 'suspended') await context.resume()
          if (this.stopped) throw codedError('cancelled')
          try {
            // Raw microphone: our own WebRTC AEC3 removes playback echo using
            // the actual far-end reference from the shared playback master.
            stream = await devices.getUserMedia({
              audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
              video: false,
            })
            if (this.stopped) { stream.getTracks().forEach((track) => track.stop()); throw codedError('cancelled') }
            const wasmResponse = await fetch('/api/voice-loop/aec/webrtc-audio-processing.wasm')
            if (!wasmResponse.ok) throw new Error(`AEC wasm HTTP ${wasmResponse.status}`)
            const wasmModule = await WebAssembly.compileStreaming(wasmResponse)
            await context.audioWorklet.addModule('/api/voice-loop/aec/processor.js')
            if (this.stopped) throw codedError('cancelled')
            const aecNode = new AudioWorkletNode(context, 'dsh-vl-aec-capture', {
              numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1],
              processorOptions: { module: wasmModule },
            })
            const source = context.createMediaStreamSource(stream)
            source.connect(aecNode, 0, 0)
            // Input 1 is the far-end reference: everything audible from TTS/notifications.
            bus.master.connect(aecNode, 0, 1)
            const sink = context.createGain()
            sink.gain.value = 0
            aecNode.connect(sink)
            sink.connect(context.destination)
            aecNode.port.onmessage = (event) => {
              if (this.stopped) return
              const data = event.data
              if (data?.type === 'samples' && data.samples instanceof Float32Array) this.onBlock(data.samples)
              else if (data?.type === 'stats') {
                this.aecStats = data.stats
                try { this.controller.onAecStats(data.stats) } catch {}
              }
            }
            this.stream = stream
            this.source = source
            this.aecNode = aecNode
            this.referenceMaster = bus.master
            this.sink = sink
            this.aecMode = 'aec3'
          } catch (aecError) {
            if (this.stopped) throw aecError
            console.warn('[voice-loop] AEC3 unavailable, falling back to browser echo cancellation:', aecError instanceof Error ? aecError.message : String(aecError))
            try { if (stream) stream.getTracks().forEach((track) => track.stop()) } catch {}
            if (this.aecNode !== undefined) {
              try { this.referenceMaster?.disconnect(this.aecNode, 0, 1) } catch {}
              try { this.aecNode.port.postMessage({ type: 'destroy' }) } catch {}
              try { this.aecNode.disconnect() } catch {}
              this.aecNode = undefined
              this.referenceMaster = undefined
            }
            try { this.source?.disconnect() } catch {}
            try { this.sink?.disconnect() } catch {}
            this.source = undefined
            this.sink = undefined
            stream = await devices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            })
            if (this.stopped) { stream.getTracks().forEach((track) => track.stop()); throw codedError('cancelled') }
            const source = context.createMediaStreamSource(stream)
            const processor = context.createScriptProcessor(4096, 1, 1)
            processor.onaudioprocess = (event) => { this.onBlock(event.inputBuffer.getChannelData(0)) }
            const sink = context.createGain()
            sink.gain.value = 0
            source.connect(processor)
            processor.connect(sink)
            sink.connect(context.destination)
            this.stream = stream
            this.source = source
            this.processor = processor
            this.sink = sink
            this.aecMode = 'browser'
          }
          for (const track of stream.getAudioTracks()) {
            track.addEventListener('ended', () => {
              if (!this.stopped) this.controller.onWakeProblem('the microphone was disconnected')
            }, { once: true })
          }
          this.running = true
          try { this.controller.onAecMode(this.aecMode) } catch {}
        } catch (error) {
          this.stop()
          throw error
        }
      }

      stop() {
        if (this.stopped) return
        this.stopped = true
        this.running = false
        try { this.abort.abort() } catch {}
        try { if (this.processor) this.processor.onaudioprocess = null } catch {}
        if (this.aecNode !== undefined) {
          try { this.referenceMaster?.disconnect(this.aecNode, 0, 1) } catch {}
          try { this.aecNode.port.postMessage({ type: 'destroy' }) } catch {}
        }
        for (const node of [this.source, this.processor, this.aecNode, this.sink]) {
          try { node?.disconnect() } catch {}
        }
        // The shared AudioContext persists for playback and later capture.
        try { this.stream?.getTracks().forEach((track) => { track.stop() }) } catch {}
        this.source = undefined
        this.processor = undefined
        this.aecNode = undefined
        this.referenceMaster = undefined
        this.sink = undefined
        this.context = undefined
        this.stream = undefined
        this.blocks = []
        this.preRoll = []
        this.active = false
      }

      resetSegment() {
        this.active = false
        this.blocks = []
        this.preRoll = []
        this.silenceMs = 0
        this.totalMs = 0
        this.aboveCount = 0
        this.segmentSeq += 1
        this.partialAt = 0
        this.endSilenceMs = this.baseEndSilenceMs
      }

      setMode(mode) {
        this.mode = mode
        this.resetSegment()
      }

      setBargeIn(enabled) {
        const on = enabled === true
        this.maxSegmentMs = on ? 3000 : 8000
        this.baseEndSilenceMs = on ? 600 : 800
        this.endSilenceMs = this.baseEndSilenceMs
      }

      /** Semantic end-of-turn hints adjust how long we wait for more speech. */
      setAdaptiveEndSilence(ms) {
        const target = Math.max(180, Math.min(1600, Number(ms) || this.baseEndSilenceMs))
        if (this.endSilenceMs !== target) this.endSilenceMs = target
      }

      resumeListening() {
        this.paused = false
        this.resetSegment()
      }

      pauseListening() {
        this.paused = true
        this.resetSegment()
      }

      setLanguage(language) {
        this.language = typeof language === 'string' && language.trim() !== '' ? language.trim() : this.baseLanguage
      }

      /** Wake listening may include terms in several languages; try each hint. */
      recognitionLanguages() {
        const languages = []
        const add = (value) => {
          const language = typeof value === 'string' ? value.trim() : ''
          if (language !== '' && !languages.includes(language)) languages.push(language)
        }
        add(this.language)
        for (const entry of this.terms) add(entry?.option?.language)
        add('auto')
        return languages
      }

      playChime() {
        if (this.context === undefined) return
        try {
          const now = this.context.currentTime
          const gain = this.context.createGain()
          gain.gain.setValueAtTime(0.0001, now)
          gain.gain.exponentialRampToValueAtTime(0.045, now + 0.015)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
          gain.connect(getSharedAudioBus().master)
          const oscillator = this.context.createOscillator()
          oscillator.type = 'sine'
          oscillator.frequency.setValueAtTime(740, now)
          oscillator.frequency.exponentialRampToValueAtTime(1100, now + 0.16)
          oscillator.connect(gain)
          oscillator.start(now)
          oscillator.stop(now + 0.24)
        } catch {}
      }

      onBlock(input) {
        if (this.stopped || this.paused) return
        let sum = 0
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i]
        const rms = Math.sqrt(sum / Math.max(1, input.length))
        const ms = input.length / this.sampleRate * 1000
        if (!this.active) {
          this.noiseFloor = this.noiseFloor * 0.98 + rms * 0.02
          const threshold = Math.max(0.012, this.noiseFloor * 4)
          this.preRoll.push(new Float32Array(input))
          if (this.preRoll.length > 4) this.preRoll.shift()
          if (rms > threshold) this.aboveCount += 1
          else this.aboveCount = 0
          if (this.aboveCount >= 2) {
            this.active = true
            this.activeThreshold = threshold
            this.blocks = this.preRoll.slice()
            this.totalMs = this.blocks.length * ms
            this.silenceMs = 0
            this.aboveCount = 0
            this.preRoll = []
          }
          return
        }
        this.blocks.push(new Float32Array(input))
        this.totalMs += ms
        if (rms > this.activeThreshold) this.silenceMs = 0
        else this.silenceMs += ms
        try { this.controller.onSpeechActive(this.totalMs) } catch {}
        if (this.mode === 'command' && !this.partialBusy && this.totalMs >= 350 && this.totalMs - this.partialAt >= 650) this.schedulePartial()
        if (this.silenceMs >= this.endSilenceMs || this.totalMs >= this.maxSegmentMs) this.finalizeSegment()
      }

      schedulePartial() {
        if (this.partialBusy || this.stopped) return
        const seq = this.segmentSeq
        const blocks = this.blocks.slice()
        const durationMs = this.totalMs
        this.partialBusy = true
        this.partialAt = durationMs
        void (async () => {
          try {
            const length = blocks.reduce((sum, block) => sum + block.length, 0)
            if (length < this.sampleRate * 0.35) return
            const samples = new Float32Array(length)
            let offset = 0
            for (const block of blocks) { samples.set(block, offset); offset += block.length }
            const wav = await samplesToWakeWave(samples, this.sampleRate)
            const speech = this.controller.ctx.remote?.speech
            if (this.stopped || !speech || typeof speech.transcribe !== 'function') return
            const result = await speech.transcribe({
              audioBase64: audioBase64(wav), providerId: this.providerId, language: this.language,
            }, this.abort.signal)
            if (this.stopped || !result?.ok) return
            const text = typeof result.value?.text === 'string' ? result.value.text.trim() : ''
            if (seq === this.segmentSeq && text !== '') {
              try { this.controller.onPartialTranscript(text, { mode: this.mode, durationMs }) } catch {}
            }
          } catch {}
          finally { this.partialBusy = false }
        })()
      }

      finalizeSegment() {
        const blocks = this.blocks
        this.resetSegment()
        if (blocks.length === 0) return
        let length = 0
        for (const block of blocks) length += block.length
        const samples = new Float32Array(length)
        let offset = 0
        for (const block of blocks) { samples.set(block, offset); offset += block.length }
        this.paused = true
        if (length < this.sampleRate * 0.25) {
          this.paused = false
          return
        }
        void this.recognize(samples)
      }

      async recognize(samples) {
        try {
          const wav = await samplesToWakeWave(samples, this.sampleRate)
          if (this.stopped) return
          const speech = this.controller.ctx.remote?.speech
          if (!speech || typeof speech.transcribe !== 'function') throw new Error('speech service unavailable')
          const transcribe = async (language) => {
            const result = await speech.transcribe({
              audioBase64: audioBase64(wav),
              providerId: this.providerId,
              language,
            }, this.abort.signal)
            if (this.stopped) return null
            if (!result?.ok) throw new Error(errorMessage(result?.error))
            return typeof result.value?.text === 'string' ? result.value.text.trim() : ''
          }
          if (this.mode === 'wake') {
            let heardSpeech = false
            let lastError = null
            for (const language of this.recognitionLanguages()) {
              let text
              try {
                text = await transcribe(language)
              } catch (error) {
                if (this.stopped || this.abort.signal.aborted) return
                lastError = error
                continue
              }
              if (this.stopped || text === null) return
              heardSpeech = true
              const found = matchWakePhrase(text, this.terms)
              if (found === null) continue
              const allowed = await this.controller.confirmOwner(wav)
              if (this.stopped) return
              if (!allowed) { this.resumeListening(); return }
              this.controller.onWakePhrase(found.rest, found.term, found.option)
              return
            }
            if (!heardSpeech && lastError !== null) throw lastError
            this.resumeListening()
            return
          }
          const text = await transcribe(this.language)
          if (this.stopped || text === null) return
          if (text !== '') {
            if (this.controller.enrollment !== null) {
              await this.controller.captureVoiceprintSample(wav)
              if (this.stopped) return
              this.resumeListening()
              return
            }
            const allowed = await this.controller.confirmOwner(wav)
            if (this.stopped) return
            if (!allowed) { this.resumeListening(); return }
            this.controller.onWakeCommand(text, wav)
          } else {
            this.resumeListening()
          }
        } catch (error) {
          if (this.stopped || this.abort.signal.aborted) return
          this.controller.onWakeProblem(errorMessage(error))
        }
      }
    }

    class VoiceLoopController {
      constructor(ctx) {
        this.ctx = ctx
        this.listeners = new Set()
        this.state = {
          phase: 'idle',
          notice: null,
          hotkey: '⌥Space',
          helperReady: false,
          helperMessage: null,
          connected: false,
          autoRead: true,
          showStatusText: true,
          completeNotifications: true,
          maxSeconds: 60,
          wakeWord: '',
          wakeGroups: [],
          wakeState: 'off',
          ackText: '',
          followUp: false,
          voiceControl: true,
          chatPending: false,
          historyRevision: 0,
          aecMode: '',
          aecErleDb: null,
          aecDelayMs: null,
          voiceprint: { enabled: true, enrolled: false, count: 0, threshold: 0.65, modelAvailable: true },
        }
        this.attachment = null
        this.chatFollowUp = false
        this.chatSpokenText = ''
        this.chatStreamId = null
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        this.aecStats = null
        this.aecStatsStateAt = 0
        this.fillerTimers = []
        this.fillerPlayer = null
        this.pendingVoiceReply = null
        this.voiceReplyTimeout = null
        this.bargeDucked = false
        this.bargeConfirmed = false
        this.bargeKeepListening = false
        this.eventSource = null
        this.generation = 0
        this.capture = null
        this.flowAbort = null
        this.readAbort = null
        this.player = null
        this.recordingTimer = null
        this.waitTimer = null
        this.disposed = false
        this.lastHelperNotice = null
        this.connectionGrace = null
        this.notificationQueue = []
        this.notificationPlaying = false
        this.notificationTimer = null
        this.windowFocus = () => { this.reportFocus() }
        this.wake = null
        this.wakeStarting = false
        this.wakeBlocked = false
        this.awakeTimer = null
        this.ackAbort = null
        this.ackPlayer = null
        this.ackToken = 0
        this.ackPlayback = null
        this.enrollment = null
        this.ackAudio = new Map()
        this.ackFetch = new Map()
        this.replyVoice = null
        this.routeTitle = ''
        this.followUpLanguage = ''
        this.ownerVerifiedAt = 0
        this.listening = false
        this.recentAckEcho = null
      }

      subscribe = (listener) => {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      }

      getSnapshot = () => this.state

      isListening() {
        if (this.state.voiceControl === false) return false
        if (this.state.wakeState === 'watching' || this.state.wakeState === 'starting') return true
        return this.state.phase === 'starting' || this.state.phase === 'recording'
      }

      sendListeningState(value = this.listening, attempt = 0) {
        void this.postAction({ action: 'listening', listening: value }).catch(() => {
          if (attempt >= 3 || this.disposed) return
          setTimeout(() => {
            if (this.listening === value) this.sendListeningState(value, attempt + 1)
          }, 400)
        })
      }

      setState(patch) {
        const previousPhase = this.state.phase
        this.state = { ...this.state, ...patch }
        for (const listener of this.listeners) {
          try { listener() } catch {}
        }
        const listening = this.isListening()
        if (listening !== this.listening) {
          this.listening = listening
          this.sendListeningState(listening)
        }
        if (previousPhase !== this.state.phase) this.onPhaseChanged(previousPhase)
        if (this.state.phase === 'idle' && this.notificationQueue.length > 0) void this.playNextNotification()
      }

      onPhaseChanged(previousPhase) {
        const phase = this.state.phase
        if (this.state.voiceControl === false) {
          this.stopAwakeTimer()
          this.stopWake()
          return
        }
        if (this.wake !== null) {
          this.wake.setBargeIn(phase === 'submitting' || phase === 'waiting' || phase === 'reading')
        }
        if (phase === 'idle') {
          if (this.bargeKeepListening === true) {
            // Playback stopped by semantic barge-in while the user is still
            // speaking: keep command-mode capture and the in-flight segment.
            this.bargeKeepListening = false
            if (this.wake === null) this.maybeStartWake()
            return
          }
          if (this.wake !== null) {
            this.wake.setMode(this.state.followUp ? 'command' : 'wake')
            this.wake.resumeListening()
            if (this.state.followUp) this.startAwakeTimer()
          } else {
            this.maybeStartWake()
          }
        } else if (phase === 'awake') {
          // The wake engine stays alive and switches to command mode.
        } else if (phase === 'submitting' || phase === 'waiting' || phase === 'reading') {
          // Keep a wake-word listener alive during the turn so "大肥鱼" can
          // interrupt a pending or spoken reply. While a direct voice-chat
          // reply is being spoken, listen in command mode as well: starting
          // to talk should interrupt naturally, without another wake word.
          this.stopAwakeTimer()
          if (this.wake !== null) {
            this.wake.setMode(phase === 'reading' && this.chatFollowUp === true ? 'command' : 'wake')
            this.wake.resumeListening()
          } else {
            this.maybeStartWake()
          }
        } else {
          this.stopAwakeTimer()
          this.stopWake()
        }
      }

      start() {
        window.addEventListener('focus', this.windowFocus)
        document.addEventListener('visibilitychange', this.onVisibility)
      }

      dispose() {
        this.disposed = true
        if (this.enrollment?.timer) clearTimeout(this.enrollment.timer)
        this.enrollment = null
        window.removeEventListener('focus', this.windowFocus)
        document.removeEventListener('visibilitychange', this.onVisibility)
        this.generation += 1
        this.clearTimers()
        this.flowAbort?.abort()
        this.readAbort?.abort()
        try { this.player?.close() } catch {}
        this.player = null
        if (this.capture) { void this.capture.dispose(); this.capture = null }
        this.stopAwakeTimer()
        this.stopWake()
        this.stopAck()
        this.closeEvents()
        this.listeners.clear()
      }

      clearTimers() {
        if (this.recordingTimer !== null) clearTimeout(this.recordingTimer)
        if (this.waitTimer !== null) clearTimeout(this.waitTimer)
        if (this.connectionGrace !== null) clearTimeout(this.connectionGrace)
        if (this.awakeTimer !== null) clearTimeout(this.awakeTimer)
        this.recordingTimer = null
        this.waitTimer = null
        this.connectionGrace = null
        this.awakeTimer = null
      }

      stopAwakeTimer() {
        if (this.awakeTimer !== null) clearTimeout(this.awakeTimer)
        this.awakeTimer = null
      }

      stopWake() {
        const engine = this.wake
        this.wake = null
        if (engine) {
          try { engine.stop() } catch {}
        }
        if (this.state.wakeState !== 'off') this.setState({ wakeState: 'off' })
      }

      stopAck() {
        this.ackToken += 1
        if (this.ackAbort !== null) {
          try { this.ackAbort.abort() } catch {}
          this.ackAbort = null
        }
        if (this.ackPlayer !== null) {
          try { this.ackPlayer.close() } catch {}
          this.ackPlayer = null
        }
      }

      startWakeAck(voice, transcript, targetLabel = '', language = this.followUpLanguage) {
        const pending = this.playWakeAck(voice, transcript, targetLabel, language)
        this.ackPlayback = pending
        const clear = () => { if (this.ackPlayback === pending) this.ackPlayback = null }
        pending.then(clear, clear)
        return pending
      }

      async fetchWakeAck(voice, signal, language = '') {
        const response = await fetch(ACTION_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ action: 'ack', voice, language }),
          ...(signal === undefined ? {} : { signal }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.ok) {
          throw new Error(typeof data.error === 'string' && data.error !== '' ? data.error : `HTTP ${response.status}`)
        }
        const sampleRate = Number(data.sampleRate)
        if (typeof data.pcmBase64 !== 'string' || !(sampleRate > 0)) throw new Error('invalid wake acknowledgement audio')
        return { pcmBase64: data.pcmBase64, sampleRate, text: typeof data.text === 'string' ? data.text : '' }
      }

      async fetchWakeReply(transcript, voice, signal, targetLabel = '', language = '') {
        const response = await fetch(ACTION_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            action: 'wakeReply',
            sessionId: this.attachment?.sessionId ?? null,
            transcript,
            voice,
            language,
            ...(targetLabel === '' ? {} : { targetLabel }),
          }),
          ...(signal === undefined ? {} : { signal }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.ok) {
          throw new Error(typeof data.error === 'string' && data.error !== '' ? data.error : `HTTP ${response.status}`)
        }
        const sampleRate = Number(data.sampleRate)
        if (typeof data.text !== 'string' || data.text.trim() === ''
            || typeof data.pcmBase64 !== 'string' || !(sampleRate > 0)) {
          throw new Error('invalid smart wake reply')
        }
        return { text: data.text.trim(), pcmBase64: data.pcmBase64, sampleRate }
      }

      prefetchWakeAck() {
        if (this.state.ackText === '') return
        const targets = new Map()
        for (const group of this.state.wakeGroups) {
          const voice = typeof group.voice === 'string' ? group.voice : ''
          const language = group.language === 'en' ? 'en' : ''
          targets.set(`${voice}\u0000${language}`, { voice, language })
        }
        if (targets.size === 0) targets.set('\u0000', { voice: '', language: '' })
        for (const [cacheKey, target] of targets) {
          if (this.ackAudio.has(cacheKey) || this.ackFetch.has(cacheKey)) continue
          const pending = this.fetchWakeAck(target.voice, undefined, target.language)
            .then((audio) => { this.ackAudio.set(cacheKey, audio) })
            .catch(() => {})
            .finally(() => { this.ackFetch.delete(cacheKey) })
          this.ackFetch.set(cacheKey, pending)
        }
      }

      startAwakeTimer(ms = 15000) {
        this.stopAwakeTimer()
        this.awakeTimer = setTimeout(() => {
          this.awakeTimer = null
          if (this.state.phase === 'awake') {
            this.stopWake()
            this.setState({ phase: 'idle', followUp: false })
          } else if (this.state.phase === 'idle' && this.state.followUp) {
            this.setState({ followUp: false })
            this.wake?.setMode('wake')
          }
        }, ms)
      }

      async playWakeAck(voice, transcript, targetLabel = '', language = this.followUpLanguage) {
        this.stopAck()
        const token = this.ackToken
        const abort = new AbortController()
        this.ackAbort = abort
        const key = typeof voice === 'string' ? voice : ''
        const lang = language === 'en' ? 'en' : ''
        const ackKey = `${key}\u0000${lang}`
        const command = typeof transcript === 'string' ? transcript.trim() : ''
        try {
          let audio = null
          let text = ''
          try {
            const smart = await this.fetchWakeReply(command, key, abort.signal, targetLabel, lang)
            if (token !== this.ackToken) return
            audio = { pcmBase64: smart.pcmBase64, sampleRate: smart.sampleRate }
            text = smart.text
          } catch {
            if (token !== this.ackToken) return
          }
          if (audio === null) {
            audio = this.ackAudio.get(ackKey) ?? null
            if (audio === null) {
              const fetched = await this.fetchWakeAck(key, abort.signal, lang)
              if (token !== this.ackToken) return
              audio = fetched
              this.ackAudio.set(ackKey, fetched)
            }
            text = audio.text || (lang === 'en' ? "I'm here. Go ahead." : this.state.ackText || '')
          }
          if (token !== this.ackToken) return
          const player = createPcmPlayer()
          this.ackPlayer = player
          await player.resume()
          if (token !== this.ackToken) return
          const pcm = bytesFromBase64(audio.pcmBase64)
          const durationMs = pcm.byteLength / 2 / audio.sampleRate * 1000
          player.enqueue(pcm, audio.sampleRate)
          if (text !== '') {
            this.recentAckEcho = {
              norm: normalizeWakeText(text),
              until: Date.now() + durationMs + 1500,
            }
          }
          await waitPlaybackDrained(player, abort.signal)
        } catch (error) {
          if (token === this.ackToken && !abort.signal.aborted) {
            this.setState({ notice: { key: 'notice.wakeAckFailed', detail: errorMessage(error) } })
          }
        } finally {
          if (token === this.ackToken) {
            try { this.ackPlayer?.close() } catch {}
            this.ackPlayer = null
            if (this.ackAbort === abort) this.ackAbort = null
          }
        }
      }

      wakeListeningPhase() {
        const phase = this.state.phase
        return phase === 'idle' || phase === 'submitting' || phase === 'waiting' || phase === 'reading'
      }

      maybeStartWake() {
        if (this.disposed || !this.attachment) return
        if (this.state.voiceControl === false) return
        if (!this.wakeListeningPhase()) return
        if (this.state.wakeWord === '' || this.wakeBlocked) return
        if (this.wake !== null || this.wakeStarting) return
        void this.startWake()
      }

      async startWake() {
        if (this.state.voiceControl === false) return
        if (this.wakeStarting) return
        this.wakeStarting = true
        let failed = false
        try {
          this.setState({ wakeState: 'starting' })
          const speech = this.ctx.remote?.speech
          if (!speech || typeof speech.catalog !== 'function' || typeof speech.transcribe !== 'function') {
            throw new Error('speech service unavailable')
          }
          const catalog = await speech.catalog()
          if (this.disposed || this.state.voiceControl === false || !this.wakeListeningPhase() || !this.attachment) return
          if (!catalog?.ok) throw new Error(errorMessage(catalog?.error))
          const snapshot = catalog.value
          const local = snapshot.providers.find((provider) => provider.location === 'host-local')
          if (!local) throw new Error('no local speech recognizer is installed')
          const phase = local.preparation?.phase
          if (!['ready', 'standby', 'waking', 'loading', 'checking'].includes(phase)) {
            throw new Error(`the local speech recognizer is not ready (${phase})`)
          }
          const terms = buildWakeTerms(this.state.wakeGroups)
          if (terms.length === 0) return
          const engine = new WakeEngine(this, {
            providerId: local.id,
            language: this.state.followUp && this.followUpLanguage !== '' ? this.followUpLanguage : (snapshot.selection?.language ?? 'auto'),
            terms,
          })
          if (this.state.followUp) engine.setMode('command')
          await engine.start()
          if (this.disposed || this.state.voiceControl === false || !this.wakeListeningPhase() || !this.attachment) {
            engine.stop()
            return
          }
          this.wake = engine
          this.setState({ wakeState: 'watching' })
          if (this.state.phase === 'idle') {
            if (this.state.followUp) this.startAwakeTimer()
          } else {
            engine.setBargeIn(true)
            engine.setMode('wake')
            engine.resumeListening()
          }
          this.prefetchWakeAck()
        } catch (error) {
          failed = true
          this.wakeBlocked = true
          if (!this.disposed && (this.state.phase === 'idle' || this.state.phase === 'awake')) {
            this.stopWake()
            this.setState({
              phase: 'idle',
              wakeState: 'error',
              notice: { key: 'notice.wakeUnavailable', detail: errorMessage(error) },
            })
          } else if (!this.disposed) {
            this.stopWake()
            this.setState({ wakeState: 'error', notice: { key: 'notice.wakeFailed', detail: errorMessage(error) } })
          }
        } finally {
          this.wakeStarting = false
          if (!failed && !this.wake && !this.wakeBlocked && this.wakeListeningPhase()
              && this.attachment && this.state.wakeGroups.length > 0 && !this.disposed) {
            this.maybeStartWake()
          }
        }
      }

      async confirmOwner(wav) {
        if (this.state.voiceprint?.enabled === false) return true
        try {
          const result = await this.postAction({ action: 'speakerVerify', audioBase64: audioBase64(wav) })
          if (!result?.ok) return true
          const count = Number.isFinite(Number(result.count)) ? Number(result.count) : this.state.voiceprint.count
          const threshold = Number.isFinite(Number(result.threshold)) ? Number(result.threshold) : this.state.voiceprint.threshold
          const next = {
            ...this.state.voiceprint,
            enabled: result.enabled !== false,
            enrolled: result.enrolled === true,
            count,
            threshold,
          }
          if (next.enrolled !== this.state.voiceprint.enrolled || next.count !== this.state.voiceprint.count
              || next.threshold !== this.state.voiceprint.threshold) {
            this.setState({ voiceprint: next })
          }
          const match = result.match !== false
          if (match) this.ownerVerifiedAt = Date.now()
          const activeTurn = this.state.phase === 'submitting' || this.state.phase === 'waiting' || this.state.phase === 'reading'
          const recentOwner = this.ownerVerifiedAt > 0 && Date.now() - this.ownerVerifiedAt < 600000
          // Once this owner has passed verification in the current turn, an
          // interrupting wake phrase is checked without the strict score bar:
          // TTS playback and short phrases lower the score to ~0.31-0.42.
          const bargeGrace = !match && activeTurn && recentOwner
          const accepted = match || bargeGrace
          if (accepted && !match) this.ownerVerifiedAt = Date.now()
          return accepted
        } catch {
          // The wake path must keep working if the local speaker model is
          // temporarily unavailable; it simply falls back to wake-word only.
          return true
        }
      }

      voiceprintVoice() {
        const group = this.state.wakeGroups.find((entry) => typeof entry.voice === 'string' && entry.voice !== '')
        return group?.voice || ''
      }

      async speakPrompt(text, voice = '', transient = false) {
        let player = null
        let token = -1
        try {
          const data = await this.postAction({ action: 'speak', text, voice: voice || this.voiceprintVoice(), ...(transient ? { transient: true } : {}) })
          if (!data?.ok || typeof data.pcmBase64 !== 'string' || !(Number(data.sampleRate) > 0)) return
          this.stopAck()
          token = this.ackToken
          player = createPcmPlayer()
          this.ackPlayer = player
          await player.resume()
          if (token !== this.ackToken) return
          player.enqueue(bytesFromBase64(data.pcmBase64), Number(data.sampleRate))
          await waitPlaybackDrained(player, new AbortController().signal)
        } catch {}
        finally {
          if (player !== null && token === this.ackToken && this.ackPlayer === player) {
            try { this.ackPlayer?.close() } catch {}
            this.ackPlayer = null
          }
        }
      }

      async beginVoiceprintEnrollment() {
        if (this.disposed) return
        if (this.enrollment !== null) {
          if (this.enrollment.timer) clearTimeout(this.enrollment.timer)
          this.enrollment = null
        }
        this.stopAwakeTimer()
        if (this.state.phase !== 'idle') this.cancelActive(null)
        else if (this.state.followUp) this.setState({ followUp: false })
        this.stopAck()
        let reset = null
        try { reset = await this.postAction({ action: 'speakerReset' }) } catch {}
        if (!reset?.ok) {
          this.setState({ notice: { key: 'notice.voiceprintResetFailed', detail: '无法清除旧声纹' } })
          return
        }
        if (this.wake === null) {
          this.wakeBlocked = false
          if (!this.wakeStarting) await this.startWake()
          for (let i = 0; i < 30 && this.wake === null && this.wakeStarting; i++) {
            await new Promise((resolve) => setTimeout(resolve, 100))
          }
        }
        if (this.wake === null) {
          this.setState({ notice: { key: 'notice.voiceprintResetFailed', detail: '唤醒词监听没有启动' } })
          return
        }
        const session = { total: 3, collected: 0, timer: null }
        this.enrollment = session
        this.setState({ notice: { key: 'notice.enrolling', detail: '0' } })
        session.timer = setTimeout(() => {
          if (this.enrollment !== session) return
          this.enrollment = null
          this.setState({ notice: { key: 'notice.enrollingTimeout' } })
          this.wake?.setMode('wake')
          this.wake?.resumeListening()
        }, 60000)
        this.wake.setMode('command')
        this.wake.pauseListening()
        await this.speakPrompt('好，我们重新录入声纹。请自然地说三句话，比如：我是大肥鱼的主人。')
        if (this.enrollment === session) this.wake?.resumeListening()
      }

      async captureVoiceprintSample(wav) {
        const session = this.enrollment
        if (session === null) return
        try {
          const result = await this.postAction({ action: 'speakerEnroll', audioBase64: audioBase64(wav) })
          if (!result?.ok) throw new Error(result?.error || 'voiceprint enrollment failed')
          session.collected += 1
        } catch {
          await this.speakPrompt('这句没有录清楚，请再自然地说一遍。')
          return
        }
        if (session.collected >= session.total) {
          if (session.timer) clearTimeout(session.timer)
          this.enrollment = null
          this.setState({ notice: null })
          this.wake?.setMode('wake')
          await this.speakPrompt('好了，重新录入完成。以后我只认你的声音。')
          return
        }
        this.setState({ notice: { key: 'notice.enrolling', detail: String(session.collected) } })
        await this.speakPrompt(`很好。还要录 ${session.total - session.collected} 段，请再说一句自然的话。`)
      }

      onWakePhrase(rest, term, option) {
        if (this.state.voiceControl === false) return
        if (this.state.phase === 'submitting' || this.state.phase === 'waiting' || this.state.phase === 'reading') {
          // Barge-in: cancel the pending submission/watch and any answer audio,
          // then handle this new wake phrase like a fresh wake.
          this.cancelActive(null, false, this.attachment?.sessionId)
        } else if (this.state.phase !== 'idle') {
          return
        }
        this.replyVoice = typeof option?.voice === 'string' && option.voice !== '' ? option.voice : null
        this.followUpLanguage = typeof option?.language === 'string' ? option.language : ''
        this.wake?.setLanguage(option?.language || '')
        this.recentAckEcho = null
        const voice = option?.voice || ''
        const command = typeof rest === 'string' ? rest.trim() : ''
        if (normalizeWakeText(command).length >= 2) {
          void this.routeWakeCommand(command, voice, this.followUpLanguage)
          return
        }
        this.stopAwakeTimer()
        this.setState({ phase: 'awake', notice: null, followUp: true })
        this.wake?.setMode('command')
        this.wake?.setLanguage(option?.language || '')
        this.wake?.resumeListening()
        this.startAwakeTimer()
        void this.startWakeAck(voice, '')
      }

      async waitForAttachment(predicate, timeoutMs) {
        const deadline = Date.now() + timeoutMs
        while (Date.now() < deadline && !this.disposed) {
          if (this.attachment && predicate(this.attachment.sessionId)) return true
          await new Promise((resolve) => setTimeout(resolve, 80))
        }
        return false
      }

      async routeWakeCommand(command, voice, language = this.followUpLanguage) {
        const attachment = this.attachment
        if (!attachment || (this.state.phase !== 'idle' && this.state.phase !== 'awake')) return
        this.chatFollowUp = false
        const currentSessionId = attachment.sessionId
        const routeFailure = () => {
          this.setState({ phase: 'idle', followUp: false, notice: { key: 'notice.routeFailed' } })
          if (this.wake) {
            this.wake.setMode('wake')
            this.wake.resumeListening()
          } else {
            this.maybeStartWake()
          }
        }
        this.setState({ followUp: true })
        let route = null
        try {
          route = await this.postAction({ action: 'routeCommand', text: command, currentSessionId, language })
        } catch {}
        if (this.disposed || (this.state.phase !== 'idle' && this.state.phase !== 'awake') || this.attachment?.sessionId !== currentSessionId) return
        if (!route || route.ok !== true) {
          routeFailure()
          return
        }
        if (route.target === 'chat') {
          // Ordinary conversation is answered by the voice assistant itself and
          // shown in 对话记录; it does not open or write to any DSH session.
          this.chatFollowUp = true
          this.routeTitle = ''
          void this.startVoiceChat(command, voice, route.searchQuery, language)
          return
        }
        const routeTitle = typeof route.targetTitle === 'string' ? route.targetTitle : ''
        const isCurrent = route.target === 'current' || route.sessionId === currentSessionId
        if (isCurrent) {
          this.routeTitle = routeTitle
          void this.startWakeAck(voice, command, routeTitle, language)
          this.beginWakeSubmission(command, language)
          return
        }
        if (route.target !== 'session' && route.target !== 'new') {
          routeFailure()
          return
        }
        let targetId = route.target === 'session' && typeof route.sessionId === 'string' ? route.sessionId : null
        if (route.target === 'session' && targetId === null) {
          routeFailure()
          return
        }
        // Say which conversation is being handled before the UI switches.
        const targetLabel = route.target === 'new' ? (language === 'en' ? 'a new conversation' : '新会话') : routeTitle
        await this.startWakeAck(voice, command, targetLabel, language)
        if (this.disposed || (this.state.phase !== 'idle' && this.state.phase !== 'awake') || this.attachment?.sessionId !== currentSessionId) return
        try {
          if (route.target === 'session') this.ctx.uiWorkspace.openSession(targetId)
          else this.ctx.uiWorkspace.startSession()
        } catch {
          routeFailure()
          return
        }
        const targetTitle = routeTitle || (language === 'en' ? 'Target conversation' : '目标会话')
        const ok = await this.waitForAttachment(
          (id) => route.target === 'session' ? id === targetId : id !== currentSessionId,
          6000,
        )
        if (!ok || this.disposed || this.state.phase !== 'idle' || !this.attachment) {
          routeFailure()
          return
        }
        this.routeTitle = targetTitle
        this.setState({ followUp: false })
        void this.submitRoutedTask(command, this.attachment, language)
      }

      /**
       * A command handed to another real DSH session uses a host-side completion
       * hook: install the hook, submit the voice text, and return to idle. The
       * client does not wait/track the session; the hook speaks a completion
       * notice when the voice-initiated turn ends.
       */
      async submitRoutedTask(text, attachment, language = this.followUpLanguage) {
        const value = typeof text === 'string' ? text.trim() : ''
        if (value === '') return
        const run = ++this.generation
        this.setState({ phase: 'submitting', notice: null })
        const fail = (key, detail) => {
          if (run !== this.generation) return
          this.setState({
            phase: 'idle', followUp: false, chatPending: false,
            notice: { key, ...(detail === undefined ? {} : { detail }) },
          })
        }
        const viewBefore = (() => { try { return attachment.read() } catch { return undefined } })()
        if (!viewBefore) { fail('notice.noSession'); return }
        if (viewBefore.locked === true) { fail('notice.locked'); return }
        if (typeof viewBefore.draft === 'string' && viewBefore.draft.trim() !== '') { fail('notice.draftNotEmpty'); return }
        try {
          const hooked = await this.postAction({
            action: 'watch', sessionId: attachment.sessionId, notifyOnly: true, language,
          })
          if (!hooked?.ok) throw new Error(hooked?.error ?? 'watch failed')
        } catch (error) {
          fail('notice.hostUnavailable')
          return
        }
        if (run !== this.generation || this.disposed || this.attachment?.sessionId !== attachment.sessionId) {
          void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
          this.setState({ phase: 'idle', followUp: false, chatPending: false })
          return
        }
        try {
          const current = attachment.read()
          if (!current || current.locked === true || typeof current.draft !== 'string' || current.draft.trim() !== '') {
            void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
            this.setState({
              phase: 'idle', followUp: false, chatPending: false,
              notice: { key: current?.locked === true ? 'notice.locked' : 'notice.draftNotEmpty' },
            })
            return
          }
          current.inputActions.setDraft(value)
          current.inputActions.submit()
        } catch (error) {
          void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
          try { attachment.read()?.inputActions.setDraft(value) } catch {}
          fail('notice.hostUnavailable')
          return
        }
        // Submitted and hooked. No waitTimer, no reply watch, no read-aloud of
        // the full reply: return to idle and let the completion hook notify.
        this.stopAwakeTimer()
        this.setState({ phase: 'idle', followUp: false, chatPending: false, notice: null })
      }

      async startVoiceChat(command, voice, searchQuery = null, language = this.followUpLanguage) {
        const text = typeof command === 'string' ? command.trim() : ''
        if (text === '') return
        const run = ++this.generation
        this.chatSpokenText = ''
        this.bargeDucked = false
        this.bargeConfirmed = false
        this.bargeKeepListening = false
        setPlaybackDuck(1, 60)
        const staleStreamId = this.chatStreamId
        this.chatStreamId = null
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        if (staleStreamId !== null) void this.postAction({ action: 'cancelSpeech', streamId: staleStreamId }).catch(() => {})
        this.stopAwakeTimer()
        this.stopAck()
        this.clearFiller()
        this.clearPendingVoiceReply(null)
        const requestId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
          ? crypto.randomUUID()
          : `voice-req-${Date.now()}-${Math.random().toString(36).slice(2)}`
        this.setState({ phase: 'waiting', notice: null, followUp: true, chatPending: true })
        if (this.state.autoRead !== false) this.scheduleFillers(run, voice, searchQuery, text, language)
        let accepted = null
        const replyPromise = new Promise((resolve) => {
          this.pendingVoiceReply = { requestId, resolve }
          this.voiceReplyTimeout = setTimeout(() => {
            this.clearPendingVoiceReply({ ok: false, error: '等待助手回复超时' })
          }, 40 * 60 * 1000)
        })
        try {
          accepted = await this.postAction({
            action: 'voiceChat', text, requestId, sessionId: this.attachment?.sessionId ?? null,
            searchQuery: typeof searchQuery === 'string' && searchQuery.trim() !== '' ? searchQuery.trim() : null,
            language,
          })
        } catch (error) {
          accepted = { ok: false, error: errorMessage(error) }
        }
        if (run !== this.generation) {
          this.clearFiller()
          this.clearPendingVoiceReply(null)
          return
        }
        if (!accepted?.ok) {
          this.clearFiller()
          this.clearPendingVoiceReply(null)
          this.chatFollowUp = false
          this.setState({
            phase: 'idle', followUp: false, chatPending: false,
            notice: { key: 'notice.chatFailed', detail: errorMessage(accepted?.error) },
          })
          return
        }
        // The host now returns immediately and delivers the actual answer via
        // the voiceReply SSE event, so long tasks are not cut off by HTTP timeouts.
        const result = await replyPromise
        this.clearFiller()
        if (run !== this.generation) return
        if (!result?.ok || typeof result.text !== 'string' || result.text.trim() === '') {
          this.chatFollowUp = false
          this.setState({
            phase: 'idle', followUp: false, chatPending: false,
            notice: { key: 'notice.chatFailed', detail: errorMessage(result?.error ?? '未收到助手回复') },
          })
          return
        }
        this.setState({ chatPending: false })
        if (this.state.autoRead === false) {
          this.setState({ phase: 'idle' })
          return
        }
        this.chatSpokenText = result.text
        this.setState({ phase: 'reading' })
        await this.speakStream(result.text, voice || '')
        if (run !== this.generation) return
        this.chatSpokenText = ''
        this.bargeDucked = false
        this.bargeConfirmed = false
        setPlaybackDuck(1, 60)
        this.setState({ phase: 'idle' })
      }

      clearPendingVoiceReply(result = null) {
        if (this.voiceReplyTimeout !== null) clearTimeout(this.voiceReplyTimeout)
        this.voiceReplyTimeout = null
        const pending = this.pendingVoiceReply
        this.pendingVoiceReply = null
        if (pending !== null) pending.resolve(result)
      }

      clearFiller() {
        if (Array.isArray(this.fillerTimers)) {
          for (const timer of this.fillerTimers) clearTimeout(timer)
        }
        this.fillerTimers = []
        const player = this.fillerPlayer
        this.fillerPlayer = null
        if (player !== null) {
          try { player.close() } catch {}
          if (this.ackPlayer === player) this.ackPlayer = null
        }
      }

      scheduleFillers(run, voice, searchQuery, commandText, language = this.followUpLanguage) {
        this.clearFiller()
        const english = language === 'en'
        const say = (text) => {
          if (run !== this.generation || this.state.phase !== 'waiting' || this.state.chatPending !== true) return
          void this.playFiller(text, voice, run)
        }
        const lookup = (typeof searchQuery === 'string' && searchQuery.trim() !== '')
          || /天气|气温|温度|新闻|最新|实时|股价|汇率|油价|金价|比分|赛程|热搜|价格|多少钱|查一下|查查|搜索/.test(commandText)
          || /\b(?:weather|forecast|news|latest|real[- ]time|stock|price|exchange rate|score|schedule|search|look up)\b/i.test(commandText)
        const first = english
          ? (lookup ? 'Let me look that up for you. One moment.' : 'One moment, this may take a little while.')
          : (lookup ? '好的，我查一下，请稍等。' : '请等一下哦，可能需要一些时间。')
        this.fillerTimers.push(setTimeout(() => say(first), 1300))
        this.fillerTimers.push(setTimeout(() => say(english ? 'Still working on it. Please give me a moment.' : '还在处理中，请再稍等一会儿哦。'), 15000))
        this.fillerTimers.push(setTimeout(() => say(english ? "This is taking a little longer. I'm still working on it, thanks for waiting." : '这个任务比较花时间，还在处理中，请稍等。'), 45000))
      }

      async playFiller(text, voice, run) {
        try {
          const result = await this.postAction({ action: 'speak', text, voice: voice || this.voiceprintVoice() })
          if (run !== this.generation || this.state.phase !== 'waiting') return
          if (!result?.ok || typeof result.pcmBase64 !== 'string' || !(Number(result.sampleRate) > 0)) return
          const previous = this.fillerPlayer
          if (previous !== null) {
            this.fillerPlayer = null
            try { previous.close() } catch {}
            if (this.ackPlayer === previous) this.ackPlayer = null
          }
          const player = createPcmPlayer()
          this.fillerPlayer = player
          this.ackPlayer = player
          await player.resume()
          if (run !== this.generation || this.state.phase !== 'waiting' || this.fillerPlayer !== player) {
            try { player.close() } catch {}
            if (this.ackPlayer === player) this.ackPlayer = null
            return
          }
          player.enqueue(bytesFromBase64(result.pcmBase64), Number(result.sampleRate))
        } catch {}
      }

      onAecMode(mode) {
        const value = typeof mode === 'string' ? mode : ''
        if (value !== this.state.aecMode) this.setState({ aecMode: value })
      }

      onAecStats(stats) {
        this.aecStats = stats
        const now = Date.now()
        if (now - this.aecStatsStateAt < 1500) return
        this.aecStatsStateAt = now
        const erle = typeof stats?.erleDb === 'number' ? Math.round(stats.erleDb * 10) / 10 : null
        const delay = typeof stats?.delayMs === 'number' ? Math.round(stats.delayMs * 10) / 10 : null
        if (erle !== this.state.aecErleDb || delay !== this.state.aecDelayMs) {
          this.setState({ aecErleDb: erle, aecDelayMs: delay })
        }
      }

      /** The VAD heard sustained target speech. Duck first; confirm before stopping. */
      onSpeechActive(durationMs) {
        if (this.state.phase !== 'reading' || this.chatFollowUp !== true) return
        if (!this.bargeDucked) {
          this.bargeDucked = true
          setPlaybackDuck(0.28, 35)
        }
        // Partial transcripts normally confirm first. If they are unavailable
        // (slow STT), sustained speech confirms after a longer grace period.
        if (this.bargeConfirmed !== true && durationMs >= 1100) this.stopChatReadingForBarge()
      }

      /** Incremental transcript while the user is speaking (command mode). */
      onPartialTranscript(text, meta) {
        const value = typeof text === 'string' ? text.trim() : ''
        if (value === '') return
        const stripped = value.replace(/^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu, '').trim()
        const said = normalizeWakeText(value)
        if (said === '') return

        if (this.state.phase === 'reading' && this.chatFollowUp === true) {
          const spoken = normalizeWakeText(this.chatSpokenText || '')
          if (spoken !== '' && spokenOverlap(said, spoken) > 0.6) return
          if (BACKCHANNEL_RE.test(stripped)) return
          // A real request or an explicit stop command is enough to confirm a
          // barge-in before the user has finished the sentence.
          if (STOP_COMMAND_RE.test(stripped) || stripped.length >= 3) this.stopChatReadingForBarge()
          return
        }

        // Semantic end-of-turn hints for follow-up / wake-command listening.
        if (this.wake !== null && this.state.phase === 'idle') {
          const trimmed = stripped.replace(/[，,、；;：:]+$/u, '')
          const question = /(?:怎么样|怎么|为什么|什么|哪里|哪儿|几点|多少|多久|多远|谁|吗|呢|吧)$/.test(trimmed)
          const terminal = /[。！？!?]$/.test(value)
          const request = /^(?:请|帮|把|告诉我|查一下|查查|打开|关闭|停止|开始|新开|新建|去|在)/.test(trimmed) && trimmed.length >= 6
          const continues = /(?:因为|然后|还有|就是|那个|这个|的话|但是|不过|而且|所以|比如|像|跟|和|把|被|在|对|给|让|请帮我|我想|我要|能不能|可以|如果|虽然|或者|、|，|,)$/.test(trimmed)
          if (continues) this.wake.setAdaptiveEndSilence(950)
          else if (question || terminal || request) this.wake.setAdaptiveEndSilence(300)
          else if (trimmed.length >= 8) this.wake.setAdaptiveEndSilence(550)
          else this.wake.setAdaptiveEndSilence(this.wake.baseEndSilenceMs || 800)
        }
      }

      /**
       * Confirmed barge-in while a direct-chat reply is playing. Stop audio and
       * invalidate the current turn, but keep listening in command mode without
       * resetting the user's in-progress speech segment.
       */
      stopChatReadingForBarge() {
        if (this.state.phase !== 'reading') return
        this.bargeConfirmed = true
        this.generation += 1
        this.chatSpokenText = ''
        const streamId = this.chatStreamId
        this.chatStreamId = null
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        this.stopAck()
        if (streamId !== null) void this.postAction({ action: 'cancelSpeech', streamId }).catch(() => {})
        this.bargeDucked = false
        this.bargeConfirmed = false
        this.chatFollowUp = true
        this.bargeKeepListening = true
        setPlaybackDuck(1, 60)
        this.stopAwakeTimer()
        this.setState({ phase: 'idle', followUp: true, chatPending: false, notice: null })
        this.startAwakeTimer()
      }

      onVoiceStream(message) {
        const streamId = typeof message.streamId === 'string' ? message.streamId : ''
        if (streamId === '' || streamId !== this.chatStreamId) return
        if (this.state.phase !== 'reading') return
        if (message.phase === 'chunk') {
          const sampleRate = Number(message.sampleRate)
          if (typeof message.pcmBase64 !== 'string' || !(sampleRate > 0)) return
          if (this.chatStreamPlayer === null) {
            const player = createPcmPlayer()
            this.chatStreamPlayer = player
            this.ackPlayer = player
            this.chatStreamPending = []
            this.chatStreamReady = false
            void player.resume().then(() => {
              if (this.chatStreamId !== streamId || this.chatStreamPlayer !== player) return
              const queued = this.chatStreamPending ?? []
              this.chatStreamPending = null
              for (const item of queued) player.enqueue(bytesFromBase64(item.pcmBase64), item.sampleRate)
              this.chatStreamReady = true
            }).catch(() => {
              if (this.chatStreamId !== streamId) return
              this.chatStreamFailed = 'audio playback failed'
              this.chatStreamReady = true
              this.chatStreamEnded = true
            })
          }
          if (this.chatStreamPending !== null) this.chatStreamPending.push({ pcmBase64: message.pcmBase64, sampleRate })
          else this.chatStreamPlayer.enqueue(bytesFromBase64(message.pcmBase64), sampleRate)
          return
        }
        if (message.phase === 'end') {
          this.chatStreamEnded = true
          return
        }
        if (message.phase === 'error') {
          this.chatStreamFailed = typeof message.error === 'string' ? message.error : 'speech stream failed'
          this.chatStreamEnded = true
        }
      }

      async speakStream(text, voice = '') {
        const streamId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
          ? crypto.randomUUID()
          : `voice-stream-${Date.now()}-${Math.random().toString(36).slice(2)}`
        this.chatStreamId = streamId
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        let failed = false
        try {
          const result = await this.postAction({
            action: 'speakStream', text, voice: voice || this.voiceprintVoice(), streamId,
          })
          if (!result?.ok) {
            failed = true
            this.chatStreamFailed = errorMessage(result?.error)
          }
        } catch (error) {
          failed = true
          this.chatStreamFailed = errorMessage(error)
        }
        if (failed) this.chatStreamEnded = true
        const deadline = Date.now() + 600000
        while (this.chatStreamId === streamId) {
          if (this.chatStreamEnded && (this.chatStreamReady || this.chatStreamPlayer === null)) break
          if (Date.now() > deadline) {
            this.chatStreamFailed = 'speech stream timed out'
            break
          }
          await new Promise((resolve) => setTimeout(resolve, 30))
        }
        if (this.chatStreamId !== streamId) return false
        const player = this.chatStreamPlayer
        if (player !== null) {
          await waitPlaybackDrained(player, new AbortController().signal)
          if (this.chatStreamId !== streamId) return false
          try { player.close() } catch {}
          if (this.ackPlayer === player) this.ackPlayer = null
        }
        const streamError = this.chatStreamFailed
        this.chatStreamId = null
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        if (streamError) {
          this.setState({ notice: { key: 'notice.ttsFailed', detail: streamError } })
          return false
        }
        return true
      }

      onWakeCommand(text) {
        if (this.state.voiceControl === false) return
        const command = typeof text === 'string' ? text.trim() : ''
        if (command === '') {
          this.wake?.resumeListening()
          return
        }
        const echo = this.recentAckEcho
        if (echo !== null && Date.now() <= echo.until) {
          const normalized = normalizeWakeText(command)
          if (normalized !== '' && (normalized === echo.norm || echo.norm.includes(normalized) || normalized.includes(echo.norm))) {
            this.wake?.resumeListening()
            return
          }
        }
        if (this.state.phase === 'reading' && this.chatFollowUp === true) {
          // Direct-chat reading: the wake engine is in command mode. Any real
          // user speech interrupts the spoken reply; no wake word needed.
          const normalize = (value) => normalizeWakeText(value)
          const said = normalize(command)
          const spoken = normalize(this.chatSpokenText || '')
          const restoreAfterIgnore = () => {
            setPlaybackDuck(1, 80)
            this.bargeDucked = false
            this.wake?.resumeListening()
          }
          if (spoken !== '' && said !== '') {
            if (said.length >= 2 && spoken.includes(said)) {
              restoreAfterIgnore()
              return
            }
            if (said.length >= 4) {
              const total = said.length - 1
              let hits = 0
              for (let i = 0; i < total; i += 1) {
                if (spoken.includes(said.slice(i, i + 2))) hits += 1
              }
              if (hits / total > 0.6) {
                restoreAfterIgnore()
                return
              }
            }
          }
          const stripped = command.replace(/^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu, '').trim()
          if (BACKCHANNEL_RE.test(stripped)) {
            // A brief acknowledgement while the assistant speaks is listener
            // support, not a request for the floor: keep reading.
            restoreAfterIgnore()
            return
          }
          const stopWords = STOP_COMMAND_RE
          let next = command
          let wakeOnly = false
          if (this.wake !== null) {
            const found = matchWakePhrase(command, this.wake.terms, true)
            if (found !== null) {
              next = found.rest
              wakeOnly = found.rest === ''
            }
          }
          if (stopWords.test(stripped) || wakeOnly) {
            this.cancelActive(null, false, this.attachment?.sessionId)
            this.chatFollowUp = true
            this.setState({ phase: 'idle', followUp: true })
            this.startAwakeTimer()
            if (this.wake !== null) {
              this.wake.setMode('command')
              this.wake.resumeListening()
            }
            return
          }
          if (normalizeWakeText(next).length < 2) {
            restoreAfterIgnore()
            return
          }
          this.cancelActive(null, false, this.attachment?.sessionId)
          this.routeTitle = ''
          void this.routeWakeCommand(next, this.replyVoice || '', this.followUpLanguage)
          return
        }
        const listeningForFollowUp = this.state.phase === 'idle' && this.state.followUp === true
        if (this.state.phase !== 'awake' && !listeningForFollowUp) return
        if (listeningForFollowUp && this.wake) {
          // During a continuous follow-up window only a wake word at the start
          // of the utterance starts a new wake turn. A wake word mentioned in
          // the middle of a sentence (e.g. "你的名字就叫大肥鱼，你知道吗？")
          // must stay part of the follow-up command, not truncate it.
          const found = matchWakePhrase(command, this.wake.terms, true)
          if (found !== null) {
            this.onWakePhrase(found.rest, found.term, found.option)
            return
          }
        }
        if (normalizeWakeText(command).length < 2) {
          this.wake?.resumeListening()
          return
        }
        this.stopAwakeTimer()
        this.stopAck()
        if (this.state.phase === 'awake' || this.chatFollowUp) {
          void this.routeWakeCommand(command, this.replyVoice || '', this.followUpLanguage)
          return
        }
        void this.startWakeAck(this.replyVoice || '', command, this.routeTitle || '', this.followUpLanguage)
        this.beginWakeSubmission(command, this.followUpLanguage)
      }

      onWakeProblem(message) {
        this.stopAwakeTimer()
        this.stopWake()
        this.stopAck()
        this.wakeBlocked = true
        if (this.state.phase === 'idle' || this.state.phase === 'awake') {
          this.setState({
            phase: 'idle',
            followUp: false,
            wakeState: 'error',
            notice: { key: 'notice.wakeFailed', detail: message },
          })
        }
      }

      beginWakeSubmission(text, language = this.followUpLanguage) {
        if (!this.attachment) return
        this.stopAwakeTimer()
        this.clearTimers()
        const run = ++this.generation
        this.flowAbort = new AbortController()
        void this.submitTranscript(text, this.attachment, run, language).catch((error) => {
          if (run !== this.generation) return
          this.setState({ phase: 'idle', notice: { key: 'notice.sttFailed', detail: errorMessage(error) } })
        })
      }

      onVisibility = () => {
        if (!this.attachment) return
        if (document.visibilityState === 'visible') this.connectEvents()
      }

      reportFocus() {
        if (!this.attachment) return
        const sessionId = this.attachment.sessionId
        void this.postAction({ action: 'focus', sessionId }).catch(() => {})
      }

      attach(sessionId, read) {
        if (this.attachment?.sessionId === sessionId) {
          this.attachment.read = read
          return () => {}
        }
        if (this.attachment) this.detach(this.attachment.sessionId)
        this.attachment = { sessionId, read }
        this.connectEvents()
        this.reportFocus()
        this.maybeStartWake()
        return () => { this.detach(sessionId) }
      }

      detach(sessionId) {
        if (this.attachment?.sessionId !== sessionId) return
        if (this.enrollment?.timer) clearTimeout(this.enrollment.timer)
        this.enrollment = null
        this.stopAwakeTimer()
        this.stopWake()
        this.attachment = null
        this.cancelActive(null, true, sessionId)
        this.closeEvents()
      }

      connectEvents() {
        if (this.disposed || !this.attachment) return
        const sessionId = this.attachment.sessionId
        if (this.eventSource !== null && this.eventSourceSession === sessionId) return
        this.closeEvents()
        this.eventSourceSession = sessionId
        let source
        try {
          source = new EventSource(`${EVENTS_PATH}?sessionId=${encodeURIComponent(sessionId)}`)
        } catch (error) {
          this.setState({ connected: false, notice: { key: 'notice.connection' } })
          return
        }
        this.eventSource = source
        source.onmessage = (event) => {
          if (this.eventSource !== source) return
          let message
          try { message = JSON.parse(event.data) } catch { return }
          this.onServerMessage(message)
        }
        source.onerror = () => {
          if (this.eventSource !== source) return
          this.setState({ connected: false })
          if (this.connectionGrace === null && this.state.phase === 'idle') {
            this.connectionGrace = setTimeout(() => {
              this.connectionGrace = null
              if (!this.disposed && !this.state.connected) {
                this.setState({ notice: { key: 'notice.connection' } })
              }
            }, 4000)
          }
        }
      }

      closeEvents() {
        if (this.connectionGrace !== null) clearTimeout(this.connectionGrace)
        this.connectionGrace = null
        if (this.eventSource !== null) {
          try { this.eventSource.close() } catch {}
        }
        this.eventSource = null
        this.eventSourceSession = undefined
      }

      onServerMessage(message) {
        if (!message || typeof message !== 'object') return
        if (message.type === 'hello') {
          this.closeConnectionGrace()
          const wakeGroups = (Array.isArray(message.wakeGroups) ? message.wakeGroups : [])
            .filter((group) => group && typeof group.word === 'string' && group.word.trim() !== '')
            .map((group) => ({
              word: group.word.trim(),
              aliases: Array.isArray(group.aliases)
                ? group.aliases.filter((alias) => typeof alias === 'string' && alias.trim() !== '').map((alias) => alias.trim())
                : [],
              voice: typeof group.voice === 'string' ? group.voice.trim() : '',
              language: typeof group.language === 'string' ? group.language.trim() : '',
            }))
          if (wakeGroups.length === 0 && typeof message.wakeWord === 'string' && message.wakeWord !== '') {
            wakeGroups.push({
              word: message.wakeWord,
              aliases: Array.isArray(message.wakeAliases) ? message.wakeAliases.filter((alias) => typeof alias === 'string' && alias !== '') : [],
              voice: '',
              language: '',
            })
          }
          const wakeWord = wakeGroups.map((group) => group.word).join('、')
          const wakeChanged = JSON.stringify(wakeGroups) !== JSON.stringify(this.state.wakeGroups)
          const ackText = typeof message.ackText === 'string' ? message.ackText : ''
          const previousAckText = this.state.ackText
          const nextVoiceControl = message.voiceControl !== false
          this.setState({
            connected: true,
            hotkey: typeof message.hotkey === 'string' && message.hotkey !== '' ? message.hotkey : this.state.hotkey,
            helperReady: message.helperReady === true,
            helperMessage: typeof message.helperMessage === 'string' ? message.helperMessage : null,
            autoRead: message.autoRead !== false,
            showStatusText: message.showStatusText !== false,
            completeNotifications: message.completeNotifications !== false,
            maxSeconds: Number.isFinite(Number(message.maxSeconds)) ? Number(message.maxSeconds) : this.state.maxSeconds,
            wakeWord,
            wakeGroups,
            ackText,
            voiceprint: message.voiceprint && typeof message.voiceprint === 'object'
              ? { ...this.state.voiceprint, ...message.voiceprint }
              : this.state.voiceprint,
          })
          this.applyVoiceControlState(nextVoiceControl)
          if (wakeChanged || ackText !== previousAckText) {
            this.ackAudio = new Map()
            this.ackFetch = new Map()
          }
          this.wakeBlocked = false
          if (wakeChanged) this.stopWake()
          if (this.state.phase === 'idle') {
            this.maybeStartWake()
            this.prefetchWakeAck()
          }
          this.sendListeningState(this.isListening())
          if (message.hotkeyConfigured === false) {
            this.showHelperNotice(message.helperMessage, true)
          } else if (message.helperReady === false && typeof message.helperMessage === 'string' && message.helperMessage !== '') {
            this.showHelperNotice(message.helperMessage, false)
          }
          return
        }
        if (message.type === 'helper') {
          this.setState({
            helperReady: message.ready === true,
            helperMessage: typeof message.message === 'string' ? message.message : null,
          })
          if (message.ready !== true) this.showHelperNotice(message.message, false)
          return
        }
        if (message.type === 'settings') {
          if (message.voiceprint && typeof message.voiceprint === 'object') {
            this.setState({ voiceprint: { ...this.state.voiceprint, ...message.voiceprint } })
          }
          if (typeof message.settings?.voiceControl === 'boolean') {
            this.applyVoiceControlState(message.settings.voiceControl)
          }
          if (typeof message.settings?.completeNotifications === 'boolean') {
            this.setState({ completeNotifications: message.settings.completeNotifications })
          }
          return
        }
        if (message.type === 'hotkey') {
          if (this.state.voiceControl === false) {
            this.notice('voiceControlOff')
            return
          }
          if (message.action === 'voiceprint') {
            void this.beginVoiceprintEnrollment()
            return
          }
          const attached = this.attachment?.sessionId
          if (!attached) return
          if (message.sessionId && message.sessionId !== attached) return
          this.toggle()
          return
        }
        if (message.type === 'reply') {
          const attached = this.attachment?.sessionId
          if (!attached || message.sessionId !== attached) return
          if (this.state.phase !== 'waiting') return
          this.onReply(message)
          return
        }
        if (message.type === 'completionNotice') {
          if (this.state.voiceControl === false) return
          this.queueCompletionNotice(message)
          return
        }
        if (message.type === 'voiceHistory') {
          this.setState({ historyRevision: (this.state.historyRevision ?? 0) + 1 })
          return
        }
        if (message.type === 'voiceStream') {
          this.onVoiceStream(message)
          return
        }
        if (message.type === 'voiceReply') {
          const pending = this.pendingVoiceReply
          if (pending !== null && message.requestId === pending.requestId) this.clearPendingVoiceReply(message)
        }
      }

      closeConnectionGrace() {
        if (this.connectionGrace !== null) clearTimeout(this.connectionGrace)
        this.connectionGrace = null
      }

      showHelperNotice(message, configError) {
        const text = message || 'unknown error'
        if (this.lastHelperNotice === text) return
        this.lastHelperNotice = text
        if (this.state.phase === 'idle') {
          this.setState({ notice: { key: configError ? 'notice.hotkeyConfig' : 'notice.hotkeyFailed', detail: text } })
        }
      }

      async postAction(payload) {
        const response = await fetch(ACTION_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return await response.json().catch(() => ({}))
      }

      notice(code, detail) {
        this.setState({ notice: { key: `notice.${code}`, detail } })
      }

      dismissNotice() {
        this.setState({ notice: null })
        if (this.wakeBlocked && this.state.phase === 'idle') {
          this.wakeBlocked = false
          this.maybeStartWake()
        }
      }

      applyVoiceControlState(enabled) {
        const next = enabled === true
        if (this.state.voiceControl === next) return
        this.setState({ voiceControl: next, notice: null })
        if (!next) {
          this.stopAwakeTimer()
          this.stopAck()
          if (this.enrollment !== null) {
            if (this.enrollment.timer) clearTimeout(this.enrollment.timer)
            this.enrollment = null
          }
          if (this.state.phase !== 'idle') this.cancelActive(null)
          this.stopWake()
          this.notificationQueue.length = 0
          this.setState({ followUp: false })
        } else {
          this.maybeStartWake()
        }
      }

      toggle() {
        if (this.state.voiceControl === false) {
          this.notice('voiceControlOff')
          return
        }
        if (this.state.phase === 'idle') {
          void this.startRecording()
          return
        }
        if (this.state.phase === 'recording') {
          void this.stopAndSend()
          return
        }
        if (this.state.phase === 'awake') {
          this.stopAwakeTimer()
          this.stopWake()
          this.setState({ phase: 'idle', notice: null })
          return
        }
        this.cancelActive(null)
      }

      clearRecordingTimer() {
        if (this.recordingTimer !== null) clearTimeout(this.recordingTimer)
        this.recordingTimer = null
      }

      clearWaitTimer() {
        if (this.waitTimer !== null) clearTimeout(this.waitTimer)
        this.waitTimer = null
      }

      async startRecording() {
        if (this.disposed || this.state.voiceControl === false || this.state.phase !== 'idle') return
        this.replyVoice = null
        this.followUpLanguage = ''
        this.chatFollowUp = false
        this.stopAck()
        if (this.state.followUp) this.setState({ followUp: false })
        const attachment = this.attachment
        if (!attachment) { this.notice('noSession'); return }
        let view
        try { view = attachment.read() } catch { view = undefined }
        if (!view) { this.notice('noSession'); return }
        if (view.locked === true) { this.notice('locked'); return }
        if (typeof view.draft === 'string' && view.draft.trim() !== '') {
          this.notice('draftNotEmpty')
          return
        }

        const run = ++this.generation
        this.clearTimers()
        this.setState({ phase: 'starting', notice: null })
        const abort = new AbortController()
        this.flowAbort = abort
        const capture = new VoiceCapture((code) => {
          if (this.attachment?.sessionId !== attachment.sessionId) return
          if (this.state.phase !== 'starting' && this.state.phase !== 'recording') return
          this.cancelActive(null, true)
          this.setState({ phase: 'idle', notice: captureNotice(code) })
        })
        this.capture = capture
        try {
          await capture.start()
          if (run !== this.generation || this.disposed) {
            void capture.dispose()
            return
          }
          if (this.state.phase !== 'starting') return
          this.setState({ phase: 'recording' })
          this.clearRecordingTimer()
          this.recordingTimer = setTimeout(() => {
            this.recordingTimer = null
            if (run === this.generation && this.state.phase === 'recording') void this.stopAndSend()
          }, Math.max(3, this.state.maxSeconds) * 1000)
        } catch (error) {
          if (run !== this.generation) return
          this.capture = null
          const code = error?.voiceLoopCode ?? classifyCaptureError(error)
          if (code === 'cancelled') return
          this.setState({ phase: 'idle', notice: captureNotice(code, error) })
        }
      }

      async stopAndSend() {
        if (this.state.phase !== 'recording') return
        const run = this.generation
        const attachment = this.attachment
        const capture = this.capture
        this.capture = null
        this.clearRecordingTimer()
        this.setState({ phase: 'transcribing' })
        let wav
        try {
          wav = await capture.stop(Math.max(3, this.state.maxSeconds))
        } catch (error) {
          if (run !== this.generation) return
          const code = error?.voiceLoopCode ?? classifyCaptureError(error)
          if (code === 'cancelled') return
          this.setState({ phase: 'idle', notice: captureNotice(code, error) })
          return
        }
        if (run !== this.generation || !attachment) return
        const speech = this.ctx.remote?.speech
        if (!speech || typeof speech.transcribe !== 'function') {
          this.setState({ phase: 'idle', notice: { key: 'notice.sttUnavailable' } })
          return
        }
        try {
          const result = await speech.transcribe(
            { audioBase64: audioBase64(wav) },
            this.flowAbort?.signal,
          )
          if (run !== this.generation) return
          if (!result?.ok) {
            this.setState({ phase: 'idle', notice: { key: 'notice.sttFailed', detail: errorMessage(result?.error) } })
            return
          }
          const text = typeof result.value?.text === 'string' ? result.value.text.trim() : ''
          if (text === '') {
            this.setState({ phase: 'idle', notice: { key: 'notice.emptyTranscript' } })
            return
          }
          await this.submitTranscript(text, attachment, run)
        } catch (error) {
          if (run !== this.generation) return
          this.setState({ phase: 'idle', notice: { key: 'notice.sttFailed', detail: errorMessage(error) } })
        }
      }

      async submitTranscript(text, attachment, run, language = this.followUpLanguage) {
        this.setState({ phase: 'submitting', notice: null })
        const viewBefore = (() => { try { return attachment.read() } catch { return undefined } })()
        if (!viewBefore) { this.setState({ phase: 'idle', notice: { key: 'notice.noSession' } }); return }
        if (viewBefore.locked === true) { this.setState({ phase: 'idle', notice: { key: 'notice.locked' } }); return }
        if (typeof viewBefore.draft === 'string' && viewBefore.draft.trim() !== '') {
          this.setState({ phase: 'idle', notice: { key: 'notice.draftNotEmpty' } })
          return
        }

        let watched = false
        try {
          await this.postAction({ action: 'watch', sessionId: attachment.sessionId, language })
          watched = true
        } catch (error) {
          if (run !== this.generation) return
          try { viewBefore.inputActions.setDraft(text) } catch {}
          this.setState({ phase: 'idle', notice: { key: 'notice.hostUnavailable' } })
          return
        }
        if (run !== this.generation) return
        this.setState({ phase: 'waiting', notice: null })
        this.clearWaitTimer()
        this.waitTimer = setTimeout(() => {
          this.waitTimer = null
          if (run === this.generation && this.state.phase === 'waiting') {
            void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
            this.generation += 1
            this.setState({ phase: 'idle', followUp: false, notice: { key: 'notice.waitTimeout' } })
          }
        }, 30 * 60 * 1000)

        try {
          const current = attachment.read()
          if (!current || current.locked === true || typeof current.draft !== 'string' || current.draft.trim() !== '') {
            // The composer changed while the watch was being installed. Do not overwrite someone's draft.
            this.clearWaitTimer()
            void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
            this.setState({
              phase: 'idle',
              notice: { key: current?.locked === true ? 'notice.locked' : 'notice.draftNotEmpty' },
            })
            return
          }
          current.inputActions.setDraft(text)
          current.inputActions.submit()
        } catch (error) {
          this.clearWaitTimer()
          this.generation += 1
          if (watched) void this.postAction({ action: 'cancelWatch', sessionId: attachment.sessionId }).catch(() => {})
          try { attachment.read()?.inputActions.setDraft(text) } catch {}
          this.setState({ phase: 'idle', notice: { key: 'notice.hostUnavailable' } })
        }
      }

      onReply(message) {
        this.clearWaitTimer()
        const attachment = this.attachment
        if (!attachment) return
        if (!message.messageId) {
          this.setState({
            phase: 'idle',
            notice: { key: 'notice.replyFailed', detail: message.reason ?? 'unknown' },
          })
          return
        }
        if (this.state.autoRead === false) {
          this.setState({ phase: 'idle', notice: null })
          return
        }
        void this.readReply(attachment.sessionId, message.messageId)
      }

      queueCompletionNotice(message) {
        if (this.state.voiceControl === false) return
        const sampleRate = Number(message.sampleRate)
        if (typeof message.pcmBase64 !== 'string' || !(sampleRate > 0)) return
        this.notificationQueue.push({ pcmBase64: message.pcmBase64, sampleRate })
        this.playNextNotification()
      }

      async playNextNotification() {
        if (this.state.voiceControl === false) return
        if (this.notificationPlaying || this.notificationQueue.length === 0) return
        if (this.notificationTimer !== null) return
        if (this.state.phase !== 'idle' || this.player !== null || this.ackPlayer !== null) {
          this.notificationTimer = setTimeout(() => {
            this.notificationTimer = null
            void this.playNextNotification()
          }, 350)
          return
        }
        const item = this.notificationQueue.shift()
        this.notificationPlaying = true
        let player = null
        try {
          player = createPcmPlayer()
          await player.resume()
          player.enqueue(bytesFromBase64(item.pcmBase64), item.sampleRate)
          await waitPlaybackDrained(player, new AbortController().signal)
        } catch (error) {
          // A notification is best-effort; never disturb the voice loop itself.
        } finally {
          try { player?.close() } catch {}
          this.notificationPlaying = false
          if (this.notificationQueue.length > 0) void this.playNextNotification()
        }
      }

      async readReply(sessionId, messageId) {
        const run = this.generation
        const readAloud = this.ctx.remote?.readAloud
        if (!readAloud || typeof readAloud.plan !== 'function' || typeof readAloud.synthesize !== 'function') {
          this.setState({ phase: 'idle', notice: { key: 'notice.ttsUnavailable' } })
          return
        }
        this.setState({ phase: 'reading', notice: null })
        const abort = new AbortController()
        this.readAbort = abort
        let player = null
        try {
          const pendingAck = this.ackPlayback
          if (pendingAck) {
            try { await pendingAck } catch {}
            if (run !== this.generation || abort.signal.aborted) return
          }
          const target = { sessionId, messageId }
          const planned = await readAloud.plan(target, abort.signal)
          if (run !== this.generation || abort.signal.aborted) return
          if (!planned?.ok) {
            this.setState({ phase: 'idle', notice: { key: 'notice.ttsFailed', detail: errorMessage(planned?.error) } })
            return
          }
          const plan = planned.value
          if (!plan || !Array.isArray(plan.segments) || plan.segments.length === 0) {
            this.setState({ phase: 'idle', notice: { key: 'notice.noReadableText' } })
            return
          }
          const replyVoice = this.replyVoice || plan.voice
          player = createPcmPlayer()
          this.player = player
          await player.resume()
          for (const segment of plan.segments) {
            await waitBufferedBelow(player, plan.dispatchBelowMs, abort.signal)
            if (run !== this.generation || abort.signal.aborted) return
            const frames = readAloud.synthesize({
              ...target,
              seq: plan.seq,
              voice: replyVoice,
              start: segment.start,
              end: segment.end,
            }, abort.signal)
            for await (const frame of frames) {
              if (run !== this.generation || abort.signal.aborted) return
              if (frame && typeof frame.pcm === 'string') player.enqueue(bytesFromBase64(frame.pcm), plan.sampleRate)
            }
          }
          await waitPlaybackDrained(player, abort.signal)
          if (run !== this.generation || abort.signal.aborted) return
          this.setState({ phase: 'idle' })
        } catch (error) {
          if (run !== this.generation || abort.signal.aborted) return
          this.setState({ phase: 'idle', notice: { key: 'notice.ttsFailed', detail: errorMessage(error) } })
        } finally {
          try { player?.close() } catch {}
          if (this.player === player) this.player = null
          if (this.readAbort === abort) this.readAbort = null
        }
      }

      cancelActive(notice, fromDetach, watchSessionId = this.attachment?.sessionId) {
        this.generation += 1
        this.chatFollowUp = false
        this.chatSpokenText = ''
        this.clearFiller()
        this.clearPendingVoiceReply(null)
        this.bargeDucked = false
        this.bargeConfirmed = false
        this.bargeKeepListening = false
        setPlaybackDuck(1, 60)
        const cancelledStreamId = this.chatStreamId
        this.chatStreamId = null
        this.chatStreamPlayer = null
        this.chatStreamPending = null
        this.chatStreamReady = false
        this.chatStreamEnded = false
        this.chatStreamFailed = null
        this.clearTimers()
        this.flowAbort?.abort()
        this.flowAbort = null
        this.readAbort?.abort()
        this.readAbort = null
        if (this.capture) { void this.capture.dispose(); this.capture = null }
        try { this.player?.close() } catch {}
        this.player = null
        this.stopAck()
        if (cancelledStreamId !== null) void this.postAction({ action: 'cancelSpeech', streamId: cancelledStreamId }).catch(() => {})
        if (watchSessionId) void this.postAction({ action: 'cancelWatch', sessionId: watchSessionId }).catch(() => {})
        if (fromDetach) this.setState({ phase: 'idle', followUp: false, chatPending: false, notice: null })
        else this.setState({ phase: 'idle', followUp: false, chatPending: false, notice: notice ?? null })
      }
    }

    function captureNotice(code, error) {
      if (code === 'permission') return { key: 'notice.microphonePermission' }
      if (code === 'noDevice') return { key: 'notice.noDevice' }
      if (code === 'tooShort') return { key: 'notice.tooShort' }
      if (code === 'emptyTranscript') return { key: 'notice.emptyTranscript' }
      if (code === 'unavailable') return { key: 'notice.microphoneUnavailable', detail: errorMessage(error) }
      if (code === 'interrupted') return { key: 'notice.microphoneUnavailable', detail: 'the microphone was disconnected' }
      return { key: 'notice.microphoneUnavailable', detail: errorMessage(error) }
    }

    function MicGlyph() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
        h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3, fill: 'currentColor' }),
        h('path', { d: 'M5.5 11.5v1a6.5 6.5 0 0 0 13 0v-1', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
        h('path', { d: 'M12 19v3M8.5 22h7', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
      )
    }

    function StopGlyph() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
        h('rect', { x: 7, y: 7, width: 10, height: 10, rx: 2, fill: 'currentColor' }),
      )
    }

    function BusyGlyph() {
      return h('span', { className: 'dsh-vl-spinner', 'aria-hidden': 'true' })
    }

    function iconFor(phase) {
      if (phase === 'recording' || phase === 'reading') return h(StopGlyph)
      if (phase === 'idle' || phase === 'awake') return h(MicGlyph)
      return h(BusyGlyph)
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.speech', 'remote.readAloud', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }))
        const controller = new VoiceLoopController(ctx)
        ctx.effect(() => {
          controller.start()
          return () => controller.dispose()
        })

        function VoiceLoopButton(props) {
          const { sessionId, inputActions, locked, useInput, t } = props
          const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
          const draft = useInput ? useInput((input) => input.draft) : ''
          const live = React.useRef(null)
          live.current = { inputActions, locked, draft }

          React.useEffect(() => {
            const detach = controller.attach(sessionId, () => live.current)
            return detach
          }, [sessionId])

          const isBusy = state.phase !== 'idle'
          const label = t(`label.${state.phase}`)
          const title = t('title', { hotkey: state.hotkey })
          return h(React.Fragment, null,
            h('style', { key: 'style' }, CSS),
            h('button', {
              key: 'button',
              type: 'button',
              className: 'dsh-vl-trigger',
              'data-phase': state.phase,
              disabled: !state.connected,
              'aria-label': `${t('label')} — ${label}`,
              title,
              onClick: () => controller.toggle(),
            }, iconFor(state.phase), h('span', { className: 'dsh-vl-label' }, label)),
          )
        }

        function noticeText(state, t) {
          const notice = state.notice
          if (!notice) return ''
          if (typeof notice.key !== 'string') return ''
          const values = { message: notice.detail ?? '', detail: notice.detail ?? '', reason: notice.detail ?? '', hotkey: state.hotkey }
          return t(notice.key, values)
        }

        function VoiceLoopStatusIcon() {
          return h('span', { className: 'dsh-vl-dock-icon', 'aria-hidden': 'true' },
            h('svg', { viewBox: '0 0 36 36', fill: 'none' },
              h('defs', null,
                h('linearGradient', {
                  id: 'dsh-vl-dock-icon-gradient', x1: 10.8, y1: 8.5, x2: 27.5, y2: 27.5,
                  gradientUnits: 'userSpaceOnUse',
                },
                  h('stop', { className: 'dsh-vl-dock-icon-stop-a', stopColor: '#67C7FE' }),
                  h('stop', { className: 'dsh-vl-dock-icon-stop-b', offset: '1', stopColor: '#3F77D8' }),
                ),
              ),
              h('rect', { x: 14.2, y: 5.7, width: 7.6, height: 12.2, rx: 3.8, fill: 'url(#dsh-vl-dock-icon-gradient)' }),
              h('path', {
                d: 'M10.4 15.7v1.2a7.6 7.6 0 0 0 15.2 0v-1.2', stroke: 'url(#dsh-vl-dock-icon-gradient)',
                strokeWidth: 2.4, strokeLinecap: 'round',
              }),
              h('path', {
                d: 'M18 24.5v4.1M13.9 28.6h8.2', stroke: 'url(#dsh-vl-dock-icon-gradient)',
                strokeWidth: 2.4, strokeLinecap: 'round',
              }),
              h('path', {
                className: 'dsh-vl-dock-icon-wave', d: 'M27.1 9.5a6.7 6.7 0 0 1 0 9.5',
                stroke: '#67C7FE', strokeWidth: 2, strokeLinecap: 'round',
              }),
            ),
          )
        }

    const NATIVE_SESSION_IDLE = {
      status: 'idle', sessionId: null, error: '', session: null, stats: null, trajectory: null,
      available: { stats: false, trajectory: false }, partialError: '',
    }
    const nativeIsNumber = (value) => typeof value === 'number' && Number.isFinite(value)
    const nativeDASH = '—'
    const formatNativeMs = (value) => {
      if (!nativeIsNumber(value)) return nativeDASH
      if (value >= 60000) return `${(value / 60000).toFixed(1)} min`
      return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`
    }
    const formatNativeTokens = (value) => {
      if (!nativeIsNumber(value)) return nativeDASH
      return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }
    const formatNativeTokensShort = (value) => {
      if (!nativeIsNumber(value)) return nativeDASH
      if (value >= 10000000) return `${(value / 1000000).toFixed(1)}M`
      return value >= 1000 ? `${(value / 1000).toFixed(1)}K` : `${(value / 1000).toFixed(2)}K`
    }
    const formatNativePercent = (value) => nativeIsNumber(value) ? `${(value * 100).toFixed(2)}%` : nativeDASH
    const formatNativeTps = (value) => nativeIsNumber(value) ? `${value.toFixed(1)} tok/s` : nativeDASH
    const nativePad = (value) => String(value).padStart(2, '0')
    const formatNativeStepClock = (value) => {
      if (!nativeIsNumber(value)) return nativeDASH
      const date = new Date(value)
      return `${nativePad(date.getMonth() + 1)}-${nativePad(date.getDate())} `
        + `${nativePad(date.getHours())}:${nativePad(date.getMinutes())}:${nativePad(date.getSeconds())}`
    }
    const nativeUsageContext = (usage) => {
      if (!usage || typeof usage !== 'object') return null
      const parts = [usage.inputTokens, usage.cacheReadTokens, usage.cacheWriteTokens].filter(nativeIsNumber)
      return parts.length > 0 ? parts.reduce((sum, value) => sum + value, 0) : null
    }
    const nativeBlockText = (blocks) => {
      if (!Array.isArray(blocks)) return ''
      const parts = []
      for (const block of blocks) {
        if (!block || typeof block !== 'object') continue
        if ((block.type === 'text' || block.kind === 'text') && typeof block.text === 'string' && block.text !== '') {
          parts.push(block.text)
        }
      }
      return parts.join('\n')
    }
    const nativeBlocksSummary = (blocks) => {
      if (!Array.isArray(blocks)) return ''
      const text = nativeBlockText(blocks)
      if (text.trim() !== '') return text
      const tools = blocks
        .filter((block) => block && block.kind === 'tool-call' && typeof block.name === 'string' && block.name !== '')
        .map((block) => block.name)
      if (tools.length > 0) return `调用工具：${tools.join('、')}`
      const reasoning = blocks
        .filter((block) => block && block.kind === 'reasoning' && typeof block.text === 'string' && block.text !== '')
        .map((block) => block.text)
        .join('\n')
      return reasoning
    }
    const nativePreview = (text, max = 600) => {
      if (typeof text !== 'string') return ''
      const trimmed = text.trim()
      return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed
    }
    const nativeAggregateTotals = (turns) => {
      let stepCount = 0
      let outputSum = 0
      let outputMeasured = false
      let read = 0
      let write = 0
      let contextSum = 0
      let cacheMeasured = false
      let ttftSum = 0
      let ttftMeasured = false
      let ttftPending = 0
      let modelSum = 0
      let modelMeasured = false
      let modelPending = 0
      let decodeSum = 0
      let toolSum = 0
      let toolMeasured = false
      let toolPending = 0
      let wallSum = 0
      let wallMeasured = false
      let cumulative = 0
      let cumulativeMeasured = false
      for (const turn of turns) {
        const steps = Array.isArray(turn.steps) ? turn.steps : []
        stepCount += steps.length
        if (nativeIsNumber(turn.output)) { outputSum += turn.output; outputMeasured = true }
        if (nativeIsNumber(turn.cacheRead) && nativeIsNumber(turn.cacheContext)) {
          read += turn.cacheRead
          write += turn.cacheWrite ?? 0
          contextSum += turn.cacheContext
          cacheMeasured = true
        }
        if (nativeIsNumber(turn.ttft)) { ttftSum += turn.ttft; ttftMeasured = true }
        ttftPending += turn.ttftPending ?? 0
        if (nativeIsNumber(turn.model)) { modelSum += turn.model; modelMeasured = true }
        modelPending += turn.modelPending ?? 0
        if (nativeIsNumber(turn.decode)) decodeSum += turn.decode
        if (nativeIsNumber(turn.tool)) { toolSum += turn.tool; toolMeasured = true }
        toolPending += turn.toolPending ?? 0
        if (nativeIsNumber(turn.wall)) { wallSum += turn.wall; wallMeasured = true }
        for (const step of steps) {
          if (!nativeIsNumber(step.context)) continue
          cumulative += step.context
          cumulativeMeasured = true
        }
      }
      return {
        turnCount: turns.length,
        stepCount,
        context: cumulativeMeasured ? cumulative : null,
        output: outputMeasured ? outputSum : null,
        cacheHit: cacheMeasured && contextSum > 0 ? Math.min(1, read / contextSum) : null,
        ttft: ttftMeasured ? ttftSum : null,
        ttftPending: ttftMeasured ? ttftPending : 0,
        model: modelMeasured ? modelSum : null,
        modelPending,
        tps: outputMeasured && decodeSum > 0 && outputSum > 0 ? outputSum / (decodeSum / 1000) : null,
        tool: toolMeasured ? toolSum : null,
        toolPending,
        wall: wallMeasured ? wallSum : null,
      }
    }
    const nativeExecutionText = (metrics) => {
      const tools = Array.isArray(metrics?.tools) ? metrics.tools : []
      if (tools.length > 0) return tools.map((tool) => `${tool.name} ×${tool.count}`).join('，')
      const answer = nativePreview(typeof metrics?.answer === 'string' ? metrics.answer : '', 120)
      return answer !== '' ? answer : nativeDASH
    }
    const nativeTrajectoryRows = (trajectory) => {
      if (!trajectory || typeof trajectory !== 'object') return []
      const rows = []
      const pushTool = (call, depth) => {
        if (!call || typeof call !== 'object') return
        const isResult = call.kind === 'tool-result'
        const name = typeof call.name === 'string' && call.name !== ''
          ? call.name
          : (typeof call.call?.name === 'string' && call.call.name !== '' ? call.call.name : '工具')
        let durationMs = null
        if (isResult && nativeIsNumber(call.callTime) && nativeIsNumber(call.time)) {
          durationMs = Math.max(0, call.time - call.callTime)
        }
        const resultText = isResult ? nativeBlockText(call.content) : ''
        const text = isResult
          ? (resultText.trim() !== '' ? resultText : (call.isError === true ? '工具调用失败（没有文本结果）' : '（没有文本结果）'))
          : (typeof call.argsRaw === 'string' && call.argsRaw !== '' ? call.argsRaw : '等待结果…')
        rows.push({
          key: `tool-${depth}-${call.callId ?? name}-${rows.length}`,
          kind: 'tool', depth, label: isResult ? (call.isError === true ? '工具失败' : '工具') : '工具（进行中）',
          title: name, text, time: call.time ?? null, durationMs,
          error: isResult && call.isError === true,
          meta: isResult ? (call.isError === true ? '调用失败' : '调用完成') : '等待结果',
        })
        if (Array.isArray(call.subCalls)) for (const sub of call.subCalls) pushTool(sub, depth + 1)
      }
      const nodes = Array.isArray(trajectory.eventNodes) ? trajectory.eventNodes : []
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue
        if (node.kind === 'user' || node.kind === 'steering' || node.kind === 'context') {
          const label = node.kind === 'user' ? '用户' : node.kind === 'steering' ? '用户补充' : '上下文'
          rows.push({
            key: `node-${node.seq}`, kind: node.kind === 'user' ? 'input' : node.kind, depth: 0, label,
            title: '', text: nativeBlockText(node.content) || '（没有文本内容）', time: node.time ?? null,
            durationMs: null, error: false, meta: '',
          })
          continue
        }
        if (node.kind === 'assistant') {
          const text = nativeBlocksSummary(node.blocks)
          if (text.trim() === '') continue
          let durationMs = null
          const timing = node.timing
          if (timing && nativeIsNumber(timing.stepStartTime) && nativeIsNumber(timing.completedTime)) {
            durationMs = Math.max(0, timing.completedTime - timing.stepStartTime)
          }
          const meta = [`第 ${node.turn} 轮`, `步骤 ${node.step}`]
          if (node.usage && typeof node.usage === 'object') {
            const contextTokens = nativeUsageContext(node.usage)
            if (nativeIsNumber(contextTokens)) meta.push(`上下文 ${formatNativeTokens(contextTokens)}`)
            if (nativeIsNumber(node.usage.outputTokens)) meta.push(`输出 ${formatNativeTokens(node.usage.outputTokens)}`)
          }
          rows.push({
            key: `node-${node.seq}`, kind: 'assistant', depth: 0,
            label: node.interrupted === true ? '助手（已停止）' : '助手', title: '', text, time: node.time ?? null,
            durationMs, error: node.interrupted === true, meta: meta.join(' · '),
          })
          continue
        }
        if (node.kind === 'tool-result') { pushTool(node, 0); continue }
        if (node.kind === 'turn-error') {
          rows.push({
            key: `node-${node.seq}`, kind: 'error', depth: 0, label: '错误', title: node.code ?? '',
            text: node.message || node.code || '这一轮执行失败', time: node.time ?? null, durationMs: null,
            error: true, meta: `第 ${node.turn} 轮`,
          })
          continue
        }
        if (node.kind === 'turn-max-tokens') {
          rows.push({
            key: `node-${node.seq}`, kind: 'notice', depth: 0, label: '达到上限', title: '',
            text: '这一轮达到输出 token 上限。', time: node.time ?? null, durationMs: null, error: false,
            meta: `第 ${node.turn} 轮`,
          })
          continue
        }
        if (node.kind === 'model-retry') {
          rows.push({
            key: `node-${node.seq}`, kind: 'notice', depth: 0, label: '模型重试', title: '',
            text: `重试状态：${node.retryState ?? 'scheduled'}`, time: node.time ?? null, durationMs: null,
            error: false, meta: '',
          })
          continue
        }
        if (node.kind === 'compaction') {
          rows.push({
            key: `node-${node.seq}`, kind: 'notice', depth: 0, label: '上下文压缩', title: '',
            text: '会话历史在这里被压缩，原始记录仍保留在上方。', time: node.time ?? null, durationMs: null,
            error: false, meta: '',
          })
          continue
        }
        if (node.kind === 'command') {
          rows.push({
            key: `node-${node.seq}`, kind: 'notice', depth: 0, label: '命令', title: node.name ?? '',
            text: `${node.name ?? ''}${node.args ?? ''}`.trim() || '（命令）', time: node.time ?? null,
            durationMs: null, error: node.outcome?.kind === 'error',
            meta: node.outcome ? (node.outcome.kind === 'success' ? '执行成功' : '执行失败') : '执行中',
          })
          continue
        }
        if (node.kind === 'unknown') {
          rows.push({
            key: `node-${node.seq}`, kind: 'notice', depth: 0, label: '事件', title: node.type ?? '',
            text: '（未知的会话事件）', time: node.time ?? null, durationMs: null, error: false, meta: '',
          })
        }
      }
      const partial = trajectory.partial
      if (partial && typeof partial === 'object') {
        const text = nativeBlocksSummary(partial.blocks) || '正在生成回复…'
        rows.push({
          key: 'trajectory-partial', kind: 'assistant', depth: 0, label: '助手（正在生成）', title: '',
          text, time: partial.timing?.stepStartTime ?? null, durationMs: null, error: false,
          meta: `第 ${partial.turn} 轮 · 步骤 ${partial.step}`,
        })
      }
      const runningCalls = Array.isArray(trajectory.runningCalls) ? trajectory.runningCalls : []
      for (const call of runningCalls) pushTool(call, 0)
      return rows
    }
    const NATIVE_STAT_COLUMNS = [
      { key: 'context', label: '上下文', title: '该步 usage 的输入词数 + 缓存读 + 缓存写' },
      { key: 'output', label: '输出', title: '该步 usage 的输出词数' },
      { key: 'cache', label: '缓存命中', title: '缓存读 ÷（输入 + 缓存读 + 缓存写）：提示词里命中缓存的比例' },
      { key: 'ttft', label: '首 token', title: '步开始到第一个输出片段（TTFT）' },
      { key: 'model', label: '模型用时', title: '步开始到收到完整回复（含首 token 延迟）' },
      { key: 'tps', label: '输出速度', title: '输出词数 ÷ 生成秒数（TPS，tok/s）' },
      { key: 'tool', label: '工具用时', title: '该步内每次工具调用到拿到结果的耗时之和；还没有结果的调用不计' },
      { key: 'wall', label: '总用时', title: '该步或该轮从开始到结束的总墙钟时间' },
    ]

    function VoiceLoopDock(props) {
          const { t } = props
          const historyMarkdownLabels = React.useMemo(() => ({
            code: {
              copyLabel: t('markdown.copy'),
              copiedLabel: t('markdown.copied'),
              toolbarLabels: {
                codeLabel: t('markdown.codeBlock'),
                wrapLabel: t('markdown.wrap'),
                unwrapLabel: t('markdown.unwrap'),
              },
            },
            footnotes: t('markdown.footnotes'),
          }), [t])
          const DocumentPortal = typeof props.useDocumentPortal === 'function' ? props.useDocumentPortal() : null
          const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
          const [menuOpen, setMenuOpen] = React.useState(false)
          const [menuBusy, setMenuBusy] = React.useState(false)
          const [menuError, setMenuError] = React.useState('')
          const [menuPosition, setMenuPosition] = React.useState(null)
          const [settingsOpen, setSettingsOpen] = React.useState(false)
          const [historyOpen, setHistoryOpen] = React.useState(false)
          const [historyLoading, setHistoryLoading] = React.useState(false)
          const [historyError, setHistoryError] = React.useState('')
          const [historyData, setHistoryData] = React.useState(null)
          const [historyLoadingMore, setHistoryLoadingMore] = React.useState(false)
          const [historyMoreError, setHistoryMoreError] = React.useState('')
          const [historyTab, setHistoryTab] = React.useState('conversation')
          const [historyExpandedTurns, setHistoryExpandedTurns] = React.useState({})
          const [nativeSession, setNativeSession] = React.useState(NATIVE_SESSION_IDLE)
          const [nativeSessionNonce, setNativeSessionNonce] = React.useState(0)
          const nativeNeeded = historyOpen && historyTab !== 'conversation'
          const dockRef = React.useRef(null)
          const menuRef = React.useRef(null)
          const historyListRef = React.useRef(null)
          const nativeStatsScrollRef = React.useRef(null)
          const nativeStatsAutoScrolledRef = React.useRef(false)
          const historyLoadingMoreRef = React.useRef(false)
          const historyKeyOf = (message) => `${message.sessionId ?? ''}:${message.role}:${message.messageId ?? `seq:${message.seq ?? message.time}`}`
          const historyCompareDesc = (left, right) => {
            const time = Number(right.time ?? 0) - Number(left.time ?? 0)
            if (time !== 0) return time
            return Number(right.seq ?? 0) - Number(left.seq ?? 0)
          }
          const formatHistoryTime = (time, withYear = false) => {
            if (!Number.isFinite(time)) return '—'
            return new Date(time).toLocaleString('zh-CN', {
              ...(withYear ? { year: 'numeric' } : {}),
              month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
            })
          }
          const formatHistoryDuration = (ms) => {
            if (!Number.isFinite(ms) || ms < 0) return '—'
            if (ms < 1000) return `${Math.max(0, Math.round(ms))} 毫秒`
            const seconds = Math.round(ms / 1000)
            if (seconds < 60) return `${seconds} 秒`
            const minutes = Math.floor(seconds / 60)
            if (minutes < 60) return `${minutes} 分钟`
            const hours = Math.floor(minutes / 60)
            const rest = minutes % 60
            return rest === 0 ? `${hours} 小时` : `${hours} 小时 ${rest} 分钟`
          }
          const formatHistoryCount = (value) => Number(value ?? 0).toLocaleString('zh-CN')

          React.useEffect(() => {
            if (!menuOpen) return
            const closeOnOutside = (event) => {
              if (dockRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return
              setMenuOpen(false)
            }
            const closeOnEscape = (event) => {
              if (event.key === 'Escape') setMenuOpen(false)
            }
            const closeOnViewportChange = () => setMenuOpen(false)
            document.addEventListener('mousedown', closeOnOutside)
            document.addEventListener('keydown', closeOnEscape)
            window.addEventListener('resize', closeOnViewportChange)
            window.addEventListener('scroll', closeOnViewportChange, true)
            return () => {
              document.removeEventListener('mousedown', closeOnOutside)
              document.removeEventListener('keydown', closeOnEscape)
              window.removeEventListener('resize', closeOnViewportChange)
              window.removeEventListener('scroll', closeOnViewportChange, true)
            }
          }, [menuOpen])

          React.useEffect(() => {
            if (!settingsOpen && !historyOpen) return
            const closeOnEscape = (event) => {
              if (event.key !== 'Escape') return
              setSettingsOpen(false)
              setHistoryOpen(false)
            }
            document.addEventListener('keydown', closeOnEscape)
            return () => document.removeEventListener('keydown', closeOnEscape)
          }, [settingsOpen, historyOpen])

          const historyRefreshStateRef = React.useRef({ open: false, loaded: 0, busy: false })
          historyRefreshStateRef.current = {
            open: historyOpen,
            loaded: historyData?.messages?.length ?? 0,
            busy: historyLoading || historyLoadingMore,
          }
          const historyRefreshSeqRef = React.useRef(0)
          React.useEffect(() => {
            if (!state.historyRevision) return
            const current = historyRefreshStateRef.current
            if (!current.open || current.busy) return
            const run = ++historyRefreshSeqRef.current
            const list = historyListRef.current
            const nearTop = list ? list.scrollTop < 40 : true
            const previousTop = list ? list.scrollTop : 0
            const previousHeight = list ? list.scrollHeight : 0
            void controller.postAction({ action: 'getVoiceHistory', offset: 0, limit: 50 }).then((result) => {
              if (run !== historyRefreshSeqRef.current) return
              if (!historyRefreshStateRef.current.open) return
              if (!result?.ok || !Array.isArray(result.messages)) return
              setHistoryData((prev) => {
                if (!prev) return result
                const known = new Set(prev.messages.map(historyKeyOf))
                const fresh = result.messages.filter((m) => !known.has(historyKeyOf(m)))
                const messages = fresh.length > 0
                  ? [...fresh, ...prev.messages].sort(historyCompareDesc)
                  : prev.messages
                const total = Math.max(Number(result.total ?? 0), messages.length)
                return {
                  ...prev, ...result, messages,
                  total,
                  loaded: messages.length, nextOffset: messages.length,
                  hasMore: messages.length < total,
                }
              })
              window.setTimeout(() => {
                const el = historyListRef.current
                if (!el) return
                if (nearTop) el.scrollTop = 0
                else el.scrollTop = previousTop + (el.scrollHeight - previousHeight)
              }, 60)
            }).catch(() => {})
          }, [state.historyRevision])

          React.useEffect(() => {
            if (!nativeNeeded) return undefined
            let cancelled = false
            let reference = null
            let unsubscribeSession = null
            let unsubscribeStats = null
            let unsubscribeTrajectory = null
            let paging = false
            const releaseAll = () => {
              if (unsubscribeStats) { try { unsubscribeStats() } catch {} unsubscribeStats = null }
              if (unsubscribeTrajectory) { try { unsubscribeTrajectory() } catch {} unsubscribeTrajectory = null }
              if (unsubscribeSession) { try { unsubscribeSession() } catch {} unsubscribeSession = null }
              if (reference) { try { reference.release() } catch {} reference = null }
            }
            const getService = (serviceName) => {
              try {
                const value = typeof ctx.get === 'function' ? ctx.get(serviceName) : ctx[serviceName]
                if (value !== undefined) return value
              } catch {}
              try { return ctx[serviceName] } catch { return undefined }
            }
            const start = async () => {
              setNativeSession({
                ...NATIVE_SESSION_IDLE, available: { ...NATIVE_SESSION_IDLE.available },
              })
              try {
                const result = await controller.postAction({ action: 'getVoiceAgentSession' })
                if (cancelled) return
                if (!result?.ok) throw new Error(result?.error ?? '读取语音助手会话失败')
                if (typeof result.sessionId !== 'string' || result.sessionId === '') {
                  setNativeSession({
                    ...NATIVE_SESSION_IDLE, status: 'empty',
                    available: { ...NATIVE_SESSION_IDLE.available },
                  })
                  return
                }
                const sessions = getService('sessions')
                const uiConversation = getService('uiConversation')
                if (!sessions || typeof sessions.retain !== 'function'
                  || !uiConversation || typeof uiConversation.binding !== 'function') {
                  throw new Error('当前 DSH 版本不支持读取原生会话轨迹与统计')
                }
                const available = { stats: false, trajectory: false }
                try {
                  for (const entry of ctx.slots.entries('conversation.view')) {
                    const entryId = entry?.options?.id ?? entry?.id
                    if (entryId === 'stats') available.stats = true
                    if (entryId === 'trajectory') available.trajectory = true
                  }
                } catch {}
                reference = sessions.retain(result.sessionId, {
                  source: 'controllerOperation', facets: { conversation: true },
                })
                if (cancelled) { releaseAll(); return }
                const binding = await reference.ready
                if (cancelled) { releaseAll(); return }
                const session = binding.session
                const conversation = uiConversation.binding(binding)
                if (available.stats) { try { conversation.activate('stats') } catch {} }
                if (available.trajectory) { try { conversation.activate('trajectory') } catch {} }
                const statsSource = available.stats ? conversation.target('stats') : null
                const trajectorySource = available.trajectory ? conversation.target('trajectory') : null
                paging = session.getSnapshot().hasMore === true
                const publish = () => {
                  if (cancelled) return
                  const snap = session.getSnapshot()
                  let stats = null
                  let trajectory = null
                  try { stats = statsSource ? statsSource.getSnapshot() ?? null : null } catch {}
                  try { trajectory = trajectorySource ? trajectorySource.getSnapshot() ?? null : null } catch {}
                  let status = paging ? 'loading' : 'ready'
                  let error = ''
                  if (snap.openState === 'error') {
                    status = 'error'
                    error = errorMessage(snap.openError ?? '读取语音助手会话失败')
                  } else if (snap.openState !== 'open') {
                    status = 'loading'
                  }
                  setNativeSession({
                    status, sessionId: result.sessionId, error, session: snap, stats, trajectory,
                    available: { ...available },
                    partialError: snap.historyLoadStatus === 'error'
                      ? '加载更早的会话记录失败，当前仅显示已读取的部分。'
                      : '',
                  })
                }
                unsubscribeSession = session.subscribe(publish)
                if (statsSource) unsubscribeStats = statsSource.subscribe(publish)
                if (trajectorySource) unsubscribeTrajectory = trajectorySource.subscribe(publish)
                publish()
                if (available.stats || available.trajectory) {
                  for (let page = 0; page < 200 && !cancelled; page++) {
                    const snap = session.getSnapshot()
                    if (!snap.hasMore || snap.historyLoadStatus === 'error') break
                    if (snap.historyLoadStatus === 'pendingConsumption') {
                      try { session.consumeOlder() } catch {}
                      publish()
                      continue
                    }
                    await session.loadOlder()
                  }
                }
                paging = false
                publish()
              } catch (error) {
                if (cancelled) return
                releaseAll()
                setNativeSession({
                  ...NATIVE_SESSION_IDLE, status: 'error', error: errorMessage(error),
                  available: { ...NATIVE_SESSION_IDLE.available },
                })
              }
            }
            void start()
            return () => {
              cancelled = true
              releaseAll()
            }
          }, [nativeNeeded, nativeSessionNonce])

          React.useEffect(() => {
            if (!nativeNeeded) {
              nativeStatsAutoScrolledRef.current = false
              return
            }
            if (historyTab !== 'stats' || nativeSession.status !== 'ready' || !nativeSession.stats) return
            if (nativeStatsAutoScrolledRef.current) return
            nativeStatsAutoScrolledRef.current = true
            window.setTimeout(() => {
              const el = nativeStatsScrollRef.current
              if (el) el.scrollTop = el.scrollHeight
            }, 0)
          }, [nativeNeeded, historyTab, nativeSession.status, nativeSession.stats])

          let text = ''
          let kind = 'working'
          let dismissible = false
          if (state.notice) {
            text = noticeText(state, t)
            kind = 'error'
            dismissible = true
          } else if (state.phase === 'awake') {
            text = t('dock.awake', { hotkey: state.hotkey })
          } else if (state.phase !== 'idle') {
            text = t(`dock.${state.phase}`, { hotkey: state.hotkey })
          } else if (state.followUp && (state.wakeState === 'watching' || state.wakeState === 'starting')) {
            text = t('dock.followUp')
            kind = 'wake'
          } else if (state.wakeState === 'watching' && state.wakeWord) {
            text = t('dock.wakeWatching', { word: state.wakeWord, hotkey: state.hotkey })
            kind = 'wake'
          } else if (state.wakeState === 'starting') {
            text = t('dock.wakeStarting')
            kind = 'wake'
          } else if (state.voiceControl === false) {
            text = '语音控制已关闭'
          }
          if (!text) return null

          const toggleSetting = async (key) => {
            const next = !(state[key] === true)
            setMenuBusy(true)
            setMenuError('')
            try {
              const result = await controller.postAction({ action: 'updatePluginConfig', config: { [key]: next } })
              if (!result?.ok) throw new Error(result?.error ?? '保存失败')
              if (key === 'voiceControl') controller.applyVoiceControlState(next)
              else controller.setState({ [key]: next })
              setMenuOpen(false)
            } catch (error) {
              setMenuError(errorMessage(error))
            } finally {
              setMenuBusy(false)
            }
          }

          const openAssistantSettings = () => {
            setMenuOpen(false)
            setSettingsOpen(true)
          }

          const loadSessionHistory = async () => {
            setHistoryLoading(true)
            setHistoryError('')
            setHistoryMoreError('')
            try {
              const result = await controller.postAction({ action: 'getVoiceHistory', offset: 0, limit: 50 })
              if (!result?.ok) throw new Error(result?.error ?? '读取对话记录失败')
              historyLoadingMoreRef.current = false
              setHistoryLoadingMore(false)
              setHistoryData(result)
            } catch (error) {
              setHistoryData(null)
              setHistoryError(errorMessage(error))
            } finally {
              setHistoryLoading(false)
            }
          }

          const loadMoreHistory = async () => {
            const current = historyData
            if (!current || historyLoadingMoreRef.current || current.hasMore !== true) return
            historyLoadingMoreRef.current = true
            setHistoryLoadingMore(true)
            setHistoryMoreError('')
            try {
              const result = await controller.postAction({
                action: 'getVoiceHistory', offset: current.messages.length, limit: 10,
              })
              if (!result?.ok) throw new Error(result?.error ?? '读取更早的对话失败')
              if (!Array.isArray(result.messages)) throw new Error('读取更早的对话失败')
              setHistoryData((prev) => {
                if (!prev) return result
                const known = new Set(prev.messages.map(historyKeyOf))
                const older = result.messages.filter((message) => !known.has(historyKeyOf(message)))
                const messages = [...prev.messages, ...older]
                const total = Math.max(Number(result.total ?? 0), messages.length)
                return {
                  ...prev, ...result, messages, total,
                  loaded: messages.length, nextOffset: messages.length,
                  hasMore: messages.length < total,
                }
              })
            } catch (error) {
              setHistoryMoreError(errorMessage(error))
            } finally {
              historyLoadingMoreRef.current = false
              setHistoryLoadingMore(false)
            }
          }

          const onHistoryScroll = (event) => {
            const el = event.currentTarget
            if (!historyData || historyData.hasMore !== true || historyLoadingMoreRef.current) return
            if (el.scrollHeight - el.scrollTop - el.clientHeight <= 100) void loadMoreHistory()
          }

          const selectHistoryTab = (tab) => {
            setHistoryTab(tab)
            if (tab !== 'conversation' && nativeSession.status === 'empty') {
              setNativeSessionNonce((value) => value + 1)
            }
          }

          const onHistoryTabKeyDown = (event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const tabs = ['conversation', 'trace', 'stats']
            let index = tabs.indexOf(historyTab)
            if (event.key === 'ArrowLeft') index = (index + tabs.length - 1) % tabs.length
            else if (event.key === 'ArrowRight') index = (index + 1) % tabs.length
            else if (event.key === 'Home') index = 0
            else index = tabs.length - 1
            const next = tabs[index]
            selectHistoryTab(next)
            window.setTimeout(() => {
              document.getElementById(`dsh-vl-history-tab-${next}`)?.focus()
            }, 0)
          }

          const openHistory = () => {
            setMenuOpen(false)
            setHistoryTab('conversation')
            setHistoryData(null)
            setHistoryExpandedTurns({})
            setNativeSession({
              ...NATIVE_SESSION_IDLE, available: { ...NATIVE_SESSION_IDLE.available },
            })
            setHistoryError('')
            setHistoryMoreError('')
            historyLoadingMoreRef.current = false
            setHistoryLoadingMore(false)
            setHistoryLoading(true)
            setHistoryOpen(true)
            void loadSessionHistory()
          }

          const jumpToHistoryMessage = (message) => {
            const targetSessionId = typeof message.sessionId === 'string' && message.sessionId !== ''
              ? message.sessionId
              : controller.attachment?.sessionId
            const currentSessionId = controller.attachment?.sessionId
            setHistoryOpen(false)
            if (!targetSessionId) return
            const sameSession = targetSessionId === currentSessionId
            if (!sameSession) {
              try { ctx.uiWorkspace.openSession(targetSessionId) } catch { return }
            }
            const turn = Number(message.turn)
            const maxTurn = Number(message.sessionMaxTurn ?? historyData?.maxTurn)
            let remaining = sameSession ? 16 : 50
            let nudges = 0
            const locate = () => {
              let row = null
              if (Number.isFinite(turn)) {
                row = document.querySelector(`[data-chat-turn="${turn}"]`)
              }
              if (row === null && typeof message.messageId === 'string' && message.messageId !== '') {
                for (const element of document.querySelectorAll('[data-chat-anchor-key],[data-chat-flow-key]')) {
                  const keys = `${element.getAttribute('data-chat-anchor-key') ?? ''} ${element.getAttribute('data-chat-flow-key') ?? ''}`
                  if (keys.includes(message.messageId)) { row = element; break }
                }
              }
              if (row instanceof HTMLElement) {
                let focus = row
                try {
                  const normalize = (value) => value.replace(/\*\*|__|~~|`/g, '').replace(/\s+/g, '')
                  const needles = [...new Set(String(message.text).split(/\n+/).map(normalize)
                    .filter((line) => line.length >= 3).map((line) => line.slice(0, 24)))]
                  if (needles.length > 0) {
                    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
                    let node
                    while ((node = walker.nextNode())) {
                      const value = normalize(node.nodeValue ?? '')
                      if (needles.some((needle) => value.includes(needle)) && node.parentElement) {
                        focus = node.parentElement
                        break
                      }
                    }
                  }
                } catch {}
                const scrollEl = row.ownerDocument.querySelector('[data-conversation-scroll]')
                try {
                  scrollEl?.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
                } catch {}
                focus.scrollIntoView({ block: 'center' })
                focus.classList.add('dsh-vl-jump-highlight')
                window.setTimeout(() => focus.classList.remove('dsh-vl-jump-highlight'), 2200)
                return
              }
              if (Number.isFinite(turn) && nudges < 60) {
                const scrollEl = [...document.querySelectorAll('[data-conversation-scroll]')]
                  .find((element) => element.scrollHeight > element.clientHeight + 20)
                if (scrollEl) {
                  if (nudges === 0 && Number.isFinite(maxTurn) && maxTurn > 1) {
                    try {
                      scrollEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
                    } catch {}
                    const ratio = Math.max(0, Math.min(1, (turn - 1) / (maxTurn - 1)))
                    scrollEl.scrollTop = Math.max(0, (scrollEl.scrollHeight - scrollEl.clientHeight) * ratio)
                  } else {
                    if (nudges === 1) {
                      try {
                        scrollEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
                      } catch {}
                    }
                    const visible = [...document.querySelectorAll('[data-chat-turn]')]
                      .map((element) => Number(element.dataset.chatTurn))
                      .filter(Number.isFinite)
                    if (visible.length > 0) {
                      const low = Math.min(...visible)
                      const high = Math.max(...visible)
                      if (turn < low) scrollEl.scrollTop -= Math.max(480, scrollEl.clientHeight * 2)
                      else if (turn > high) scrollEl.scrollTop += Math.max(480, scrollEl.clientHeight * 2)
                      else scrollEl.scrollTop += (turn - low + 0.5) * scrollEl.clientHeight * 0.6
                    } else {
                      scrollEl.scrollTop -= Math.max(480, scrollEl.clientHeight * 2)
                    }
                  }
                  nudges += 1
                  window.setTimeout(locate, 220)
                  return
                }
              }
              if (remaining-- > 0) window.setTimeout(locate, 160)
            }
            const waitForSession = () => {
              if (!sameSession && controller.attachment?.sessionId !== targetSessionId) {
                if (remaining-- > 0) window.setTimeout(waitForSession, 200)
                return
              }
              locate()
            }
            window.setTimeout(waitForSession, sameSession ? 0 : 150)
          }

          const menuItem = (label, meta, onClick, options = {}) => h('button', {
            type: 'button', role: 'menuitem', className: 'dsh-vl-dock-menu-btn',
            disabled: menuBusy || options.disabled === true, onClick,
          },
            h('span', null, label),
            meta ? h('span', { className: 'dsh-vl-dock-menu-state' }, meta) : null,
          )

          const busyVoice = state.phase !== 'idle'
          const menu = menuOpen ? h('div', {
            key: 'menu', ref: menuRef, className: 'dsh-vl-dock-menu', role: 'menu', 'aria-label': '语音助手快捷操作',
            style: menuPosition ? { left: menuPosition.left, bottom: menuPosition.bottom } : undefined,
          },
            h('div', { className: 'dsh-vl-dock-menu-title' }, '语音助手'),
            menuItem(busyVoice ? '停止当前语音' : '开始语音对话', null, () => {
              setMenuOpen(false)
              controller.toggle()
            }, { disabled: state.voiceControl === false }),
            h('div', { className: 'dsh-vl-dock-menu-sep', role: 'separator' }),
            menuItem('回复后自动朗读', state.autoRead ? '已开启' : '已关闭', () => void toggleSetting('autoRead')),
            menuItem('显示状态文字', state.showStatusText ? '已开启' : '已关闭', () => void toggleSetting('showStatusText')),
            menuItem('任务完成语音提醒', state.completeNotifications ? '已开启' : '已关闭', () => void toggleSetting('completeNotifications')),
            menuItem('语音控制', state.voiceControl ? '已开启' : '已关闭', () => void toggleSetting('voiceControl')),
            h('div', { className: 'dsh-vl-dock-menu-sep', role: 'separator' }),
            menuItem('重新录入声纹…', null, () => {
              setMenuOpen(false)
              void controller.beginVoiceprintEnrollment()
            }, { disabled: state.voiceControl === false }),
            menuItem('对话记录', null, openHistory),
            menuItem('打开语音助手设置', null, openAssistantSettings),
            menuError ? h('div', { className: 'dsh-vl-dock-menu-error', role: 'alert' }, menuError) : null,
          ) : null

          const settingsDialog = settingsOpen ? h('div', {
            key: 'settings-backdrop', className: 'dsh-vl-settings-backdrop',
            onMouseDown: (event) => { if (event.target === event.currentTarget) setSettingsOpen(false) },
          }, h('div', {
            className: 'dsh-vl-settings-panel', role: 'dialog', 'aria-modal': true,
            'aria-label': '语音助手设置',
          },
            h('div', { className: 'dsh-vl-settings-head' },
              h('span', null, '语音助手设置'),
              h('button', {
                type: 'button', className: 'dsh-vl-dock-close', 'aria-label': '关闭语音助手设置',
                onClick: () => setSettingsOpen(false),
              }, '×'),
            ),
            h('div', { className: 'dsh-vl-history-meta', style: { margin: '2px 0 6px' } },
              `音频处理：${state.aecMode === 'aec3'
                ? '实时回声消除'
                : state.aecMode === 'browser'
                  ? '浏览器回声消除（回退）'
                  : '正在初始化…'}`
              + (state.aecMode === 'aec3' && state.aecErleDb !== null ? ` · ERLE ${state.aecErleDb} dB` : '')
              + (state.aecMode === 'aec3' && state.aecDelayMs !== null ? ` · 回声延迟估计 ${state.aecDelayMs} ms` : ''),
            ),
            h(VoiceLoopSettings, { view: 'page' }),
          )) : null

          const historyMessages = historyData?.messages ?? []
          const historyHasJumpable = historyMessages.some((message) => message.sessionId !== VOICE_CHAT_SESSION_ID)
          const historyMeta = (historyData
            ? [
                `与语音助手的对话${historyData.sessionCount ? `（${historyData.sessionCount} 个会话）` : ''}`,
                `已加载 ${historyMessages.length}／共 ${historyData.total} 条`,
              ].join(' · ')
            : '与语音助手的对话') + (historyHasJumpable ? ' · 点击会话消息可跳转' : '')
          const renderHistoryItem = (message, index) => {
            const localChat = message.sessionId === VOICE_CHAT_SESSION_ID
            const isUser = message.role === 'user'
            const text = typeof message.text === 'string' ? message.text : String(message.text ?? '')
            const content = isUser
              ? (UserMessageBubble !== null
                  ? h(UserMessageBubble, { key: 'text', className: 'dsh-vl-history-bubble-host' }, text)
                  : h('div', { key: 'text', className: 'dsh-vl-history-bubble' }, text))
              : (MarkdownText !== null
                  ? h('div', { key: 'text', className: 'dsh-vl-history-message' },
                      h(MarkdownText, { text, labels: historyMarkdownLabels }))
                  : h('div', { key: 'text', className: 'dsh-vl-history-message dsh-vl-history-plain' }, text))
            const children = [
              content,
              h('div', { key: 'role', className: 'dsh-vl-history-role' },
                h('span', { className: 'dsh-vl-history-role-name' }, isUser ? '你' : '语音助手'),
                localChat
                  ? null
                  : h('span', { className: 'dsh-vl-history-session' },
                      `会话 · ${message.sessionTitle || message.sessionId}`),
                message.time
                  ? h('span', { className: 'dsh-vl-history-time' },
                      new Date(message.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }))
                  : null,
              ),
            ]
            const key = `${message.sessionId ?? ''}:${message.messageId ?? index}`
            if (localChat) {
              return h('div', {
                key, className: 'dsh-vl-history-item dsh-vl-history-local', 'data-role': message.role,
              }, ...children)
            }
            return h('button', {
              key, type: 'button', className: 'dsh-vl-history-item dsh-vl-history-jump', 'data-role': message.role,
              title: message.turn !== null && message.turn !== undefined
                ? `跳到「${message.sessionTitle || message.sessionId || '会话'}」第 ${message.turn} 轮`
                : '跳到这条消息所在会话',
              onClick: () => jumpToHistoryMessage(message),
            }, ...children)
          }
          const historyTabItems = [['conversation', '对话'], ['trace', '轨迹'], ['stats', '统计']]
          const historyTabBar = h('div', {
            className: 'dsh-vl-history-tabs', role: 'tablist', 'aria-label': '对话记录视图',
            onKeyDown: onHistoryTabKeyDown,
          }, ...historyTabItems.map(([id, label]) => h('button', {
            key: id, id: `dsh-vl-history-tab-${id}`, type: 'button', role: 'tab',
            className: 'dsh-vl-history-tab', 'aria-selected': historyTab === id,
            'aria-controls': `dsh-vl-history-panel-${id}`,
            tabIndex: historyTab === id ? 0 : -1,
            onClick: () => selectHistoryTab(id),
          }, label)))
          const conversationPanel = h('div', {
            className: 'dsh-vl-history-tab-panel', role: 'tabpanel',
            id: 'dsh-vl-history-panel-conversation', 'aria-labelledby': 'dsh-vl-history-tab-conversation',
          },
            h('div', { className: 'dsh-vl-history-meta' }, historyMeta),
            historyLoading
              ? h('div', { className: 'dsh-vl-history-status' }, '正在读取对话记录…')
              : historyError
                ? h('div', { className: 'dsh-vl-history-status', 'data-kind': 'error', role: 'alert' }, historyError)
                : historyMessages.length === 0 && !state.chatPending
                  ? h('div', { className: 'dsh-vl-history-status' }, '还没有语音对话记录。通过语音助手说出你的请求后，你的语音输入和助手回复会记录在这里。')
                  : h('div', { className: 'dsh-vl-history-list', ref: historyListRef, onScroll: onHistoryScroll },
                      state.chatPending
                        ? h('div', { className: 'dsh-vl-history-item dsh-vl-history-pending', role: 'status' }, '语音助手正在思考并回答…')
                        : null,
                      ...historyMessages.map(renderHistoryItem),
                      historyData?.hasMore
                        ? h('div', { className: 'dsh-vl-history-more' },
                            h('button', {
                              type: 'button', className: 'dsh-vl-history-more-btn',
                              disabled: historyLoadingMore,
                              title: '向下滚动会自动加载，每次 10 条',
                              onClick: () => { void loadMoreHistory() },
                            }, historyLoadingMore
                              ? '正在加载更早的记录…'
                              : `加载更早的记录（还有 ${Math.max(0, historyData.total - historyMessages.length)} 条）`),
                            historyMoreError
                              ? h('div', { className: 'dsh-vl-history-more-error', role: 'alert' }, historyMoreError)
                              : null,
                          )
                        : null,
                    ),
          )
          const retryNativeSession = () => setNativeSessionNonce((value) => value + 1)
          const nativePanelStateView = (kind, loadingText, emptyText) => {
            if (nativeSession.status === 'idle' || nativeSession.status === 'loading') {
              return h('div', { className: 'dsh-vl-history-status', role: 'status' }, loadingText)
            }
            if (nativeSession.status === 'empty') {
              return h('div', { className: 'dsh-vl-history-status' }, emptyText)
            }
            if (nativeSession.status === 'error') {
              return h('div', { className: 'dsh-vl-history-status', 'data-kind': 'error', role: 'alert' },
                h('div', null, nativeSession.error || '读取语音助手会话失败'),
                h('button', {
                  type: 'button', className: 'dsh-vl-history-more-btn', style: { marginTop: '10px' },
                  onClick: retryNativeSession,
                }, '重试'),
              )
            }
            if (!nativeSession.available[kind]) {
              return h('div', { className: 'dsh-vl-history-status' }, kind === 'trajectory'
                ? '当前 DSH 未启用原生「轨迹」视图。启用后，这里会显示语音助手隐藏会话的原生轨迹。'
                : '当前 DSH 未启用原生「统计」视图。启用后，这里会显示语音助手隐藏会话的 token、缓存、耗时与工具统计。')
            }
            return null
          }
          const nativeWarning = nativeSession.partialError
            ? h('div', { className: 'dsh-vl-native-warning', role: 'status' }, nativeSession.partialError)
            : null
          const trajectoryRows = nativeTrajectoryRows(nativeSession.trajectory)
          const trajectoryTurnSet = new Set()
          for (const node of (Array.isArray(nativeSession.trajectory?.eventNodes) ? nativeSession.trajectory.eventNodes : [])) {
            if (nativeIsNumber(node?.turn)) trajectoryTurnSet.add(node.turn)
          }
          for (const turn of (Array.isArray(nativeSession.stats?.turns) ? nativeSession.stats.turns : [])) {
            if (nativeIsNumber(turn?.turn)) trajectoryTurnSet.add(turn.turn)
          }
          const trajectoryMeta = `语音助手会话轨迹 · ${trajectoryTurnSet.size} 轮 · ${trajectoryRows.length} 条事件`
          const renderNativeTraceRow = (row) => h('div', {
            key: row.key, role: 'listitem', className: 'dsh-vl-native-trace-row',
            'data-kind': row.kind, 'data-depth': row.depth || 0,
            style: row.depth > 0 ? { marginLeft: `${Math.min(row.depth, 6) * 16}px` } : undefined,
          },
            h('div', { className: 'dsh-vl-native-trace-head' },
              h('span', { className: 'dsh-vl-native-trace-label' }, row.label),
              row.title ? h('span', { className: 'dsh-vl-native-trace-title' }, row.title) : null,
              row.error ? h('span', { className: 'dsh-vl-native-trace-error' }, '失败') : null,
              h('span', { className: 'dsh-vl-native-trace-time' }, formatHistoryTime(row.time)),
              row.durationMs !== null && row.durationMs !== undefined
                ? h('span', { className: 'dsh-vl-native-trace-duration' }, `耗时 ${formatNativeMs(row.durationMs)}`)
                : null,
            ),
            row.meta ? h('div', { className: 'dsh-vl-native-trace-meta' }, row.meta) : null,
            h('div', { className: 'dsh-vl-native-trace-text' }, row.text),
          )
          const traceBody = nativePanelStateView('trajectory',
            '正在读取语音助手会话的原生轨迹…',
            '语音助手还没有直接对话的隐藏会话。直接对语音助手提问后，这里会显示它在 DSH 会话里的原始轨迹。')
            ?? (trajectoryRows.length === 0
              ? h('div', { className: 'dsh-vl-history-status' }, '语音助手隐藏会话里还没有可以显示的轨迹事件。')
              : h('div', { className: 'dsh-vl-native-trace-list', role: 'list', 'aria-label': '语音助手会话轨迹' },
                  ...trajectoryRows.map(renderNativeTraceRow)))
          const tracePanel = h('div', {
            className: 'dsh-vl-history-tab-panel', role: 'tabpanel',
            id: 'dsh-vl-history-panel-trace', 'aria-labelledby': 'dsh-vl-history-tab-trace',
          },
            h('div', { className: 'dsh-vl-history-meta' }, trajectoryMeta),
            nativeWarning,
            traceBody,
          )
          const statsTurns = Array.isArray(nativeSession.stats?.turns) ? nativeSession.stats.turns : []
          const statsStepCount = nativeIsNumber(nativeSession.stats?.stepCount)
            ? nativeSession.stats.stepCount
            : statsTurns.reduce((sum, turn) => sum + (Array.isArray(turn.steps) ? turn.steps.length : 0), 0)
          const statsTotals = nativeAggregateTotals(statsTurns)
          const latestStatsTurn = statsTurns.length > 0 ? statsTurns[statsTurns.length - 1].turn : null
          const statsTurnOpen = (turnNumber) => {
            if (Object.prototype.hasOwnProperty.call(historyExpandedTurns, turnNumber)) {
              return historyExpandedTurns[turnNumber] === true
            }
            return turnNumber === latestStatsTurn
          }
          const allStatsTurnsOpen = statsTurns.length > 0 && statsTurns.every((turn) => statsTurnOpen(turn.turn))
          const toggleStatsTurn = (turnNumber) => {
            setHistoryExpandedTurns((previous) => ({
              ...previous,
              [turnNumber]: !(Object.prototype.hasOwnProperty.call(previous, turnNumber)
                ? previous[turnNumber] === true
                : turnNumber === latestStatsTurn),
            }))
          }
          const toggleAllStatsTurns = () => {
            setHistoryExpandedTurns(Object.fromEntries(statsTurns.map((turn) => [turn.turn, !allStatsTurnsOpen])))
          }
          const renderStatCells = (metrics) => [
            h('td', {
              key: 'context', className: 'dsh-vl-native-stat-num',
              title: nativeIsNumber(metrics.context) ? `${formatNativeTokens(metrics.context)} tokens` : undefined,
            }, formatNativeTokensShort(metrics.context)),
            h('td', {
              key: 'output', className: 'dsh-vl-native-stat-num',
              title: nativeIsNumber(metrics.output) ? `${formatNativeTokens(metrics.output)} tokens` : undefined,
            }, formatNativeTokensShort(metrics.output)),
            h('td', { key: 'cache', className: 'dsh-vl-native-stat-num' }, formatNativePercent(metrics.cacheHit)),
            h('td', { key: 'ttft', className: 'dsh-vl-native-stat-num' }, formatNativeMs(metrics.ttft)),
            h('td', { key: 'model', className: 'dsh-vl-native-stat-num' }, formatNativeMs(metrics.model)),
            h('td', { key: 'tps', className: 'dsh-vl-native-stat-num' }, formatNativeTps(metrics.tps)),
            h('td', { key: 'tool', className: 'dsh-vl-native-stat-num' }, formatNativeMs(metrics.tool)),
            h('td', { key: 'wall', className: 'dsh-vl-native-stat-num' }, formatNativeMs(metrics.wall)),
          ]
          const statsRows = []
          for (const turn of statsTurns) {
            const open = statsTurnOpen(turn.turn)
            const execution = nativeExecutionText(turn)
            statsRows.push(h('tr', {
              key: `turn-${turn.turn}`, 'data-turn': turn.turn, className: 'dsh-vl-native-stat-row',
            },
              h('td', { className: 'dsh-vl-native-stat-scope' },
                h('button', {
                  type: 'button', className: 'dsh-vl-native-stat-toggle',
                  'aria-expanded': open,
                  title: open ? '折叠这一轮的步骤' : '展开这一轮的步骤',
                  onClick: () => toggleStatsTurn(turn.turn),
                },
                  h('span', { className: 'dsh-vl-native-stat-caret', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
                  `第 ${turn.turn} 轮`,
                ),
                turn.running === true ? h('span', { className: 'dsh-vl-native-stat-running' }, '运行中') : null,
              ),
              h('td', { className: 'dsh-vl-native-stat-prompt', title: typeof turn.prompt === 'string' ? turn.prompt : '' },
                typeof turn.prompt === 'string' && turn.prompt !== '' ? turn.prompt : nativeDASH),
              h('td', { className: 'dsh-vl-native-stat-did', title: execution }, execution),
              ...renderStatCells(turn),
            ))
            if (!open) continue
            const steps = Array.isArray(turn.steps) ? turn.steps : []
            for (const step of steps) {
              const stepExecution = nativeExecutionText(step)
              statsRows.push(h('tr', {
                key: `step-${turn.turn}-${step.step}`, className: 'dsh-vl-native-stat-step',
              },
                h('td', { className: 'dsh-vl-native-stat-scope' },
                  h('span', { className: 'dsh-vl-native-step-scope' }, `步骤 ${step.step}`),
                ),
                h('td', { className: 'dsh-vl-native-stat-time' }, formatNativeStepClock(step.startTime)),
                h('td', { className: 'dsh-vl-native-stat-did', title: stepExecution }, stepExecution),
                ...renderStatCells(step),
              ))
            }
          }
          const statsMeta = `语音助手会话统计 · ${statsTurns.length} 轮 · ${statsStepCount} 步`
          const statsStateView = nativePanelStateView('stats',
            '正在读取语音助手会话的原生统计…',
            '语音助手还没有直接对话的隐藏会话。直接对语音助手提问后，这里会显示它在 DSH 会话里的 token、缓存、耗时和工具统计。')
          const statsBody = statsStateView
            ?? (statsTurns.length === 0
              ? h('div', { className: 'dsh-vl-history-status' }, '语音助手隐藏会话里还没有可以测量的步骤。')
              : h('div', { className: 'dsh-vl-native-stats-panel' },
                  h('div', { className: 'dsh-vl-native-stats-bar' },
                    h('span', { className: 'dsh-vl-native-stats-note' },
                      `轮次行是该轮的合计，展开可查看每一步。共 ${statsTurns.length} 轮 / ${statsStepCount} 步。`),
                    h('button', {
                      type: 'button', className: 'dsh-vl-history-more-btn',
                      onClick: toggleAllStatsTurns,
                    }, allStatsTurnsOpen ? '折叠全部' : '展开全部'),
                  ),
                  h('div', {
                    className: 'dsh-vl-native-stats-scroll', ref: nativeStatsScrollRef, role: 'region', tabIndex: 0,
                    'aria-label': '语音助手会话统计',
                  },
                    h('table', { className: 'dsh-vl-native-stats-table', 'aria-label': '语音助手会话统计' },
                      h('thead', null, h('tr', null,
                        h('th', { className: 'dsh-vl-native-stat-left' }, '轮次 / 步骤'),
                        h('th', { className: 'dsh-vl-native-stat-left' }, '触发'),
                        h('th', { className: 'dsh-vl-native-stat-left' }, '执行内容'),
                        ...NATIVE_STAT_COLUMNS.map((column) => h('th', {
                          key: column.key, title: column.title,
                        }, column.label)),
                      )),
                      h('tbody', null, ...statsRows),
                      h('tfoot', null, h('tr', { className: 'dsh-vl-native-stat-total' },
                        h('td', { className: 'dsh-vl-native-stat-left', colSpan: 3 },
                          `合计 · ${statsTotals.turnCount} 轮 / ${statsTotals.stepCount} 步`),
                        ...renderStatCells(statsTotals),
                      )),
                    ),
                  ),
                ))
          const statsPanel = h('div', {
            className: 'dsh-vl-history-tab-panel', role: 'tabpanel',
            id: 'dsh-vl-history-panel-stats', 'aria-labelledby': 'dsh-vl-history-tab-stats',
          },
            h('div', { className: 'dsh-vl-history-meta' }, statsMeta),
            nativeWarning,
            statsBody,
          )
          const historyDialog = historyOpen ? h('div', {
            key: 'history-backdrop', className: 'dsh-vl-settings-backdrop',
            onMouseDown: (event) => { if (event.target === event.currentTarget) setHistoryOpen(false) },
          }, h('div', {
            className: 'dsh-vl-settings-panel dsh-vl-history-panel', role: 'dialog', 'aria-modal': true,
            'aria-label': '对话记录',
          },
            h('div', { className: 'dsh-vl-settings-head' },
              h('span', null, '对话记录'),
              h('button', {
                type: 'button', className: 'dsh-vl-dock-close', 'aria-label': '关闭对话记录',
                onClick: () => setHistoryOpen(false),
              }, '×'),
            ),
            historyTabBar,
            historyTab === 'conversation' ? conversationPanel : historyTab === 'trace' ? tracePanel : statsPanel,
          )) : null

          const overlays = [menu, settingsDialog, historyDialog].filter(Boolean)

          return h(React.Fragment, null,
            h('style', { key: 'style' }, CSS),
            h('div', {
              key: 'dock', ref: dockRef, className: 'dsh-vl-dock', 'data-kind': kind,
              role: menuOpen ? 'group' : (dismissible ? 'alert' : 'status'),
            },
              h('button', {
                type: 'button',
                className: state.showStatusText ? 'dsh-vl-dock-main' : 'dsh-vl-dock-main dsh-vl-dock-main-icon-only',
                'aria-haspopup': 'menu',
                'aria-label': state.showStatusText ? undefined : '语音助手快捷操作',
                'aria-expanded': menuOpen, title: '点击打开语音助手快捷操作',
                onClick: (event) => {
                  setMenuError('')
                  if (menuOpen) { setMenuOpen(false); return }
                  const rect = event.currentTarget.getBoundingClientRect()
                  const menuWidth = Math.min(270, Math.max(160, window.innerWidth - 16))
                  setMenuPosition({
                    left: Math.max(8, Math.min(rect.left - 10, window.innerWidth - menuWidth - 8)),
                    bottom: Math.max(8, window.innerHeight - rect.top + 6),
                  })
                  setMenuOpen(true)
                },
              },
                h(VoiceLoopStatusIcon),
                state.showStatusText ? h('span', { className: 'dsh-vl-dock-text' }, text) : null,
                state.showStatusText ? h('span', { className: 'dsh-vl-dock-caret', 'aria-hidden': 'true' }, '▾') : null,
              ),
              dismissible
                ? h('button', {
                    type: 'button', className: 'dsh-vl-dock-close',
                    'aria-label': t('dismiss'), title: t('dismiss'),
                    onClick: () => controller.dismissNotice(),
                  }, '×')
                : null,
            ),
            overlays.length > 0
              ? (DocumentPortal
                  ? h(DocumentPortal, { key: 'document-overlays' }, overlays)
                  : h(React.Fragment, { key: 'document-overlays' }, overlays))
              : null,
          )
        }

        // Native "plugins.row.config" entry. The plugin manager turns the
        // 语音助手 row into a Configure control when this slot is present.
        function VoiceLoopSettings(props) {
          const [draft, setDraft] = React.useState(null)
          const [message, setMessage] = React.useState('')
          const [busy, setBusy] = React.useState(false)
          const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
          const load = React.useCallback(() => {
            controller.postAction({ action: 'getPluginConfig' }).then((result) => {
              if (!result?.ok) {
                setMessage('读取设置失败：' + (result?.error ?? '未知错误'))
                return
              }
              const c = result.config
              setDraft({
                ...c,
                wakeGroups: Array.isArray(c.wakeGroups)
                  ? c.wakeGroups.map((g) => ({ word: g.word ?? '', aliases: Array.isArray(g.aliases) ? [...g.aliases] : [], voice: g.voice ?? '', language: g.language ?? '' }))
                  : [],
              })
            }).catch((error) => {
              setMessage('读取设置失败：' + (error instanceof Error ? error.message : String(error)))
            })
          }, [])
          React.useEffect(() => {
            if (props.view === 'page' && draft === null) load()
          }, [props.view, draft, load])

          if (props.view !== 'page') return null
          if (draft === null) return h('div', { style: { padding: '12px 0' } }, message || '正在读取设置…')

          const inputStyle = {
            display: 'block', marginTop: 4, width: '100%', maxWidth: 520, boxSizing: 'border-box',
            padding: '6px 8px', borderRadius: 6, border: '1px solid rgba(128,128,128,.4)',
            background: 'transparent', color: 'inherit', fontSize: 13,
          }
          const box = (key, label) => h('label', {
            key, style: { display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0', fontSize: 13 },
          }, h('input', {
            type: 'checkbox', checked: draft[key] === true,
            onChange: (event) => setDraft({ ...draft, [key]: event.target.checked }),
          }), label)
          const text = (key, label, hint) => h('label', {
            key, style: { display: 'block', margin: '12px 0', fontSize: 13 },
          }, label, hint ? h('div', { style: { opacity: 0.65, fontSize: 12, marginTop: 2 } }, hint) : null,
          h('input', {
            type: 'text', value: draft[key] ?? '', style: inputStyle,
            onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
          }))
          const number = (key, label, hint) => h('label', {
            key, style: { display: 'block', margin: '12px 0', fontSize: 13 },
          }, label, hint ? h('div', { style: { opacity: 0.65, fontSize: 12, marginTop: 2 } }, hint) : null,
          h('input', {
            type: 'number', value: draft[key] ?? '', step: key === 'voiceThreshold' ? 0.05 : 1,
            min: key === 'voiceThreshold' ? 0.3 : 3, max: key === 'voiceThreshold' ? 0.95 : 120,
            style: inputStyle,
            onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
          }))
          const choose = (value, options, onChange) => h('select', {
            value, style: { ...inputStyle, maxWidth: 260 },
            onChange: (event) => onChange(event.target.value),
          }, options.map(([optionValue, label]) => h('option', { key: optionValue, value: optionValue }, label)))
          const voiceOptions = [['', '跟随朗读设置'], ['stella', '女声'], ['tide', '男声']]
          const languageOptions = [['', '跟随语音输入设置'], ['auto', '自动'], ['zh', '中文'], ['en', '英文'], ['yue', '粤语'], ['ja', '日语'], ['ko', '韩语']]
          const setGroup = (index, patch) => setDraft({
            ...draft,
            wakeGroups: draft.wakeGroups.map((group, i) => i === index ? { ...group, ...patch } : group),
          })
          const setAliases = (index, value) => setGroup(index, {
            aliases: value.split(/[，,、;；\n]+/).map((alias) => alias.trim()).filter(Boolean),
          })

          const save = async () => {
            setBusy(true)
            setMessage('正在保存…')
            try {
              const result = await controller.postAction({
                action: 'updatePluginConfig',
                config: {
                  hotkey: draft.hotkey,
                  voiceprintHotkey: draft.voiceprintHotkey,
                  autoRead: draft.autoRead === true,
                  showStatusText: draft.showStatusText === true,
                  maxSeconds: Number(draft.maxSeconds),
                  ackText: draft.ackText,
                  voiceprint: draft.voiceprint === true,
                  voiceThreshold: Number(draft.voiceThreshold),
                  completeNotifications: draft.completeNotifications === true,
                  voiceControl: draft.voiceControl === true,
                  wakeGroups: draft.wakeGroups,
                },
              })
              if (!result?.ok) {
                setMessage('保存失败：' + (result?.error ?? '未知错误'))
                return
              }
              setMessage('已保存，正在重新加载…')
            } catch (error) {
              setMessage('保存失败：' + (error instanceof Error ? error.message : String(error)))
            } finally {
              setBusy(false)
            }
          }

          const count = state.voiceprint?.count ?? 0
          const group = (g, index) => h('div', {
            key: index,
            style: { border: '1px solid rgba(128,128,128,.3)', borderRadius: 8, padding: 12, margin: '10px 0' },
          },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 } },
              h('strong', null, `第 ${index + 1} 组`),
              h('button', {
                type: 'button', disabled: busy, style: { padding: '2px 10px', borderRadius: 6, cursor: 'pointer' },
                onClick: () => setDraft({ ...draft, wakeGroups: draft.wakeGroups.filter((_, i) => i !== index) }),
              }, '删除')),
            h('label', { style: { display: 'block', margin: '8px 0', fontSize: 13 } }, '唤醒词',
              h('input', { type: 'text', value: g.word, style: inputStyle, onChange: (event) => setGroup(index, { word: event.target.value }) })),
            h('label', { style: { display: 'block', margin: '8px 0', fontSize: 13 } }, '同音别名',
              h('div', { style: { opacity: 0.65, fontSize: 12, marginTop: 2 } }, '多个别名用逗号分隔。'),
              h('input', { type: 'text', value: g.aliases.join('、'), style: inputStyle, onChange: (event) => setAliases(index, event.target.value) })),
            h('div', { style: { display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 } },
              h('label', null, '音色', choose(g.voice, voiceOptions.some(([v]) => v === g.voice) ? voiceOptions : [...voiceOptions, [g.voice, g.voice]], (value) => setGroup(index, { voice: value }))),
              h('label', null, '语言', choose(g.language, languageOptions.some(([v]) => v === g.language) ? languageOptions : [...languageOptions, [g.language, g.language]], (value) => setGroup(index, { language: value }))),
            ),
          )

          return h('div', { style: { padding: '8px 0 16px', maxWidth: 720 } },
            h('div', { style: { fontSize: 13, opacity: 0.7, marginBottom: 10 } },
              count > 0 ? `已登记你的声音 ${count} 段。保存后会自动重新加载。` : '还没有登记声纹，第一次成功唤醒时会自动建立。'),
            box('voiceControl', '语音控制（总开关）'),
            box('autoRead', '回复后自动朗读'),
            box('showStatusText', '显示状态文字'),
            box('voiceprint', '只回应我的声音（声纹验证）'),
            box('completeNotifications', '任务完成语音提醒'),
            number('voiceThreshold', '声纹严格度', '越高越严格。'),
            number('maxSeconds', '最长录音时间（秒）', '到时自动结束并提交。'),
            text('hotkey', '主语音快捷键', '例如 option+space 或 control+option+space。'),
            text('voiceprintHotkey', '重新录入声纹快捷键', '留空可禁用；例如 control+option+v。'),
            text('ackText', '兜底回应文字', '智能回应暂时不可用时使用。'),
            h('div', { style: { margin: '18px 0 8px', fontSize: 13, fontWeight: 600 } }, '唤醒词和别名'),
            draft.wakeGroups.map(group),
            h('button', {
              type: 'button', disabled: busy,
              style: { padding: '4px 12px', borderRadius: 6, cursor: 'pointer', marginBottom: 8 },
              onClick: () => setDraft({ ...draft, wakeGroups: [...draft.wakeGroups, { word: '', aliases: [], voice: '', language: '' }] }),
            }, '＋ 添加一组'),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 } },
              h('button', {
                type: 'button', disabled: busy, onClick: save,
                style: { padding: '6px 16px', borderRadius: 6, cursor: 'pointer' },
              }, busy ? '保存中…' : '保存配置'),
              h('button', {
                type: 'button', disabled: busy, onClick: load,
                style: { padding: '6px 16px', borderRadius: 6, cursor: 'pointer' },
              }, '重新读取'),
            ),
            message ? h('div', { role: 'status', style: { marginTop: 10, fontSize: 13 } }, message) : null,
          )
        }

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'voice-loop', order: 20, locale: NS,
        }, VoiceLoopButton))
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'voice-loop-status', order: 20, locale: NS,
        }, VoiceLoopDock))
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config', key: 'dsh-new-robot#voice-loop', locale: NS,
        }, VoiceLoopSettings))
      },
    }
  },
})
