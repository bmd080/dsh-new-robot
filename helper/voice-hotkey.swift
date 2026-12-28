// dsh-voice-loop global hotkey helper.
//
// Registers the main Carbon hotkey (and optionally the voiceprint-enrolment
// shortcut), and prints one JSON object per line on stdout. It needs no
// Accessibility permission; the parent Host plugin reads those lines.
//
//   voice-hotkey --keycode 49 --mods 2048
//
// A SIGUSR1 signal emits the same event without going through the keyboard;
// it is used only to exercise the pipe while developing and testing.

import AppKit
import CoreGraphics
import Carbon

let hotKeySignature: OSType = 0x564C4F50 // 'VLOP'
let application = NSApplication.shared
application.setActivationPolicy(.accessory)

func emit(_ object: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: object, options: []),
          let text = String(data: data, encoding: .utf8) else { return }
    FileHandle.standardOutput.write(Data((text + "\n").utf8))
}

func readInteger(_ args: [String], _ flag: String) -> UInt32? {
    guard let index = args.firstIndex(of: flag), index + 1 < args.count else { return nil }
    return UInt32(args[index + 1])
}

let arguments = CommandLine.arguments
guard let keyCode = readInteger(arguments, "--keycode"),
      let modifiers = readInteger(arguments, "--mods") else {
    emit(["type": "error", "message": "usage: voice-hotkey --keycode <code> --mods <carbon-modifier-mask>"])
    exit(2)
}

var iconPath: String?
if let index = arguments.firstIndex(of: "--icon"), index + 1 < arguments.count {
    iconPath = arguments[index + 1]
}

var listeningItem: NSStatusItem?
var listeningIndicatorOn = false

func refreshWhaleAppearance() {
    guard let item = listeningItem, let button = item.button else { return }
    let active = settingVoiceControl && listeningIndicatorOn
    item.isVisible = true
    button.appearsDisabled = !active
    button.alphaValue = active ? 1.0 : 0.42
    if settingVoiceControl {
        button.toolTip = active ? "大肥鱼 · 正在听唤醒词" : "大肥鱼 · 语音控制已开启"
        button.setAccessibilityLabel(active ? "大肥鱼正在听唤醒词" : "大肥鱼语音控制已开启")
    } else {
        button.toolTip = "大肥鱼 · 语音控制已关闭"
        button.setAccessibilityLabel("大肥鱼语音控制已关闭")
    }
}

/// A monochrome DeepSeek whale in the menu bar while the wake-word listener
/// owns the microphone. It is a template image, so the system draws it white
/// in the current dark menu bar and adapts its tint to light menu bars too.
func showListeningItem() {
    if listeningItem == nil {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let button = item.button {
            if let path = iconPath, let image = NSImage(contentsOfFile: path) {
                image.size = NSSize(width: 18, height: 18)
                image.isTemplate = true
                button.image = image
                button.imagePosition = .imageOnly
            } else {
                button.title = "🐳"
            }
            button.toolTip = "大肥鱼 · 正在听唤醒词"
            button.setAccessibilityLabel("大肥鱼正在听唤醒词")
            let controller = StatusMenuController(item: item)
            statusMenuController = controller
            item.menu = controller.buildMenu()
        }
        listeningItem = item
    }
    listeningIndicatorOn = true
    refreshWhaleAppearance()
}

func hideListeningItem() {
    listeningIndicatorOn = false
    refreshWhaleAppearance()
}

// Settings exposed through the menu-bar item. The Host sends updated values
// on stdin ("settings {...}") whenever they change.
var settingVoiceprint = true
var settingVoiceThreshold = 0.6
var settingNotifications = true
var settingVoiceControl = true
var statusMenuController: StatusMenuController?

/// Right-click settings menu for the whale in the menu bar. Checkbox state is
/// sent to the Host; the Host persists it and pushes the new state back.
final class StatusMenuController: NSObject {
    weak var item: NSStatusItem?
    var rightClickMonitor: Any?
    var rightClickGlobalMonitor: Any?

    init(item: NSStatusItem) {
        self.item = item
        super.init()
        self.rightClickMonitor = NSEvent.addLocalMonitorForEvents(matching: [.rightMouseUp]) { [weak self] event in
            guard let self, let item = self.item, let button = item.button, event.window === button.window else { return event }
            let point = button.convert(event.locationInWindow, from: nil)
            if button.bounds.contains(point) {
                DispatchQueue.main.async { self.showMenu(nil) }
                return nil
            }
            return event
        }
        self.rightClickGlobalMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.rightMouseUp]) { [weak self] _ in
            guard let self, let item = self.item, let button = item.button, let window = button.window else { return }
            if window.frame.contains(NSEvent.mouseLocation) {
                self.showMenu(nil)
            }
        }
    }

    @objc func showMenu(_ sender: Any?) {
        guard let button = item?.button else { return }
        let menu = buildMenu()
        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: button.bounds.height + 4), in: button)
    }

    func buildMenu() -> NSMenu {
        let menu = NSMenu()
        let header = NSMenuItem(title: settingVoiceControl ? "大肥鱼 · 正在监听" : "大肥鱼 · 语音控制已关闭", action: nil, keyEquivalent: "")
        header.isEnabled = false
        menu.addItem(header)
        menu.addItem(.separator())

        let voiceControl = NSMenuItem(title: "开启语音控制", action: #selector(toggleVoiceControl), keyEquivalent: "")
        voiceControl.target = self
        voiceControl.state = settingVoiceControl ? .on : .off
        menu.addItem(voiceControl)
        menu.addItem(.separator())

        let enroll = NSMenuItem(title: "重新录入声纹…", action: #selector(enrollVoiceprint), keyEquivalent: "")
        enroll.target = self
        menu.addItem(enroll)

        let protection = NSMenuItem(title: "启用声纹验证", action: #selector(toggleVoiceprint), keyEquivalent: "")
        protection.target = self
        protection.state = settingVoiceprint ? .on : .off
        menu.addItem(protection)

        let sensitivity = NSMenuItem(title: "声纹灵敏度", action: nil, keyEquivalent: "")
        let sensitivityMenu = NSMenu()
        for (label, value) in [("宽松 (0.5)", 0.5), ("标准 (0.6)", 0.6), ("严格 (0.7)", 0.7)] {
            let choice = NSMenuItem(title: label, action: #selector(setThreshold(_:)), keyEquivalent: "")
            choice.target = self
            choice.representedObject = value
            choice.state = abs(settingVoiceThreshold - value) < 0.05 ? .on : .off
            sensitivityMenu.addItem(choice)
        }
        sensitivity.submenu = sensitivityMenu
        menu.addItem(sensitivity)

        let notifications = NSMenuItem(title: "任务完成语音通知", action: #selector(toggleNotifications), keyEquivalent: "")
        notifications.target = self
        notifications.state = settingNotifications ? .on : .off
        menu.addItem(notifications)
        menu.addItem(.separator())

        let open = NSMenuItem(title: "打开 DeepSeek Harness", action: #selector(openDSH), keyEquivalent: "")
        open.target = self
        menu.addItem(open)
        let help = NSMenuItem(title: "打开大肥鱼说明", action: #selector(openHelp), keyEquivalent: "")
        help.target = self
        menu.addItem(help)
        return menu
    }

    @objc func enrollVoiceprint() {
        emit(["type": "statusMenu", "action": "voiceprintEnroll"])
    }

    @objc func toggleVoiceprint() {
        emit(["type": "statusMenu", "action": "toggleVoiceprint"])
    }

    @objc func setThreshold(_ sender: NSMenuItem) {
        guard let value = sender.representedObject as? Double else { return }
        emit(["type": "statusMenu", "action": "setThreshold", "value": value])
    }

    @objc func toggleNotifications() {
        emit(["type": "statusMenu", "action": "toggleNotifications"])
    }

    @objc func toggleVoiceControl() {
        emit(["type": "statusMenu", "action": "toggleVoiceControl"])
    }

    @objc func openDSH() {
        if let app = NSRunningApplication.runningApplications(withBundleIdentifier: "com.deepseek.dsh").first {
            app.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
        }
    }

    @objc func openHelp() {
        let executable = URL(fileURLWithPath: CommandLine.arguments[0])
        let readme = executable.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("README.md")
        NSWorkspace.shared.open(readme)
    }
}

let hotKeyID = EventHotKeyID(signature: hotKeySignature, id: 1)
var hotKeyRef: EventHotKeyRef?
let registration = RegisterEventHotKey(keyCode, modifiers, hotKeyID, GetApplicationEventTarget(), 0, &hotKeyRef)
guard registration == noErr else {
    emit(["type": "error", "message": "RegisterEventHotKey failed (status \(registration))"])
    exit(1)
}

var voiceHotKeyRef: EventHotKeyRef?
if let voiceKeyCode = readInteger(arguments, "--voice-keycode"),
   let voiceModifiers = readInteger(arguments, "--voice-mods") {
    let voiceID = EventHotKeyID(signature: hotKeySignature, id: 2)
    let status = RegisterEventHotKey(voiceKeyCode, voiceModifiers, voiceID, GetApplicationEventTarget(), 0, &voiceHotKeyRef)
    if status != noErr {
        emit(["type": "voiceprint-hotkey-error", "message": "RegisterEventHotKey failed (status \(status))"])
    }
}

let eventType = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))

let hotKeyHandler: EventHandlerUPP = { _, eventRef, _ in
    var received = EventHotKeyID()
    let status = GetEventParameter(
        eventRef,
        EventParamName(kEventParamDirectObject),
        EventParamType(typeEventHotKeyID),
        nil,
        MemoryLayout<EventHotKeyID>.size,
        nil,
        &received
    )
    if status == noErr && received.signature == hotKeySignature {
        if received.id == 1 {
            emit(["type": "hotkey"])
        } else if received.id == 2 {
            emit(["type": "hotkey", "action": "voiceprint"])
        }
    }
    return noErr
}

var handlerRef: EventHandlerRef?
let installed = InstallEventHandler(GetApplicationEventTarget(), hotKeyHandler, 1, [eventType], nil, &handlerRef)
guard installed == noErr else {
    emit(["type": "error", "message": "InstallEventHandler failed (status \(installed))"])
    exit(1)
}

func eventFlags(_ carbonMask: UInt32) -> NSEvent.ModifierFlags {
    var flags: NSEvent.ModifierFlags = []
    if carbonMask & 256 != 0 { flags.insert(.command) }
    if carbonMask & 512 != 0 { flags.insert(.shift) }
    if carbonMask & 2048 != 0 { flags.insert(.option) }
    if carbonMask & 4096 != 0 { flags.insert(.control) }
    return flags
}

// Carbon delivery can be swallowed by other global shortcuts on newer macOS.
// A global key monitor is a fallback; duplicate delivery is debounced by the
// Host (250 ms), so both paths can coexist.
let mainEventFlags = eventFlags(modifiers)
let keyFallbackMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.keyDown]) { event in
    if event.isARepeat { return }
    let flags = event.modifierFlags.intersection([.command, .option, .control, .shift])
    if event.keyCode == UInt16(keyCode) && flags == mainEventFlags {
        emit(["type": "hotkey", "source": "global-monitor"])
        return
    }
    if let voiceKeyCode = readInteger(arguments, "--voice-keycode"),
       let voiceModifiers = readInteger(arguments, "--voice-mods"),
       event.keyCode == UInt16(voiceKeyCode), flags == eventFlags(voiceModifiers) {
        emit(["type": "hotkey", "action": "voiceprint", "source": "global-monitor"])
    }
}
_ = keyFallbackMonitor

func cgEventFlags(_ carbonMask: UInt32) -> CGEventFlags {
    var flags: CGEventFlags = []
    if carbonMask & 256 != 0 { flags.insert(.maskCommand) }
    if carbonMask & 512 != 0 { flags.insert(.maskShift) }
    if carbonMask & 2048 != 0 { flags.insert(.maskAlternate) }
    if carbonMask & 4096 != 0 { flags.insert(.maskControl) }
    return flags
}

let mainCGFlags = cgEventFlags(modifiers)
final class KeyTapInfo {
    let key: UInt32
    let flags: CGEventFlags
    let voiceKey: UInt32?
    let voiceFlags: CGEventFlags
    init(key: UInt32, flags: CGEventFlags, voiceKey: UInt32?, voiceFlags: CGEventFlags) {
        self.key = key; self.flags = flags; self.voiceKey = voiceKey; self.voiceFlags = voiceFlags
    }
}
let keyTapCallback: CGEventTapCallBack = { _, type, event, refcon in
    if type == .keyDown, let refcon = refcon, event.getIntegerValueField(.keyboardEventAutorepeat) == 0 {
        let info = Unmanaged<KeyTapInfo>.fromOpaque(refcon).takeUnretainedValue()
        let flags = event.flags.intersection([.maskCommand, .maskShift, .maskAlternate, .maskControl])
        let key = UInt32(event.getIntegerValueField(.keyboardEventKeycode))
        var message = ""
        if key == info.key && flags == info.flags {
            message = "{\"type\":\"hotkey\",\"source\":\"event-tap\"}\n"
        } else if let voiceKey = info.voiceKey, key == voiceKey, flags == info.voiceFlags {
            message = "{\"type\":\"hotkey\",\"action\":\"voiceprint\",\"source\":\"event-tap\"}\n"
        }
        if !message.isEmpty {
            FileHandle.standardOutput.write(Data(message.utf8))
        }
    }
    return Unmanaged.passUnretained(event)
}

let keyTapInfo = KeyTapInfo(
    key: keyCode,
    flags: mainCGFlags,
    voiceKey: readInteger(arguments, "--voice-keycode"),
    voiceFlags: cgEventFlags(readInteger(arguments, "--voice-mods") ?? 0)
)
let keyTapPointer = Unmanaged.passUnretained(keyTapInfo).toOpaque()
if let keyTap = CGEvent.tapCreate(
    tap: .cgSessionEventTap,
    place: .headInsertEventTap,
    options: .listenOnly,
    eventsOfInterest: (1 << CGEventType.keyDown.rawValue),
    callback: keyTapCallback,
    userInfo: keyTapPointer
) {
    if let keyTapSource = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, keyTap, 0) {
        CFRunLoopAddSource(CFRunLoopGetCurrent(), keyTapSource, .commonModes)
        CGEvent.tapEnable(tap: keyTap, enable: true)
        emit(["type": "hotkeyTap", "active": true])
    }
} else {
    emit(["type": "hotkeyTap", "active": false])
}

signal(SIGUSR1, SIG_IGN)
let signalSource = DispatchSource.makeSignalSource(signal: SIGUSR1, queue: .main)
signalSource.setEventHandler {
    emit(["type": "hotkey", "source": "signal"])
}
signalSource.resume()

signal(SIGUSR2, SIG_IGN)
let voiceSignalSource = DispatchSource.makeSignalSource(signal: SIGUSR2, queue: .main)
voiceSignalSource.setEventHandler {
    emit(["type": "hotkey", "action": "voiceprint", "source": "signal"])
}
voiceSignalSource.resume()

// The Host owns our stdin pipe. EOF means it went away (or reloaded), so exit.
var inputBuffer = Data()
let stdinSource = DispatchSource.makeReadSource(fileDescriptor: FileHandle.standardInput.fileDescriptor, queue: .main)
stdinSource.setEventHandler {
    let data = FileHandle.standardInput.availableData
    if data.isEmpty { exit(0) }
    inputBuffer.append(data)
    while let newline = inputBuffer.firstIndex(of: 10) {
        let lineData = inputBuffer.prefix(upTo: newline)
        inputBuffer.removeSubrange(inputBuffer.startIndex...newline)
        guard let line = String(data: Data(lineData), encoding: .utf8) else { continue }
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.hasPrefix("settings ") {
            let jsonText = String(trimmed.dropFirst("settings ".count))
            if let data = jsonText.data(using: .utf8),
               let settings = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                if let value = settings["voiceprint"] as? Bool { settingVoiceprint = value }
                if let value = settings["voiceThreshold"] as? NSNumber { settingVoiceThreshold = value.doubleValue }
                if let value = settings["completeNotifications"] as? Bool { settingNotifications = value }
                if let value = settings["voiceControl"] as? Bool { settingVoiceControl = value }
                refreshWhaleAppearance()
                if let item = listeningItem, let controller = statusMenuController {
                    item.menu = controller.buildMenu()
                }
            }
            continue
        }
        switch trimmed {
        case "listen 1":
            showListeningItem()
            emit(["type": "listening", "visible": true])
        case "listen 0":
            hideListeningItem()
            emit(["type": "listening", "visible": false])
        default:
            break
        }
    }
}
stdinSource.resume()

emit(["type": "ready", "keyCode": keyCode, "modifiers": modifiers])
RunLoop.main.run()
