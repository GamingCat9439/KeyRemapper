#include "windows.hpp"
#include <utility>
using namespace kr;
namespace {
HWND window;
DWORD parentId;
Sender sender;
Engine engine(sender);
Devices devices;
std::vector<Profile> profiles;
string manual, detected, detectedDevice, warning;
bool automatic = false, refreshing = false, dirty = false, armed = false;
Time detectEnd = 0;
constexpr UINT command = WM_APP + 1, refresh = WM_APP + 2,
               foreground = WM_APP + 3;
constexpr UINT deliver = WM_APP + 4;
struct Hook {
  HHOOK handle = nullptr;
  DWORD error = 0;
  void update(bool needed, int kind, HOOKPROC callback) {
    if (!needed) {
      if (handle)
        UnhookWindowsHookEx(std::exchange(handle, nullptr));
      error = 0;
    } else if (!handle && !error) {
      handle = SetWindowsHookExW(kind, callback, GetModuleHandleW(nullptr), 0);
      if (!handle)
        error = GetLastError();
    }
  }
  ~Hook() {
    if (handle)
      UnhookWindowsHookEx(handle);
  }
};
Hook mouseHook, keyboardHook;
struct Routed {
  Event event;
  uint64_t generation;
};
std::deque<Routed> queued;
std::map<string, string> blockedDown;
bool attached(const Binding &b) {
  return std::any_of(devices.begin(), devices.end(), [&](const auto &entry) {
    return entry.second.id == b.device &&
           entry.second.kind ==
               (b.input.starts_with('K') ? "Keyboard" : "Mouse");
  });
}
// Keep SendInput outside the hook stack. Only transitions selected for
// suppression enter this queue. Hook callbacks and the pump share a thread.
bool intercept(const string &key, bool down) {
  auto held = blockedDown.find(key);
  if (held != blockedDown.end() && down)
    return true;
  auto now = GetTickCount64();
  if (held == blockedDown.end() && (!down || now < detectEnd))
    return false;
  const auto *b = engine.blockedRule(key);
  if (held == blockedDown.end() && (!b || !attached(*b)))
    return false;
  const auto &device = held == blockedDown.end() ? b->device : held->second;
  if (queued.size() >= 256 || !PostMessageW(window, deliver, 0, 0)) {
    // The next queued event performs recovery, even when the queue is full.
    if (!queued.empty())
      queued.front().event.input.clear();
    else
      PostMessageW(window, WM_CLOSE, 0, 0);
    return false;
  }
  queued.push_back({{device, key, down, now}, engine.generation});
  if (!down)
    blockedDown.erase(held);
  else if (!pulse(key))
    blockedDown.emplace(key, device);
  return true;
}
LRESULT CALLBACK mouseProc(int code, WPARAM msg, LPARAM data) {
  if (code == HC_ACTION && msg != WM_MOUSEMOVE) {
    const auto &m = *reinterpret_cast<const MSLLHOOKSTRUCT *>(data);
    if (!(m.flags & LLMHF_INJECTED) && m.dwExtraInfo != tag) {
      const char *key = nullptr;
      switch (msg) {
      case WM_RBUTTONDOWN:
      case WM_RBUTTONUP:
        key = "M2";
        break;
      case WM_MBUTTONDOWN:
      case WM_MBUTTONUP:
        key = "M3";
        break;
      case WM_XBUTTONDOWN:
      case WM_XBUTTONUP:
        if (HIWORD(m.mouseData) == XBUTTON1)
          key = "M4";
        if (HIWORD(m.mouseData) == XBUTTON2)
          key = "M5";
        break;
      case WM_MOUSEWHEEL:
        key = SHORT(HIWORD(m.mouseData)) > 0 ? "WheelUp" : "WheelDown";
        break;
      case WM_MOUSEHWHEEL:
        key = SHORT(HIWORD(m.mouseData)) > 0 ? "WheelRight" : "WheelLeft";
        break;
      }
      if (key && intercept(key, msg != WM_RBUTTONUP && msg != WM_MBUTTONUP &&
                                    msg != WM_XBUTTONUP))
        return 1;
    }
  }
  return CallNextHookEx(nullptr, code, msg, data);
}
LRESULT CALLBACK keyboardProc(int code, WPARAM msg, LPARAM data) {
  if (code == HC_ACTION) {
    const auto &k = *reinterpret_cast<const KBDLLHOOKSTRUCT *>(data);
    if (!(k.flags & LLKHF_INJECTED) && k.dwExtraInfo != tag && k.scanCode > 0 &&
        k.scanCode < 128) {
      const auto key =
          "K" +
          std::to_string(k.scanCode + ((k.flags & LLKHF_EXTENDED) ? 256 : 0));
      if (intercept(key, !(k.flags & LLKHF_UP)))
        return 1;
    }
  }
  return CallNextHookEx(nullptr, code, msg, data);
}
void hookState() {
  bool mouse = false, keyboard = false;
  if (engine.enabled)
    for (const auto &b : engine.profile.bindings)
      if (b.block)
        (b.input.starts_with('K') ? keyboard : mouse) = true;
  for (auto &[key, _] : blockedDown)
    (key.starts_with('K') ? keyboard : mouse) = true;
  mouseHook.update(mouse, WH_MOUSE_LL, mouseProc);
  keyboardHook.update(keyboard, WH_KEYBOARD_LL, keyboardProc);
}
void keyboardSettings() {
  DWORD delay = 1, speed = 20;
  SystemParametersInfoW(SPI_GETKEYBOARDDELAY, 0, &delay, 0);
  SystemParametersInfoW(SPI_GETKEYBOARDSPEED, 0, &speed, 0);
  engine.repeatDelay = 250 * (1 + std::min<DWORD>(delay, 3));
  engine.repeatPeriod =
      Time(1000.0 / (2.5 + 27.5 * std::min<DWORD>(speed, 31) / 31.0) + 0.5);
}

struct Snapshot {
  bool enabled = false, failed = false, menu = false, detecting = false;
  int layer = 0;
  DWORD error = 0;
  string profile, device, input, warning;
  Keys held, physical;
  std::deque<Trace> log;
  J json() const {
    J events = J::array();
    for (auto &r : log)
      events.push_back({{"at", r.time},
                        {"input", r.input},
                        {"output", r.output},
                        {"stage", r.stage},
                        {"device", r.device}});
    return {
        {"profile", profile}, {"held", held},           {"physical", physical},
        {"enabled", enabled}, {"failed", failed},       {"error", error},
        {"menu", menu},       {"layer", layer},         {"device", device},
        {"input", input},     {"detecting", detecting}, {"log", events},
        {"warning", warning}};
  }
};
struct Work {
  string op, active;
  bool automatic = false, ok = true;
  int index = 0;
  std::vector<Profile> config;
  std::vector<Device> devices;
  Snapshot state;
};
void activate(const string &id, bool force = false) {
  for (auto &p : profiles)
    if (p.id == id) {
      if (force || engine.profile.id != id) {
        engine.activate(p, GetTickCount64());
        hookState();
      }
      return;
    }
}
void focus() {
  if (!automatic)
    return;
  HWND h = GetForegroundWindow();
  DWORD pid = 0;
  GetWindowThreadProcessId(h, &pid);
  if (pid == parentId || !pid)
    return;
  Handle proc(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid));
  WCHAR path[2048]{};
  DWORD len = 2048;
  if (proc.h && QueryFullProcessImageNameW(proc, 0, path, &len)) {
    for (auto &p : profiles)
      if (!p.exe.empty() && !_wcsicmp(wide(p.exe).c_str(), path)) {
        activate(p.id);
        return;
      }
  }
  activate(manual);
}
void CALLBACK focusHook(HWINEVENTHOOK, DWORD, HWND, LONG, LONG, DWORD, DWORD) {
  PostMessageW(window, foreground, 0, 0);
}
void timers() {
  if (engine.timerNeeded() && !armed) {
    armed = SetTimer(window, 1, 10, nullptr) != 0;
    if (!armed)
      engine.stop(GetTickCount64());
  } else if (armed && !engine.timerNeeded()) {
    KillTimer(window, 1);
    armed = false;
  }
  if (!engine.pendingProfile.empty()) {
    string id = std::exchange(engine.pendingProfile, string{});
    activate(id);
  }
}
void onCommand(Work &w) {
  Time now = GetTickCount64();
  auto &op = w.op;
  if (op == "profiles.sync") {
    profiles = std::move(w.config);
    manual = w.active;
    automatic = w.automatic;
    activate(manual, true);
    focus();
  } else if (op == "engine.enable") {
    if (engine.profile.id.empty() || !engine.refs.empty()) {
      w.ok = false;
      return;
    }
    engine.failed = false;
    sender.error = 0;
    engine.enabled = true;
  } else if (op == "engine.disable") {
    engine.stop(now);
    detectEnd = 0;
  } else if (op == "engine.releaseAll")
    engine.clear(now);
  else if (op == "devices.startDetection") {
    engine.clear(now);
    detected.clear();
    detectedDevice.clear();
    detectEnd = now + 10000;
  } else if (op == "devices.stopDetection") {
    detectEnd = 0;
    detected.clear();
    detectedDevice.clear();
  } else if (op == "diagnostics.startCapture") {
    engine.log.clear();
    engine.capture = true;
  } else if (op == "diagnostics.stopCapture") {
    engine.log.clear();
    engine.capture = false;
  } else if (op == "layer.set")
    engine.switchLayer(w.index, now);
  else if (op == "menu.select") {
    if (engine.enabled && engine.menu && w.index >= 0) {
      Binding b{"", "", 0, {engine.profile.radial.at(w.index)}, "Press"};
      engine.act("@menu", b, now);
    }
    engine.menu = false;
  } else if (op == "devices.list") {
    for (auto &[_, d] : devices)
      w.devices.push_back(d);
  } else if (op != "engine.getStatus" && op != "hello") {
    w.ok = false;
    return;
  }
  timers();
  hookState();
  auto &s = w.state;
  s.enabled = engine.enabled;
  s.failed = engine.failed;
  s.menu = engine.menu;
  s.profile = engine.profile.id;
  s.layer = engine.layer;
  s.error = sender.error;
  s.warning = warning;
  if (mouseHook.error || keyboardHook.error)
    s.warning =
        "Original input blocking unavailable. Using Raw Input. Windows error " +
        std::to_string(mouseHook.error ? mouseHook.error : keyboardHook.error);
  else if (engine.enabled)
    for (auto &b : engine.profile.bindings) {
      if (b.block && b.layer == engine.layer && !engine.blockedRule(b.input)) {
        s.warning = "Original input kept for a duplicate or emergency control. "
                    "Use one binding per blocked control.";
        break;
      }
    }
  s.input = detected;
  s.device = detectedDevice;
  s.detecting = now < detectEnd;
  for (auto &[k, _] : engine.refs)
    s.held.push_back(k);
  for (auto &key : engine.physical)
    if (s.physical.size() < 64)
      s.physical.push_back(key);
  if (engine.capture)
    s.log = engine.log;
}
void readRaw(HRAWINPUT handle) {
  static std::vector<BYTE> bytes(4096);
  UINT n = UINT(bytes.size());
  if (GetRawInputData(handle, RID_INPUT, bytes.data(), &n,
                      sizeof(RAWINPUTHEADER)) == UINT(-1)) {
    if (n <= bytes.size() || n > 1048576) {
      engine.stop(GetTickCount64());
      return;
    }
    bytes.resize(n);
    if (GetRawInputData(handle, RID_INPUT, bytes.data(), &n,
                        sizeof(RAWINPUTHEADER)) == UINT(-1)) {
      engine.stop(GetTickCount64());
      return;
    }
  }
  auto &r = *reinterpret_cast<RAWINPUT *>(bytes.data());
  auto it = devices.find(r.header.hDevice);
  if (it == devices.end())
    return;
  auto &d = it->second;
  auto t = GetTickCount64();
  auto fire = [&](const string &key, bool down, int value = 1) {
    if (down && t < detectEnd) {
      detected = key;
      detectedDevice = d.id;
      detectEnd = 0;
      if (key != engine.profile.stopInput || d.id != engine.profile.stopDevice)
        return;
    }

    // A hook owns its entire down/up pair. Never resolve a second copy.
    if (auto held = blockedDown.find(key); held != blockedDown.end()) {
      // A missed hook release must not leave the mapped output repeating.
      if (!down && held->second == d.id && queued.empty()) {
        blockedDown.erase(held);
        engine.input({d.id, key, false, t, value});
      }
      return;
    }
    if ((key.starts_with('K') ? keyboardHook.handle : mouseHook.handle)) {
      auto b = engine.blockedRule(key);
      if (b && attached(*b) && t >= detectEnd &&
          (down || !engine.physical.contains(Engine::source(d.id, key))))
        return;
    }
    engine.input({d.id, key, down, t, value});
  };
  if (r.header.dwType == RIM_TYPEMOUSE) {
    auto &m = r.data.mouse;
    if (m.ulExtraInformation == tag || !m.usButtonFlags)
      return;
    for (int i = 0; i < 5; i++) {
      if (m.usButtonFlags & (1u << (2 * i)))
        fire("M" + std::to_string(i + 1), true);
      if (m.usButtonFlags & (2u << (2 * i)))
        fire("M" + std::to_string(i + 1), false);
    }
    if (m.usButtonFlags & (RI_MOUSE_WHEEL | RI_MOUSE_HWHEEL)) {
      int v = SHORT(m.usButtonData);
      string key = m.usButtonFlags & RI_MOUSE_WHEEL
                       ? (v > 0 ? "WheelUp" : "WheelDown")
                       : (v > 0 ? "WheelRight" : "WheelLeft");
      fire(key, true, v);
      fire(key, false, 0);
    }
  } else if (r.header.dwType == RIM_TYPEKEYBOARD) {
    auto &k = r.data.keyboard;
    if (k.ExtraInformation == tag || k.VKey == 255 || !k.MakeCode ||
        k.MakeCode >= 128 || (k.Flags & RI_KEY_E1))
      return;
    fire("K" + std::to_string(k.MakeCode + ((k.Flags & RI_KEY_E0) ? 256 : 0)),
         !(k.Flags & RI_KEY_BREAK));
  } else if (!d.caps.empty()) {
    auto &raw = r.data.hid;
    if (!raw.dwSizeHid || uint64_t(raw.dwCount) * raw.dwSizeHid +
                                  size_t(raw.bRawData - bytes.data()) >
                              r.header.dwSize)
      return;
    for (DWORD j = 0; j < raw.dwCount; j++) {
      auto data = raw.bRawData + j * raw.dwSizeHid;
      int rid = d.caps.front().ReportID ? data[0] : 0;
      std::set<string> active;
      bool valid = true;
      for (auto &b : d.caps) {
        if (b.ReportID != rid)
          continue;
        USAGE usages[256]{};
        ULONG count = 256;
        auto status =
            HidP_GetUsages(HidP_Input, b.UsagePage, b.LinkCollection, usages,
                           &count, (PHIDP_PREPARSED_DATA)d.preparsed.data(),
                           (PCHAR)data, raw.dwSizeHid);
        if (status != HIDP_STATUS_SUCCESS) {
          valid = false;
          break;
        }
        for (ULONG i = 0; i < count; i++)
          if (usages[i])
            active.insert(hidName(b, usages[i]));
      }
      auto &old = d.prior[rid];
      if (!valid) {
        if (!old.empty())
          engine.stop(t);
        old.clear();
        warning = "Unreadable HID report. Check the device's software.";
        continue;
      }
      for (auto &k : old)
        if (!active.contains(k))
          fire(k, false);
      for (auto &k : active)
        if (!old.contains(k))
          fire(k, true);
      old.swap(active);
    }
  }
  timers();
}
void scanDevices() {
  if (refreshing) {
    dirty = true;
    return;
  }
  refreshing = true;
  std::thread([h = window] {
    auto list = std::make_unique<Devices>();
    try {
      *list = enumerate();
    } catch (...) {
    }
    if (PostMessageW(h, refresh, 0, LPARAM(list.get())))
      list.release();
  }).detach();
}
void subscribe(USHORT page, USHORT usage) {
  RAWINPUTDEVICE rid{page, usage, RIDEV_INPUTSINK | RIDEV_DEVNOTIFY, window};
  if (!RegisterRawInputDevices(&rid, 1, sizeof rid))
    warning =
        "Raw Input registration failed: " + std::to_string(GetLastError());
}
LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
  try {
    auto t = GetTickCount64();
    switch (msg) {
    case WM_SETTINGCHANGE:
      keyboardSettings();
      break;
    case deliver: {
      if (queued.empty())
        return 0;
      auto item = std::move(queued.front());
      queued.pop_front();
      auto &event = item.event;
      if (event.input.empty()) {
        engine.stop(t);
        blockedDown.clear();
        queued.clear();
        engine.physical.clear();
        warning = "Input queue overflow. Remapping stopped.";
      } else if (!event.down || item.generation == engine.generation) {
        engine.input(event);
        if (pulse(event.input)) {
          event.down = false;
          engine.input(event);
        }
      }
      timers();
      hookState();
      return 0;
    }
    case WM_INPUT:
      readRaw(HRAWINPUT(lp));
      break;
    case WM_INPUT_DEVICE_CHANGE:
      if (wp == GIDC_REMOVAL) {
        {
          engine.disconnect(t);
          blockedDown.clear();
          queued.clear();
        }
        devices.erase(HANDLE(lp));
      }
      scanDevices();
      return 0;
    case WM_DEVICECHANGE:
      if (wp == DBT_DEVNODES_CHANGED)
        scanDevices();
      break;
    case refresh: {
      std::unique_ptr<Devices> next(reinterpret_cast<Devices *>(lp));
      for (auto &[handle, d] : devices) {
        if (next->contains(handle) && next->at(handle).id == d.id)
          next->at(handle).prior = std::move(d.prior);
        else {
          engine.disconnect(t);
          blockedDown.clear();
          queued.clear();
        }
      }
      devices.swap(*next);
      refreshing = false;
      for (auto &[_, d] : devices)
        if (!d.caps.empty() && d.page && d.usage &&
            !(d.page == 1 && (d.usage == 2 || d.usage == 6)))
          subscribe(USHORT(d.page), USHORT(d.usage));
      if (std::exchange(dirty, false))
        scanDevices();
      return 0;
    }
    case WM_TIMER:
      if (wp == 1) {
        engine.tick(t, (GetAsyncKeyState(VK_CONTROL) & 0x8000) ||
                           (GetAsyncKeyState(VK_MENU) & 0x8000) ||
                           (GetAsyncKeyState(VK_LWIN) & 0x8000) ||
                           (GetAsyncKeyState(VK_RWIN) & 0x8000));
        timers();
      }
      return 0;
    case foreground:
      focus();
      return 0;
    case command:
      onCommand(*reinterpret_cast<Work *>(lp));
      return 1;
    case WM_POWERBROADCAST:
      if (wp == PBT_APMSUSPEND) {
        detectEnd = 0;
        engine.stop(t);
        engine.physical.clear();
        blockedDown.clear();
        queued.clear();
        hookState();
        engine.capture = false;
        engine.log.clear();
      }
      return TRUE;
    case WM_WTSSESSION_CHANGE:
      if (wp == WTS_SESSION_LOCK || wp == WTS_SESSION_LOGOFF) {
        detectEnd = 0;
        engine.stop(t);
        engine.physical.clear();
        blockedDown.clear();
        queued.clear();
        hookState();
        engine.capture = false;
        engine.log.clear();
      }
      return 0;
    case WM_ENDSESSION:
      if (!wp)
        break;
      [[fallthrough]];
    case WM_CLOSE:
      engine.stop(t);
      PostQuitMessage(0);
      return 0;
    }
  } catch (...) {
    engine.stop(GetTickCount64());
    warning = "Input processing stopped after an error.";
    if (msg == command)
      return 0;
  }
  return DefWindowProcW(h, msg, wp, lp);
}
bool transfer(HANDLE h, void *ptr, DWORD n, bool writing) {
  auto p = (BYTE *)ptr;
  while (n) {
    DWORD done = 0;
    if (!(writing ? WriteFile(h, p, n, &done, nullptr)
                  : ReadFile(h, p, n, &done, nullptr)) ||
        !done)
      return false;
    p += done;
    n -= done;
  }
  return true;
}
bool writeJson(HANDLE h, const J &j) {
  auto bytes = j.dump(-1, ' ', false, J::error_handler_t::replace);
  DWORD n = DWORD(bytes.size());
  return n <= limit && transfer(h, &n, 4, true) &&
         transfer(h, bytes.data(), n, true);
}
void communicate(HANDLE h) {
  bool hello = false;
  J previous;
  while (true) {
    DWORD n = 0;
    if (!transfer(h, &n, 4, false) || !n || n > limit)
      return;
    string bytes(n, 0);
    if (!transfer(h, bytes.data(), n, false))
      return;
    int id = 0;
    try {
      auto j = request(bytes);
      id = j["id"];
      auto &data = j.at("data");
      Work w;
      w.op = j.at("op").get<string>();
      check(hello || w.op == "hello");
      hello = true;
      if (w.op == "profiles.sync") {
        w.active = str(data.at("active"), 64);
        w.automatic = data.at("automatic").get<bool>();
        auto &all = data.at("profiles");
        check(all.is_array() && all.size() <= 40);
        std::set<string> ids;
        for (auto &p : all) {
          auto parsed = parseProfile(p);
          check(ids.insert(parsed.id).second);
          w.config.push_back(std::move(parsed));
        }
        check(ids.contains(w.active));
      }
      if (w.op == "layer.set" || w.op == "menu.select")
        w.index = number(data.at("index"), w.op == "layer.set" ? 0 : -1,
                         w.op == "layer.set" ? 2 : 5);
      check(SendMessageW(window, command, 0, LPARAM(&w)) == 1 && w.ok);
      J result = w.state.json();
      if (w.op == "devices.list") {
        result = J::array();
        for (auto &d : w.devices)
          result.push_back(d.describe());
      } else if (previous != result) {
        if (!writeJson(h, {{"v", 1}, {"event", "status"}, {"data", result}}))
          return;
        previous = result;
      }
      if (!writeJson(h, {{"v", 1}, {"id", id}, {"data", result}}))
        return;
    } catch (...) {
      if (!writeJson(
              h,
              {{"v", 1}, {"id", id}, {"error", "Command rejected by engine"}}))
        return;
    }
  }
}
void pipeThread(std::wstring name) {
  HANDLE raw = nullptr;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &raw))
    return;
  Handle token(raw);
  DWORD size = 0;
  GetTokenInformation(token, TokenUser, nullptr, 0, &size);
  std::vector<BYTE> user(size);
  if (!GetTokenInformation(token, TokenUser, user.data(), size, &size))
    return;
  LPWSTR sid = nullptr;
  if (!ConvertSidToStringSidW(((TOKEN_USER *)user.data())->User.Sid, &sid))
    return;
  auto acl = std::wstring(L"D:P(A;;GA;;;") + sid + L")";
  LocalFree(sid);
  PSECURITY_DESCRIPTOR sd = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(
          acl.c_str(), SDDL_REVISION_1, &sd, nullptr))
    return;
  SECURITY_ATTRIBUTES sa{sizeof sa, sd, FALSE};
  Handle pipe(CreateNamedPipeW(
      name.c_str(), PIPE_ACCESS_DUPLEX | FILE_FLAG_FIRST_PIPE_INSTANCE,
      PIPE_TYPE_BYTE | PIPE_REJECT_REMOTE_CLIENTS, 1, 65536, 65536, 0, &sa));
  LocalFree(sd);
  if (pipe.h == INVALID_HANDLE_VALUE ||
      (!ConnectNamedPipe(pipe, nullptr) &&
       GetLastError() != ERROR_PIPE_CONNECTED))
    return;
  ULONG pid = 0;
  if (!GetNamedPipeClientProcessId(pipe, &pid) || pid != parentId)
    return;
  communicate(pipe);
}
} // namespace
int wmain(int argc, wchar_t **argv) {
  if (argc != 3 || wcslen(argv[1]) != 32 ||
      wcsspn(argv[1], L"abcdef0123456789") != 32)
    return 2;
  parentId = wcstoul(argv[2], nullptr, 10);
  Handle parent(OpenProcess(SYNCHRONIZE, FALSE, parentId));
  if (!parent.h)
    return 3;
  WNDCLASSW c{};
  c.lpfnWndProc = proc;
  c.hInstance = GetModuleHandleW(nullptr);
  c.lpszClassName = L"KeyRemapperEngine";
  if (!RegisterClassW(&c))
    return 4;
  window = CreateWindowW(c.lpszClassName, L"", WS_POPUP, 0, 0, 0, 0, nullptr,
                         nullptr, c.hInstance, nullptr);
  if (!window)
    return 5;
  WTSRegisterSessionNotification(window, NOTIFY_FOR_THIS_SESSION);
  keyboardSettings();
  subscribe(1, 2);
  subscribe(1, 6);
  subscribe(12, 1);
  scanDevices();
  auto hook = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND,
                              nullptr, focusHook, 0, 0, WINEVENT_OUTOFCONTEXT);
  if (!hook)
    warning = "Windows foreground monitoring unavailable.";
  std::thread([name = std::wstring(LR"(\\.\pipe\KeyRemapper-)") + argv[1]] {
    try {
      pipeThread(name);
    } catch (...) {
    }
    PostMessageW(window, WM_CLOSE, 0, 0);
  }).detach();
  std::thread([p = parent.h] {
    WaitForSingleObject(p, INFINITE);
    PostMessageW(window, WM_CLOSE, 0, 0);
  }).detach();
  MSG msg;
  while (GetMessageW(&msg, nullptr, 0, 0) > 0)
    DispatchMessageW(&msg);
  engine.stop(GetTickCount64());
  if (hook)
    UnhookWinEvent(hook);
  WTSUnRegisterSessionNotification(window);
  DestroyWindow(window);
  return 0;
}
