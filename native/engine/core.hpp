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
};
inline bool pulse(const string &k) {
  return k.starts_with("Wheel") || k.starts_with("Move");
}
struct Engine {
  Output &out;
  Profile profile;
  bool enabled = false, capture = false, failed = false, menu = false;
  int layer = 0;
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
    act(id, b, t);
  }
  void tick(Time t) {
    Keys ids;
    for (auto &[id, p] : presses)
      if (!p.fired)
        ids.push_back(id);
    for (auto &id : ids)
      advance(id, t, false);
    if (failed)
      stop(t);
  }
  bool timerNeeded() const {
    for (auto &[_, p] : presses)
      if (!p.fired && p.rule.mode != "Release")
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
