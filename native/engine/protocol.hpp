#pragma once
#include "core.hpp"
#include <charconv>
#include <nlohmann/json.hpp>
namespace kr {
using J = nlohmann::json;
constexpr unsigned limit = 1024 * 1024;
inline void check(bool valid) {
  if (!valid)
    throw std::invalid_argument("Invalid operation or profile");
}
inline int number(const J &j, int low, int high) {
  check(j.is_number_integer() && j >= low && j <= high);
  return j.get<int>();
}
inline string str(const J &j, size_t max = 1024) {
  auto s = j.get<string>();
  check(s.size() <= max && s.find('\0') == string::npos);
  return s;
}
inline int scan(const string &s) {
  if (s.size() < 2 || s[0] != 'K')
    return 0;
  int v = 0;
  auto [p, ec] = std::from_chars(s.data() + 1, s.data() + s.size(), v);
  return ec == std::errc{} && p == s.data() + s.size() && v > 0 && v < 384 &&
                 (v & 255) > 0 && (v & 255) < 128 && s[1] != '0'
             ? v
             : 0;
}
inline bool standard(const string &s) {
  return scan(s) ||
         (s.size() == 2 && s[0] == 'M' && s[1] >= '1' && s[1] <= '5') ||
         s == "WheelUp" || s == "WheelDown" || s == "WheelLeft" ||
         s == "WheelRight";
}
inline bool output(const string &s) {
  return standard(s) || s == "MoveLeft" || s == "MoveRight" || s == "MoveUp" ||
         s == "MoveDown";
}
inline bool input(const string &s) {
  return standard(s) || (s.starts_with('H') && s.size() < 40 && s.size() > 2 &&
                         s.find_first_not_of("0123456789.", 1) == string::npos);
}
inline Profile parseProfile(const J &j) {
  Profile p;
  p.id = str(j.at("id"), 64);
  p.name = str(j.at("name"), 160);
  p.exe = str(j.at("exe"), 2048);
  p.primary = str(j.at("primary"));
  check(!p.id.empty() && !p.name.empty());
  p.stopDevice = str(j.at("stopDevice"));
  p.stopInput = str(j.at("stopInput"), 40);
  check((p.stopInput.empty() && p.stopDevice.empty()) ||
        (input(p.stopInput) && !p.stopDevice.empty()));
  p.longMs = number(j.at("longMs"), 150, 3000);
  p.doubleMs = number(j.at("doubleMs"), 100, 900);
  p.minimum = number(j.at("minimum"), 0, 120);
  p.debounce = number(j.at("debounce"), 0, 120);
  p.radial = j.at("radial").get<Keys>();
  check(p.radial.size() == 6);
  for (auto &s : p.radial)
    check(output(s));
  auto &list = j.at("bindings");
  check(list.is_array() && list.size() <= 128);
  std::set<string> seen,
      modes{"Press", "Hold", "Release", "Toggle", "Double press", "Long press"};
  for (auto &row : list) {
    Binding b{str(row.at("device")), str(row.at("input"), 40),
              number(row.at("layer"), 0, 2), row.at("output").get<Keys>(),
              str(row.at("mode"), 20)};
    b.block = row.value("block", defaultBlock(b.input));
    b.repeat = row.value("repeat", true);
    check(!b.block || blockable(b.input));
    check(!b.device.empty() && input(b.input) &&
          seen.insert(Engine::source(b.device, b.input) + "@" +
                      std::to_string(b.layer))
              .second);
    check(b.device != p.stopDevice || b.input != p.stopInput);
    check(modes.contains(b.mode) && !b.output.empty() && b.output.size() <= 4);
    auto k = b.output.front();
    if (k == "Layer0" || k == "Layer1" || k == "Layer2" || k == "Radial" ||
        k == "Stop" ||
        (k.starts_with("Profile:") && k.size() > 8 && k.size() <= 72))
      check(b.output.size() == 1);
    else
      for (auto &x : b.output)
        check(output(x) && (b.output.size() == 1 || scan(x)));
    if (pulse(b.input))
      check((b.mode == "Press" || b.mode == "Toggle") && !p.minimum);
    p.bindings.push_back(std::move(b));
  }
  return p;
}
inline J request(const string &bytes) {
  check(bytes.size() <= limit);
  auto j = J::parse(bytes, [](int depth, J::parse_event_t, J &) {
    check(depth < 20);
    return true;
  });
  number(j.at("v"), 1, 1);
  number(j.at("id"), 1, 2147483647);
  str(j.at("op"), 64);
  check(j.at("data").is_object());
  return j;
}
} // namespace kr
