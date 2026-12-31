#include "../engine/protocol.hpp"
#include <chrono>
#include <gtest/gtest.h>
#include <iostream>
using namespace kr;
struct Fake : Output {
  Keys events;
  bool fail = false;
  bool send(const string &k, bool down) override {
    events.push_back(k + (down ? "+" : "-"));
    return !fail;
  }
};
struct Mapping : testing::Test {
  Fake fake;
  Engine e{fake};
  Time t = 100;
  void SetUp() override {
    e.enabled = true;
    e.profile.debounce = 0;
    bind("M4", "K17");
    bind("M5", "K57");
  }
  void bind(string in, string out, string mode = "Hold", int layer = 0) {
    e.profile.bindings.push_back({"dev", in, layer, {out}, mode});
  }
  void press(string key = "M4") { e.input({"dev", key, true, t++}); }
  void up(string key = "M4") { e.input({"dev", key, false, t++}); }
};
TEST_F(Mapping, HoldAndDuplicate) {
  press();
  press();
  up();
  up();
  EXPECT_EQ(fake.events, Keys({"K17+", "K17-"}));
}
TEST_F(Mapping, Simultaneous) {
  press();
  press("M5");
  up("M5");
  EXPECT_TRUE(e.refs.contains("K17"));
  up();
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, SharedOwner) {
  bind("M3", "K17");
  press();
  press("M3");
  up();
  EXPECT_EQ(fake.events.size(), 1u);
  up("M3");
  EXPECT_EQ(fake.events.size(), 2u);
}
TEST_F(Mapping, Sticky) {
  bind("M3", "K42", "Toggle");
  press("M3");
  up("M3");
  press();
  up();
  EXPECT_TRUE(e.refs.contains("K42"));
  press("M3");
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, PressRelease) {
  bind("M1", "K18", "Press");
  bind("M2", "K19", "Release");
  press("M1");
  press("M2");
  EXPECT_EQ(fake.events.size(), 2u);
  up("M2");
  EXPECT_EQ(fake.events, Keys({"K18+", "K18-", "K19+", "K19-"}));
}
TEST_F(Mapping, Profile) {
  press();
  e.activate({}, t);
  EXPECT_TRUE(e.refs.empty());
  EXPECT_EQ(fake.events.back(), "K17-");
}
TEST_F(Mapping, Disconnect) {
  press();
  e.disconnect(t);
  EXPECT_TRUE(e.physical.empty());
  EXPECT_TRUE(e.refs.empty());
  press();
  EXPECT_EQ(fake.events.size(), 3u);
}
TEST_F(Mapping, Emergency) {
  e.profile.stopDevice = "dev";
  e.profile.stopInput = "M3";
  press();
  press("M3");
  EXPECT_FALSE(e.enabled);
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, Layers) {
  bind("M3", "Layer1");
  bind("M4", "K18", "Hold", 1);
  press();
  press("M3");
  EXPECT_EQ(e.layer, 1);
  up();
  press();
  EXPECT_TRUE(e.refs.contains("K18"));
  up("M3");
  EXPECT_EQ(e.layer, 0);
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, Persistent) {
  bind("M3", "Layer2", "Press");
  press("M3");
  up("M3");
  EXPECT_EQ(e.layer, 2);
}
TEST_F(Mapping, Feedback) {
  e.input({"dev", "M4", true, t, 1, true});
  e.input({"other", "M4", true, t});
  EXPECT_TRUE(fake.events.empty());
}
TEST_F(Mapping, LongAndDouble) {
  bind("M2", "K18", "Double press");
  bind("M3", "K19", "Long press");
  press("M2");
  up("M2");
  press("M2");
  press("M3");
  e.tick(t + 510);
  EXPECT_EQ(fake.events.size(), 4u);
}
TEST_F(Mapping, ChordReverse) {
  e.profile.bindings[0].output = {"K29", "K17"};
  press();
  up();
  EXPECT_EQ(fake.events, Keys({"K29+", "K17+", "K17-", "K29-"}));
}
TEST_F(Mapping, ShortPress) {
  e.profile.minimum = 50;
  press();
  up();
  EXPECT_TRUE(fake.events.empty());
}
TEST_F(Mapping, FailureRetainsUnreleased) {
  press();
  fake.fail = true;
  up();
  EXPECT_FALSE(e.enabled);
  EXPECT_TRUE(e.refs.contains("K17"));
  fake.fail = false;
  e.stop(t);
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, Private) {
  e.capture = true;
  e.input({"dev", "K36", true, t});
  EXPECT_TRUE(e.log.empty());
  EXPECT_TRUE(e.physical.empty());
}
TEST(Protocol, Invalid) {
  EXPECT_ANY_THROW(parseProfile(J::object()));
  EXPECT_ANY_THROW(request("{}"));
  EXPECT_ANY_THROW(request(R"({"v":2,"id":1,"op":"hello","data":{}})"));
  EXPECT_ANY_THROW(request(string(limit + 1, ' ')));
}
TEST(Protocol, Frame) {
  EXPECT_EQ(request(R"({"v":1,"id":1,"op":"hello","data":{}})")["op"], "hello");
  EXPECT_EQ(scan("K285"), 285);
  EXPECT_FALSE(scan("K256"));
  EXPECT_FALSE(scan("K17x"));
}
TEST_F(Mapping, Throughput) {
  constexpr int n = 250000;
  using Clock = std::chrono::steady_clock;
  fake.events.reserve(n * 2);
  auto start = Clock::now();
  for (int i = 0; i < n; i++) {
    press();
    up();
  }
  auto dt = std::chrono::duration<double>(Clock::now() - start).count();
  std::cout << "Simulated events/s " << 2 * n / dt << " ns/event "
            << dt * 1e9 / (2 * n) << "\n";
  EXPECT_EQ(fake.events.size(), size_t(n * 2));
}
TEST_F(Mapping, ReleasingWhilePendingCancelsTimer) {
  e.profile.minimum = 40;
  press();
  e.stop(t);
  e.tick(t + 200);
  EXPECT_TRUE(fake.events.empty());
}
TEST_F(Mapping, DebounceNeverDropsKeyUp) {
  e.profile.debounce = 30;
  press();
  up();
  press();
  up();
  EXPECT_EQ(fake.events, Keys({"K17+", "K17-"}));
}
TEST_F(Mapping, MovementToggleRelease) {
  e.profile.bindings[0].mode = "Toggle";
  press();
  up();
  EXPECT_TRUE(e.refs.contains("K17"));
  press();
  up();
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, WheelPulse) {
  bind("WheelUp", "WheelRight", "Press");
  press("WheelUp");
  up("WheelUp");
  EXPECT_EQ(fake.events, Keys({"WheelRight+"}));
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, ReleaseAllCancelsLayerAndToggle) {
  bind("M3", "Layer2");
  bind("M2", "K42", "Toggle", 2);
  press("M3");
  press("M2");
  up("M2");
  e.clear(t);
  EXPECT_EQ(e.layer, 0);
  EXPECT_TRUE(e.refs.empty());
}
TEST(Protocol, ProfileValidation) {
  auto j = J::parse(
      R"({"id":"desktop","name":"Example","exe":"","primary":"dev","stopDevice":"","stopInput":"","longMs":500,"doubleMs":280,"minimum":0,"debounce":20,"radial":["K17","K18","K19","K20","K21","K22"],"bindings":[{"device":"dev","input":"M4","layer":0,"output":["K17"],"mode":"Hold"}]})");
  EXPECT_EQ(parseProfile(j).bindings.front().input, "M4");
  EXPECT_TRUE(parseProfile(j).bindings.front().block);
  EXPECT_TRUE(parseProfile(j).bindings.front().repeat);
  auto &row = j["bindings"][0];
  row["input"] = "M1";
  row["block"] = true;
  EXPECT_ANY_THROW(parseProfile(j));
  row["block"] = false;
  row["repeat"] = false;
  EXPECT_FALSE(parseProfile(j).bindings.front().repeat);
  EXPECT_FALSE(parseProfile(j).bindings.front().block);
  row["repeat"] = "invalid";
  EXPECT_ANY_THROW(parseProfile(j));
  row["repeat"] = true;
  j["bindings"].push_back(j["bindings"][0]);
  EXPECT_ANY_THROW(parseProfile(j));
  j["bindings"].erase(1);
  j["bindings"][0]["output"] = {"Invalid"};
  EXPECT_ANY_THROW(parseProfile(j));
}
TEST_F(Mapping, HoldUsesTypingDelayAndOnlyOneKeyUp) {
  e.repeatDelay = 250;
  e.repeatPeriod = 50;
  press();
  EXPECT_TRUE(e.timerNeeded());
  e.tick(349);
  EXPECT_EQ(fake.events.size(), 1u);
  e.tick(350);
  e.tick(399);
  EXPECT_EQ(fake.events.size(), 2u);
  e.tick(400);
  e.tick(1250);
  EXPECT_EQ(e.refs.at("K17"), 1);
  t = 1251;
  up();
  e.tick(3000);
  EXPECT_FALSE(e.timerNeeded());
  EXPECT_EQ(fake.events, Keys({"K17+", "K17+", "K17+", "K17+", "K17-"}));
}
TEST_F(Mapping, NoRepeatForGameModeChordsOrMouse) {
  e.profile.bindings[0].repeat = false;
  e.profile.bindings[1].output = {"K29", "K17"};
  bind("M3", "M1");
  bind("M2", "K42");
  bind("K70", "K18", "Toggle");
  for (auto k : {"M4", "M5", "M3", "M2", "K70"})
    press(k);
  EXPECT_FALSE(e.timerNeeded());
  auto before = fake.events;
  e.tick(800);
  EXPECT_EQ(fake.events, before);
  e.stop(900);
  EXPECT_TRUE(e.refs.empty());
}
TEST_F(Mapping, SharedRepeatsAndShortcutGuard) {
  bind("M3", "K17");
  press();
  press("M3");
  e.tick(650, true);
  EXPECT_EQ(fake.events.size(), 1u);
  e.tick(700);
  EXPECT_EQ(fake.events.size(), 2u);
  t = 701;
  up();
  e.tick(760);
  EXPECT_EQ(fake.events.size(), 3u);
  t = 761;
  up("M3");
  EXPECT_EQ(fake.events, Keys({"K17+", "K17+", "K17+", "K17-"}));
}
TEST_F(Mapping, StopDisconnectAndProfileChangesCancelRepeat) {
  for (int n = 0; n < 4; ++n) {
    e.enabled = true;
    press();
    if (n == 0)
      e.disconnect(t);
    if (n == 1)
      e.stop(t);
    if (n == 2)
      e.activate(e.profile, t);
    if (n == 3)
      e.switchLayer(1, t);
    e.tick(t + 10000);
    EXPECT_FALSE(e.timerNeeded());
    EXPECT_EQ(fake.events, Keys({"K17+", "K17-"}));
    up();
    fake.events.clear();
  }
}
TEST_F(Mapping, RepeatFailureStopsAndRetriesRelease) {
  press();
  fake.fail = true;
  e.tick(600);
  EXPECT_TRUE(e.failed);
  EXPECT_FALSE(e.enabled);
  EXPECT_FALSE(e.timerNeeded());
  fake.fail = false;
  e.stop(700);
  EXPECT_TRUE(e.refs.empty());
  EXPECT_EQ(fake.events.back(), "K17-");
}
TEST_F(Mapping, BlockOnlyUnambiguousActiveControls) {
  EXPECT_FALSE(e.blockedRule("M4"));
  e.profile.bindings[0].block = true;
  EXPECT_TRUE(e.blockedRule("M4"));
  e.enabled = false;
  EXPECT_FALSE(e.blockedRule("M4"));
  e.enabled = true;
  e.profile.stopInput = "M4";
  EXPECT_FALSE(e.blockedRule("M4"));
  e.profile.stopInput.clear();
  e.layer = 1;
  EXPECT_FALSE(e.blockedRule("M4"));
  e.layer = 0;
  e.profile.bindings.push_back({"dev2", "M4", 0, {"K18"}, "Hold"});
  EXPECT_FALSE(e.blockedRule("M4"));
  EXPECT_TRUE(blockable("K17"));
  EXPECT_TRUE(blockable("WheelUp"));
  EXPECT_FALSE(blockable("K29"));
  EXPECT_FALSE(blockable("M1"));
  EXPECT_FALSE(blockable("H1.2.3.4"));
}
