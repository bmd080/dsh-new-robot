# Voice assistant

Turn DSH into a voice companion that is always ready to talk: say a wake word or press the shortcut to ask questions and give instructions, hear replies stream aloud, and cut in naturally even on speakers. Follow-ups need no second wake word.

## Main features

- **Voice wake**: say “Dafeiyu” for a female voice, “Xiaopangtou” for a male voice, or “deepseek” to switch to English conversation — recognition and replies both use English (using your read-aloud voice). You can also press ⌥Space to start speaking. If headphones or a microphone disconnect, wake-word listening automatically switches to the current system default input and restarts; no page reload is needed.
- **Smart response**: a wake word alone gets a short reply such as “在呢”; when the request needs a real conversation, the target is briefly acknowledged before it is submitted.
- **Direct conversation**: ordinary wake-word requests (chat, quick questions) are answered directly by the voice assistant and shown live in **对话记录**; they never open a workspace conversation. The voice assistant runs in its own **hidden session** (not shown in the DSH workspace) with the full tools of the standard preset — web search, files, commands, and more — and remembers the conversation context. Weather, news, and other up-to-date questions are looked up with tools before answering. Spoken replies are synthesized clause by clause and start playing as soon as the first clause is ready. Only an explicit request such as “新开会话” / “新建一个会话” opens a new conversation; naming a conversation (“在某某会话里处理”) or explicitly saying “就在当前会话里处理” hands the request to that conversation.
- **Read replies aloud**: assistant replies are spoken in the matching voice.
- **Continuous conversation**: keep speaking within 15 seconds after a reply — no wake word needed. Follow-ups in a direct conversation are routed with the same rules.
- **Long tasks**: when the assistant needs a while to think or use tools, it first says a short reassurance such as “好的，我查一下，请稍等。” for lookups or “请等一下哦，可能需要一些时间。” otherwise, repeats a gentle progress prompt while still working, and reads the answer when it is ready.
- **Interrupt any time (smart stop)**: say the wake word while waiting for a reply or while it is being read to interrupt it. While a direct voice-assistant reply is being spoken you can also simply start talking — no wake word needed. The assistant first ducks its volume, then confirms from the echo-cancelled audio and partial transcript whether it is a real request before it stops playback and starts the next turn. Brief acknowledgements such as “嗯”, “好的”, or “对” are treated as backchannels and do not interrupt the assistant; short commands such as “停” / “停止” / “等一下” / “别说了” stop the reading and keep listening. On external speakers, WebRTC AEC3 cancels playback echo using the actual rendered audio as the reference; the settings dialog shows the active audio mode and ERLE, and automatically falls back to browser echo cancellation if AEC3 is unavailable.
- **Owner only**: the assistant only answers your voice. It creates a voiceprint on first use; press ⌃⌥V to record it again.
- **Conversation-specific voice**: the voice button beside the composer and the main shortcut still send your speech to the conversation you are viewing, for handling things in a specific conversation.
- **Hand off and go**: when you tell the assistant to handle something “in <conversation>” or to open a new conversation, the command is submitted to that session and the voice assistant returns to idle immediately instead of waiting or tracking it. When the task finishes in that session, you get a spoken completion notice (if **Completion voice notice** is on) with a short summary; open the conversation to read the full reply.
- **Completion notice**: tasks started by voice, or tasks where you said “做完通知我” (tell me when done), end with a short spoken notice. Ordinary text-only tasks stay quiet.

## Settings

Open **Plugins → 语音助手 → Components → Configure 语音助手**. Change a setting and choose **保存配置** (Save configuration); it takes effect automatically.

- **Voice control**: master switch. Turning it off pauses wake words, shortcuts, and voice conversations.
- **Read replies aloud**
- **Show status text**: on by default, so the status bar shows both the icon and status text. Turn it off to show only the animated icon, still clickable to reopen the menu.
- **Owner voiceprint verification**
- **Voiceprint strictness**: higher is stricter.
- **Maximum recording time**: the limit for shortcut-driven recording; it ends and submits when time is up.
- **Main voice shortcut** and **re-record voiceprint shortcut**: customizable; leave the latter empty to disable it.
- **Fallback reply**: what is said if the smart response is unavailable.
- **Completion voice notice**
- **Wake words and aliases**: set the wake word, similar-sounding aliases, voice, and language; add or remove groups.

Click the voice assistant status at the bottom of the conversation (for example “请先唤醒· 或按 ⌥Space”) to open a quick menu: start or stop a voice conversation, toggle **Read replies aloud**, **Show status text**, **Completion voice notice**, or **Voice control**, re-record the voiceprint, view **对话记录** (only the turns you spoke to the voice assistant and the assistant’s reply to each turn, including routed voice operations executed in other sessions and their results; ordinary typed chats are not included), or open the in-place voice assistant settings dialog. Records are shown newest first. Turns handled in a real conversation are labelled 会话 · title, while direct voice-assistant chat runs in the assistant’s hidden session and has no session label. While the dialog is open, new questions, the thinking state, and replies appear in it live without reopening. It loads the latest 50 messages first, and scrolling to the bottom automatically loads 10 older messages at a time (the bottom button also works). The dialog has three tabs: Conversation, Trajectory, and Statistics. Conversation still shows the voice history described above, newest first. Trajectory and Statistics come from the voice assistant’s own hidden DSH session and directly reuse the native trajectory and statistics view components of an ordinary DSH conversation. The timeline, event list, search, tool-call folding, statistics cards, display options, and styling all match an ordinary DSH conversation; only the data scope is limited to the voice assistant’s own hidden session. These two tabs cover only the hidden session used for direct voice-assistant replies and exclude tasks routed to other conversations. Click a record tagged with a conversation to jump to that message (switching sessions if needed) with a brief highlight; direct voice-assistant records do not jump. The log starts accumulating with this version; older session logs cannot tell voice from typed input, so they are not backfilled. If voice control is turned off, the status reads 语音控制已关闭 and remains clickable so you can turn it back on. Warning states turn the icon and sound wave into a red animation.

Common switches are also in the whale menu in the menu bar.

## Tips

- Enable the Voice input and Read aloud plugins and allow microphone access.
- If there is unsent text in the composer, voice input will not start recording and will not overwrite your draft.
- After you log in to macOS, the voice assistant starts with DSH automatically.
- Voiceprint matching runs locally; speech recognition and playback after waking use the voice services you have enabled.
