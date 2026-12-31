#pragma once
#include <algorithm>
#include <cstdint>
#include <deque>
#include <functional>
#include <map>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>
namespace kr {
using std::string;
using Keys = std::vector<string>;
using Time = uint64_t;
struct Event {
  string device, input;
  bool down;
  Time at;
  int value = 1;
  bool synthetic = false;
};
struct Binding {
  string device, input;
  int layer;
  Keys output;
  string mode;
  bool block = false, repeat = true;
};
struct Profile {
  string id, name, exe, primary, stopDevice, stopInput;
  int debounce = 15, minimum = 0, longMs = 500, doubleMs = 280;
  std::vector<Binding> bindings;
  Keys radial;
};
struct Output {
  virtual bool send(const string &, bool) = 0;
  virtual ~Output() = default;
};
struct Trace {
  Time time;
  string input, output, stage, device;
};
struct Press {
  Binding rule;
  Time start;
  bool fired = false;
  Time nextRepeat = 0;
};
inline bool pulse(const string &k) {
  return k.starts_with("Wheel") || k.starts_with("Move");
}
// Only text and editing keys have typematic behavior. Chords, modifiers,
// mouse buttons and application actions must never be replayed.
inline bool repeatKey(const string &key) {
  if (key.size() < 2 || key[0] != 'K' || key.size() > 4)
    return false;
  int n = 0;
  for (size_t i = 1; i < key.size(); ++i) {
    if (key[i] < '0' || key[i] > '9')
      return false;
    n = n * 10 + key[i] - '0';
  }
  return (n >= 2 && n <= 14) || (n >= 16 && n <= 27) || (n >= 30 && n <= 41) ||
         (n >= 43 && n <= 53) || n == 57 || (n >= 71 && n <= 83) || n == 328 ||
         n == 331 || n == 333 || n == 336 || n == 339;
}
inline bool defaultBlock(const string &key) {
  return key == "M3" || key == "M4" || key == "M5";
}
inline bool blockable(const string &key) {
  return defaultBlock(key) || key == "M2" || key.starts_with("Wheel") ||
         repeatKey(key) || key == "K28" || key == "K284" || key == "K87" ||
         key == "K88" ||
         (key.size() == 3 && key >= "K59" && key <= "K68" &&
          key.back() >= '0' && key.back() <= '9');
}
struct Engine {
  Output &out;
  Profile profile;
  bool enabled = false, capture = false, failed = false, menu = false;
  int layer = 0;
  Time repeatDelay = 500, repeatPeriod = 40;
  uint64_t generation = 0;
  // A low-level hook has no device ID. Ambiguous per-device rules
  // must remain on the device-aware Raw Input path.
  const Binding *blockedRule(const string &key) const {
    if (!enabled || profile.stopInput == key)
      return nullptr;
    const Binding *result = nullptr;
    for (const auto &b : profile.bindings) {
      if (b.layer != layer || b.input != key)
        continue;
      if (result || !b.block || !blockable(key))
        return nullptr;
      result = &b;
    }
    return result;
  }
  string pendingProfile;
  std::map<string, int> refs;
  std::map<string, Keys> owned;
  std::map<string, Press> presses;
  std::map<string, Time> lastUp, first;
  std::set<string> physical;
  std::deque<Trace> log;
  string temporary;
  int previous = 0;
  explicit Engine(Output &o) : out(o) {}
  static string source(const string &dev, const string &key) {
    return dev + "|" + key;
  }
  void trace(Time t, string in, string output, string stage, string dev = "") {
    if (!capture)
      return;
    if (log.size() == 24)
      log.pop_front();
    log.push_back({t, in, output, stage, dev});
  }
  bool emit(const string &key, bool down, Time t) {
    bool ok = out.send(key, down);
    trace(t, "", key,
          ok ? (down ? "sent down" : "sent up") : "SendInput failed");
    if (!ok) {
      failed = true;
      enabled = false;
    }
    return ok;
  }
  void release(const string &id, Time t) {
    auto i = owned.find(id);
    if (i == owned.end())
      return;
    for (auto k = i->second.rbegin(); k != i->second.rend(); ++k) {
      auto r = refs.find(*k);
      if (r != refs.end() && --r->second == 0) {
        if (emit(*k, false, t))
          refs.erase(r);
        else
          r->second = 1;
      }
    }
    owned.erase(i);
  }
  void clear(Time t) {
    ++generation;
    while (!owned.empty())
      release(owned.begin()->first, t);
    for (auto i = refs.begin(); i != refs.end();) {
      if (emit(i->first, false, t))
        i = refs.erase(i);
      else
        ++i;
    }
    presses.clear();
    first.clear();
    lastUp.clear();
    menu = false;
    if (!temporary.empty())
      layer = previous;
    temporary.clear();
  }
  void stop(Time t) {
    enabled = false;
    clear(t);
    pendingProfile.clear();
  }
  void activate(Profile p, Time t) {
    clear(t);
    profile = std::move(p);
    layer = 0;
    log.clear();
  }
  void disconnect(Time t) {
    clear(t);
    physical.clear();
  }
  void switchLayer(int l, Time t) {
    clear(t);
    layer = l;
  }
  void act(const string &id, const Binding &b, Time t) {
    const auto &keys = b.output;
    auto &k = keys.at(0);
    trace(t, b.input, k, "resolved", b.device);
    if (k == "Stop") {
      stop(t);
      return;
    }
    if (k == "Radial") {
      menu = true;
      return;
    }
    if (k.starts_with("Profile:")) {
      pendingProfile = k.substr(8);
      clear(t);
      return;
    }
    if (k.starts_with("Layer")) {
      int old = layer;
      switchLayer(k.back() - '0', t);
      if (b.mode == "Hold") {
        temporary = id;
        previous = old;
      }
      return;
    }
    if (b.mode == "Toggle" && owned.contains(id)) {
      release(id, t);
      return;
    }
    if (owned.contains(id))
      return;
    for (const auto &key : keys) {
      if (pulse(key)) {
        emit(key, true, t);
        continue;
      }
      if (!refs.contains(key) && !emit(key, true, t))
        break;
      ++refs[key];
      owned[id].push_back(key);
    }
    if (failed) {
      stop(t);
      return;
    }
    if (b.mode != "Hold" && b.mode != "Toggle")
      release(id, t);
  }
  void advance(const string &id, Time t, bool up) {
    auto i = presses.find(id);
    if (i == presses.end() || i->second.fired)
      return;
    auto b = i->second.rule;
    auto elapsed = t - i->second.start;
    if (elapsed < Time(profile.minimum) || (b.mode == "Release" && !up) ||
        (b.mode == "Long press" && elapsed < Time(profile.longMs)))
      return;
    i->second.fired = true;
    if (b.mode == "Double press") {
      if (!first.contains(id) || t - first[id] > Time(profile.doubleMs)) {
        first[id] = t;
        return;
      }
      first.erase(id);
    }
    if (!up && b.repeat && b.mode == "Hold" && b.output.size() == 1 &&
        repeatKey(b.output.front()))
      i->second.nextRepeat = t + repeatDelay;
    act(id, b, t);
  }
  void tick(Time t, bool shortcut = false) {
    Keys ids;
    for (auto &[id, p] : presses)
      if (!p.fired)
        ids.push_back(id);
    for (auto &id : ids)
      advance(id, t, false);
    // Repeats are extra downs owned by the original Hold. Never acquire
    // another reference or send a burst after a delayed message pump.
    for (auto &[id, p] : presses) {
      if (!p.nextRepeat || t < p.nextRepeat || !owned.contains(id))
        continue;
      auto &k = p.rule.output.front();
      auto late = (t - p.nextRepeat) % repeatPeriod;
      p.nextRepeat = t + repeatPeriod - late;
      if (shortcut || refs.contains("K29") || refs.contains("K285") ||
          refs.contains("K56") || refs.contains("K312"))
        continue;
      if (refs.at(k) > 1 &&
          std::any_of(presses.begin(), presses.find(id),
                      [&](const auto &other) {
                        return other.second.nextRepeat &&
                               other.second.rule.output.front() == k;
                      }))
        continue;
      if (!emit(k, true, t))
        break;
    }
    if (failed)
      stop(t);
  }
  bool timerNeeded() const {
    for (auto &[_, p] : presses)
      if (p.nextRepeat || (!p.fired && p.rule.mode != "Release"))
        return true;
    return false;
  }
  void input(const Event &e) {
    if (e.synthetic)
      return;
    auto id = source(e.device, e.input);
    auto t = e.at;
    if (e.down && e.device == profile.stopDevice &&
        e.input == profile.stopInput) {
      stop(t);
      return;
    }
    if (!e.down) {
      physical.erase(id);
      if (id == temporary) {
        switchLayer(previous, t);
        return;
      }
      if (presses.contains(id)) {
        trace(t, e.input, "", "physical up", e.device);
        advance(id, t, true);
        if (presses.contains(id) && presses.at(id).rule.mode == "Hold")
          release(id, t);
        presses.erase(id);
        lastUp[id] = t;
      }
      if (failed)
        stop(t);
      return;
    }
    auto it = std::find_if(
        profile.bindings.begin(), profile.bindings.end(), [&](auto &b) {
          return b.layer == layer && b.device == e.device && b.input == e.input;
        });
    // Never keep a history of unmapped keyboard input.
    if (it == profile.bindings.end() && e.input.starts_with("K"))
      return;
    if (!physical.insert(id).second)
      return;
    if (capture)
      trace(t, e.input, "",
            it == profile.bindings.end() ? "no mapping" : "physical down",
            e.device);
    if (!enabled || it == profile.bindings.end())
      return;
    if (!pulse(e.input) && lastUp.contains(id) &&
        t - lastUp[id] < Time(profile.debounce))
      return;
    presses[id] = {*it, t};
    advance(id, t, false);
    if (failed)
      stop(t);
  }
};
} // namespace kr
