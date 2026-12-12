// Ludo.app — fenêtre native (WebKit) + serveur Ludo en arrière-plan + manette (GameController).
import AppKit
import WebKit
import GameController

let PORT = 17990
let URL_APP = URL(string: "http://localhost:\(PORT)/")!

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?
    var log = ""
    var attempts = 0
    var quitting = false
    let pad = PadInput()

    func applicationDidFinishLaunching(_ n: Notification) {
        buildMenu()
        buildWindow()
        startServer()
        waitForServer()
        pad.onButton = { [weak self] name in self?.padPressed(name) }
        pad.onName = { [weak self] name in self?.js("window.ludoPadName && ludoPadName(\(Self.jsString(name)))") }
        pad.start()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ n: Notification) {
        quitting = true
        post("/api/stop") { _ in }
        server?.terminate()
    }

    // MARK: manette

    func padPressed(_ name: String) {
        if name == "home" {
            // bouton PS : quitte le jeu en cours, sinon ramène Ludo devant
            post("/api/stop") { [weak self] stopped in
                DispatchQueue.main.async { if !stopped { self?.bringToFront() } }
            }
            return
        }
        guard NSApp.isActive, window.isKeyWindow else { return } // la manette sert au jeu quand Ludo est derrière
        js("window.ludoPad && ludoPad('\(name)')")
    }

    func bringToFront() {
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    /// Met la fenêtre de l'émulateur au premier plan dès qu'elle apparaît.
    func focus(pid: pid_t, tries: Int = 0) {
        if let app = NSRunningApplication(processIdentifier: pid), app.activationPolicy == .regular {
            app.activate(options: [.activateAllWindows])
            if tries < 6 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in if !app.isActive { self?.focus(pid: pid, tries: tries + 1) } } }
            return
        }
        if tries < 40 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in self?.focus(pid: pid, tries: tries + 1) } }
    }

    func js(_ code: String) { DispatchQueue.main.async { self.web?.evaluateJavaScript(code, completionHandler: nil) } }
    static func jsString(_ s: String) -> String {
        let d = try? JSONSerialization.data(withJSONObject: [s]); let a = String(data: d ?? Data(), encoding: .utf8) ?? "[\"\"]"
        return String(a.dropFirst().dropLast())
    }

    func post(_ path: String, done: @escaping (Bool) -> Void) {
        var req = URLRequest(url: URL(string: "http://127.0.0.1:\(PORT)\(path)")!)
        req.httpMethod = "POST"; req.timeoutInterval = 2
        URLSession.shared.dataTask(with: req) { data, _, _ in
            let obj = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            done((obj?["stopped"] as? Bool) ?? false)
        }.resume()
    }

    // MARK: serveur Node

    func findNode() -> String? {
        let home = FileManager.default.homeDirectoryForCurrentUser.path
        var candidates = ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node", "\(home)/.volta/bin/node"]
        let nvm = "\(home)/.nvm/versions/node"
        if let versions = try? FileManager.default.contentsOfDirectory(atPath: nvm) { candidates += versions.sorted(by: >).map { "\(nvm)/\($0)/bin/node" } }
        return candidates.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    func serverAlreadyRunning() -> Bool {
        var req = URLRequest(url: URL(string: "http://127.0.0.1:\(PORT)/api/state")!)
        req.timeoutInterval = 0.6
        let sem = DispatchSemaphore(value: 0); var ok = false
        URLSession.shared.dataTask(with: req) { _, r, _ in ok = (r as? HTTPURLResponse)?.statusCode == 200; sem.signal() }.resume()
        _ = sem.wait(timeout: .now() + 1)
        return ok
    }

    func startServer() {
        if serverAlreadyRunning() { return }
        guard let node = findNode() else { return showError("Node.js est introuvable sur ce Mac.\n\nInstalle-le avec Homebrew (brew install node), puis relance Ludo.") }
        let res = Bundle.main.resourcePath! + "/ludo"
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Ludo")
        try? FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: node)
        p.arguments = [res + "/server.js"]
        p.currentDirectoryURL = URL(fileURLWithPath: res)
        var env = ProcessInfo.processInfo.environment
        env["PORT"] = String(PORT); env["LUDO_DATA"] = support.path
        p.environment = env
        let pipe = Pipe()
        p.standardOutput = pipe; p.standardError = pipe
        pipe.fileHandleForReading.readabilityHandler = { [weak self] h in
            if let s = String(data: h.availableData, encoding: .utf8) { DispatchQueue.main.async { self?.log = String(((self?.log ?? "") + s).suffix(4000)) } }
        }
        p.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, !self.quitting else { return }
                self.showError("Le serveur Ludo s'est arrêté.\n\n" + String(self.log.suffix(600)))
            }
        }
        do { try p.run(); server = p } catch { showError("Impossible de démarrer Ludo : \(error.localizedDescription)") }
    }

    func waitForServer() {
        attempts += 1
        var req = URLRequest(url: URL(string: "http://127.0.0.1:\(PORT)/api/state")!)
        req.timeoutInterval = 1
        URLSession.shared.dataTask(with: req) { [weak self] _, r, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if (r as? HTTPURLResponse)?.statusCode == 200 { self.web.load(URLRequest(url: URL_APP)) }
                else if self.attempts < 80 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.waitForServer() } }
                else { self.showError("Ludo n'a pas démarré à temps.\n\n" + String(self.log.suffix(600))) }
            }
        }.resume()
    }

    // MARK: fenêtre

    func buildWindow() {
        let cfg = WKWebViewConfiguration()
        cfg.mediaTypesRequiringUserActionForPlayback = [] // musique d'ambiance pilotée à la manette
        cfg.preferences.setValue(true, forKey: "developerExtrasEnabled")
        let js = "document.documentElement.classList.add('native-app');"
        cfg.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(self, name: "ludo")

        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        web.allowsMagnification = false

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1400, height: 880), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = "Ludo"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(red: 13/255, green: 15/255, blue: 31/255, alpha: 1)
        window.minSize = NSSize(width: 960, height: 620)
        window.collectionBehavior = [.fullScreenPrimary]
        window.setFrameAutosaveName("LudoMain")
        if window.frame.origin == .zero { window.center() }

        let container = NSView()
        container.addSubview(web)
        web.translatesAutoresizingMaskIntoConstraints = false
        let drag = DragBar()
        container.addSubview(drag)
        drag.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: container.topAnchor), web.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: container.leadingAnchor), web.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            drag.topAnchor.constraint(equalTo: container.topAnchor), drag.heightAnchor.constraint(equalToConstant: 24),
            drag.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 80), drag.trailingAnchor.constraint(equalTo: container.trailingAnchor),
        ])
        window.contentView = container
        web.loadHTMLString(Self.splash, baseURL: nil)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    static let splash = """
    <html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d0f1f;font:600 14px -apple-system;color:#9aa0c2">
    <div style="text-align:center"><div style="width:54px;height:54px;margin:0 auto 14px;border-radius:16px;background:conic-gradient(from 200deg,#8b7bff,#4fd6ff,#5fe0a6,#ffcf5c,#ff7ac8,#8b7bff)"></div>Ludo démarre…</div></body></html>
    """

    func showError(_ text: String) {
        let esc = text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\n", with: "<br>")
        web?.loadHTMLString("""
        <html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d0f1f;font:14px/1.5 -apple-system;color:#9aa0c2">
        <div style="max-width:520px;padding:30px;border-radius:24px;background:#15172d;text-align:center"><h2 style="color:#f4f5ff;margin:0 0 12px">Ludo ne peut pas démarrer</h2><p>\(esc)</p></div></body></html>
        """, baseURL: nil)
    }

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, a.targetFrame?.isMainFrame == true, let host = u.host, !["localhost", "127.0.0.1"].contains(host), u.scheme?.hasPrefix("http") == true {
            NSWorkspace.shared.open(u); return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { NSWorkspace.shared.open(u) }
        return nil
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = m; a.runModal(); completionHandler()
    }

    func userContentController(_ ucc: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let b = msg.body as? [String: Any], let type = b["type"] as? String else { return }
        if type == "focusPid", let pid = (b["pid"] as? NSNumber)?.int32Value { focus(pid: pid) }
        if type == "focusSelf" { bringToFront() }
        if type == "padName" { pad.announce() }
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { pad.announce() }

    // MARK: menus

    func buildMenu() {
        let main = NSMenu()
        func sub(_ title: String, _ items: [NSMenuItem]) { let m = NSMenu(title: title); items.forEach(m.addItem); let i = NSMenuItem(); i.submenu = m; main.addItem(i) }
        func item(_ t: String, _ s: Selector?, _ k: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = mods; return i }
        sub("Ludo", [item("À propos de Ludo", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), .separator(),
                     item("Masquer Ludo", #selector(NSApplication.hide(_:)), "h"), item("Masquer les autres", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), .separator(),
                     item("Quitter Ludo", #selector(NSApplication.terminate(_:)), "q")])
        sub("Édition", [item("Annuler", Selector(("undo:")), "z"), item("Rétablir", Selector(("redo:")), "Z"), .separator(),
                        item("Couper", #selector(NSText.cut(_:)), "x"), item("Copier", #selector(NSText.copy(_:)), "c"),
                        item("Coller", #selector(NSText.paste(_:)), "v"), item("Tout sélectionner", #selector(NSText.selectAll(_:)), "a")])
        sub("Présentation", [item("Recharger", #selector(reload), "r"), item("Plein écran", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        sub("Fenêtre", [item("Réduire", #selector(NSWindow.miniaturize(_:)), "m"), item("Fermer", #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = main
    }
    @objc func reload() { web.reload() }
}

/// Manettes (DualSense, Xbox…) via GameController : boutons, croix et stick gauche avec répétition.
final class PadInput {
    var onButton: ((String) -> Void)?
    var onName: ((String) -> Void)?
    private var held: String?
    private var repeatTimer: Timer?

    func start() {
        GCController.shouldMonitorBackgroundEvents = true // le bouton PS marche même quand le jeu est devant
        NotificationCenter.default.addObserver(forName: .GCControllerDidConnect, object: nil, queue: .main) { [weak self] n in
            if let c = n.object as? GCController { self?.attach(c) }
            self?.announce()
        }
        NotificationCenter.default.addObserver(forName: .GCControllerDidDisconnect, object: nil, queue: .main) { [weak self] _ in self?.announce() }
        GCController.controllers().forEach(attach)
        GCController.startWirelessControllerDiscovery {}
    }

    func announce() {
        let c = GCController.controllers().first { $0.extendedGamepad != nil }
        var name = c?.vendorName ?? ""
        if c?.extendedGamepad is GCDualSenseGamepad { name = "Manette DualSense" }
        onName?(name)
    }

    private func attach(_ c: GCController) {
        guard let g = c.extendedGamepad else { return }
        // le bouton PS ne doit pas ouvrir le Launchpad : c'est Ludo qui s'en sert
        g.buttonHome?.preferredSystemGestureState = .disabled
        let press: (String) -> GCControllerButtonValueChangedHandler = { name in { [weak self] _, _, pressed in if pressed { self?.fire(name) } } }
        g.buttonA.pressedChangedHandler = press("cross")
        g.buttonB.pressedChangedHandler = press("circle")
        g.buttonX.pressedChangedHandler = press("square")
        g.buttonY.pressedChangedHandler = press("triangle")
        g.leftShoulder.pressedChangedHandler = press("l1")
        g.rightShoulder.pressedChangedHandler = press("r1")
        g.buttonMenu.pressedChangedHandler = press("options")
        g.buttonHome?.pressedChangedHandler = press("home")
        g.dpad.valueChangedHandler = { [weak self] _, x, y in self?.direction(x: x, y: y, threshold: 0.5) }
        g.leftThumbstick.valueChangedHandler = { [weak self] _, x, y in self?.direction(x: x, y: y, threshold: 0.6) }
    }

    private func fire(_ name: String) { DispatchQueue.main.async { self.onButton?(name) } }

    /// Direction tenue : un appui, puis répétition après un court délai (comme sur une console).
    private func direction(x: Float, y: Float, threshold: Float) {
        var dir: String? = nil
        if abs(x) > abs(y) { if x > threshold { dir = "right" } else if x < -threshold { dir = "left" } }
        else { if y > threshold { dir = "up" } else if y < -threshold { dir = "down" } }
        DispatchQueue.main.async {
            guard dir != self.held else { return }
            self.held = dir
            self.repeatTimer?.invalidate(); self.repeatTimer = nil
            guard let d = dir else { return }
            self.onButton?(d)
            self.repeatTimer = Timer.scheduledTimer(withTimeInterval: 0.38, repeats: false) { [weak self] _ in
                guard let self = self, self.held == d else { return }
                self.onButton?(d)
                self.repeatTimer = Timer.scheduledTimer(withTimeInterval: 0.11, repeats: true) { [weak self] t in
                    guard let self = self, self.held == d else { t.invalidate(); return }
                    self.onButton?(d)
                }
            }
        }
    }
}

/// Bande invisible en haut de la fenêtre pour pouvoir la déplacer.
final class DragBar: NSView {
    override var mouseDownCanMoveWindow: Bool { true }
    override func mouseDown(with e: NSEvent) { if e.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: e) } }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
