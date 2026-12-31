#pragma once
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
// SDK types and GUID definitions must precede the HID/device headers.
// clang-format off
#include <windows.h>
#include <objbase.h>
#include <dbt.h>
#include <windowsx.h>
#include <setupapi.h>
#include <cfgmgr32.h>
#include <initguid.h>
#include <devpkey.h>
#include <wtsapi32.h>
#include <sddl.h>
extern "C" {
#include <hidsdi.h>
#include <hidpi.h>
}
// clang-format on
#include "protocol.hpp"
#include <array>
#include <memory>
#include <thread>
namespace kr {
struct Handle {
  HANDLE h = nullptr;
  explicit Handle(HANDLE value) : h(value) {}
  Handle(const Handle &) = delete;
  ~Handle() {
    if (h && h != INVALID_HANDLE_VALUE)
      CloseHandle(h);
  }
  operator HANDLE() const { return h; }
};
inline string utf(const wchar_t *w) {
  int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
  if (n < 2)
    return {};
  string s(n, 0);
  WideCharToMultiByte(CP_UTF8, 0, w, -1, s.data(), n, nullptr, nullptr);
  s.pop_back();
  return s;
}
inline std::wstring wide(const string &s) {
  int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(),
                              int(s.size()), nullptr, 0);
  std::wstring w(n, 0);
  if (n)
    MultiByteToWideChar(CP_UTF8, 0, s.data(), int(s.size()), w.data(), n);
  return w;
}
constexpr ULONG_PTR tag = 0x4B524D50;
struct Sender final : Output {
  DWORD error = 0;
  bool send(const string &k, bool down) override {
    INPUT i{};
    auto code = scan(k);
    if (code) {
      i.type = INPUT_KEYBOARD;
      i.ki.dwExtraInfo = tag;
      i.ki.wScan = WORD(code & 255);
      i.ki.dwFlags = KEYEVENTF_SCANCODE |
                     (code > 255 ? KEYEVENTF_EXTENDEDKEY : 0) |
                     (down ? 0 : KEYEVENTF_KEYUP);
    } else {
      i.type = INPUT_MOUSE;
      auto &m = i.mi;
      m.dwExtraInfo = tag;
      if (k.starts_with('M') && k.size() == 2) {
        const DWORD flags[] = {MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_RIGHTDOWN,
                               MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_XDOWN,
                               MOUSEEVENTF_XDOWN};
        int index = k.back() - '1';
        if (index < 0 || index >= 5)
          return false;
        m.dwFlags = flags[index] << (down ? 0 : 1);
        if (index >= 3)
          m.mouseData = index - 2;
      } else if (k.starts_with("Wheel")) {
        m.dwFlags = k == "WheelUp" || k == "WheelDown" ? MOUSEEVENTF_WHEEL
                                                       : MOUSEEVENTF_HWHEEL;
        m.mouseData =
            (k == "WheelDown" || k == "WheelLeft") ? -WHEEL_DELTA : WHEEL_DELTA;
      } else if (k.starts_with("Move")) {
        m.dwFlags = MOUSEEVENTF_MOVE;
        m.dx = k == "MoveLeft" ? -12 : k == "MoveRight" ? 12 : 0;
        m.dy = k == "MoveUp" ? -12 : k == "MoveDown" ? 12 : 0;
      } else
        return false;
    }
    SetLastError(0);
    if (SendInput(1, &i, sizeof i) == 1)
      return true;
    error = GetLastError();
    return false;
  }
};
struct Device {
  string id, name, maker, kind, container, note, bus = "Unknown";
  UINT vid = 0, pid = 0, page = 1, usage = 0;
  Keys inputs;
  std::vector<BYTE> preparsed;
  std::vector<HIDP_BUTTON_CAPS> caps;
  std::map<int, std::set<string>> prior;
  J describe() const {
    return {{"id", id},
            {"name", name},
            {"maker", maker},
            {"kind", kind},
            {"container", container},
            {"bus", bus},
            {"vid", vid},
            {"pid", pid},
            {"page", page},
            {"usage", usage},
            {"inputs", inputs},
            {"note", note}};
  }
};
using Devices = std::map<HANDLE, Device>;
inline string hidName(const HIDP_BUTTON_CAPS &b, USHORT u) {
  return "H" + std::to_string(b.UsagePage) + "." + std::to_string(u) + "." +
         std::to_string(b.LinkCollection) + "." + std::to_string(b.ReportID);
}
inline void metadata(const wchar_t *path, Device &d) {
  Handle file(CreateFileW(path, 0, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr,
                          OPEN_EXISTING, 0, nullptr));
  if (file.h != INVALID_HANDLE_VALUE) {
    HIDD_ATTRIBUTES a{};
    a.Size = sizeof a;
    if (HidD_GetAttributes(file, &a)) {
      d.vid = a.VendorID;
      d.pid = a.ProductID;
    }
    WCHAR buf[256]{};
    if (HidD_GetManufacturerString(file, buf, sizeof buf))
      d.maker = utf(buf);
    if (HidD_GetProductString(file, buf, sizeof buf))
      d.name = utf(buf);
  }
  HDEVINFO info = SetupDiCreateDeviceInfoList(nullptr, nullptr);
  if (info == INVALID_HANDLE_VALUE)
    return;
  SP_DEVICE_INTERFACE_DATA iface{};
  iface.cbSize = sizeof iface;
  if (SetupDiOpenDeviceInterfaceW(info, path, 0, &iface)) {
    SP_DEVINFO_DATA dev{};
    dev.cbSize = sizeof dev;
    DWORD bytes = 0;
    SetupDiGetDeviceInterfaceDetailW(info, &iface, nullptr, 0, &bytes, &dev);
    GUID guid{};
    DEVPROPTYPE type = 0;
    ULONG size = sizeof guid;
    if (dev.DevInst &&
        CM_Get_DevNode_PropertyW(dev.DevInst, &DEVPKEY_Device_ContainerId,
                                 &type, (PBYTE)&guid, &size, 0) == CR_SUCCESS) {
      WCHAR str[48]{};
      StringFromGUID2(guid, str, 48);
      d.container = utf(str);
    }
    DEVINST node = dev.DevInst;
    for (int n = 0; node && n < 6; n++) {
      WCHAR id[MAX_DEVICE_ID_LEN]{};
      if (CM_Get_Device_IDW(node, id, MAX_DEVICE_ID_LEN, 0) != CR_SUCCESS)
        break;
      if (wcsstr(id, L"BTH")) {
        d.bus = "Bluetooth";
        break;
      }
      if (wcsstr(id, L"USB\\")) {
        d.bus = "USB";
        break;
      }
      DEVINST parent = 0;
      if (CM_Get_Parent(&parent, node, 0) != CR_SUCCESS)
        break;
      node = parent;
    }
  }
  SetupDiDestroyDeviceInfoList(info);
}
inline Devices enumerate() {
  Devices devices;
  UINT count = 0;
  if (GetRawInputDeviceList(nullptr, &count, sizeof(RAWINPUTDEVICELIST)) != 0 ||
      !count)
    return devices;
  std::vector<RAWINPUTDEVICELIST> list(count);
  UINT got = GetRawInputDeviceList(list.data(), &count, sizeof(list[0]));
  if (got == UINT(-1))
    return devices;
  for (UINT i = 0; i < got; i++) {
    HANDLE h = list[i].hDevice;
    RID_DEVICE_INFO inf{};
    UINT size = sizeof inf;
    inf.cbSize = size;
    if (!h ||
        GetRawInputDeviceInfoW(h, RIDI_DEVICEINFO, &inf, &size) == UINT(-1))
      continue;
    WCHAR path[1024]{};
    size = 1023;
    if (GetRawInputDeviceInfoW(h, RIDI_DEVICENAME, path, &size) == UINT(-1))
      continue;
    Device d;
    d.id = utf(path);
    if (d.id.empty() || d.id.size() > 1024)
      continue;
    if (inf.dwType == RIM_TYPEMOUSE) {
      d.kind = "Mouse";
      d.usage = 2;
      for (DWORD j = 1; j <= std::min<DWORD>(5, inf.mouse.dwNumberOfButtons);
           j++)
        d.inputs.push_back("M" + std::to_string(j));
      d.inputs.insert(d.inputs.end(), {"WheelUp", "WheelDown"});
      if (inf.mouse.fHasHorizontalWheel)
        d.inputs.insert(d.inputs.end(), {"WheelLeft", "WheelRight"});
      d.note = "Raw mouse reports expose up to five buttons. Check companion "
               "interfaces for extra buttons.";
    } else if (inf.dwType == RIM_TYPEKEYBOARD) {
      d.kind = "Keyboard";
      d.usage = 6;
      d.note = "Use Detect button for keys sent by this interface.";
    } else {
      d.page = inf.hid.usUsagePage;
      d.usage = inf.hid.usUsage;
      d.vid = inf.hid.dwVendorId;
      d.pid = inf.hid.dwProductId;
      d.kind = d.page == 12       ? "Consumer control"
               : d.page >= 0xff00 ? "Vendor HID"
                                  : "HID";
      size = 0;
      GetRawInputDeviceInfoW(h, RIDI_PREPARSEDDATA, nullptr, &size);
      if (size && size <= 1048576) {
        d.preparsed.resize(size);
        if (GetRawInputDeviceInfoW(h, RIDI_PREPARSEDDATA, d.preparsed.data(),
                                   &size) != UINT(-1)) {
          auto pp = (PHIDP_PREPARSED_DATA)d.preparsed.data();
          HIDP_CAPS hc{};
          if (HidP_GetCaps(pp, &hc) == HIDP_STATUS_SUCCESS &&
              hc.NumberInputButtonCaps > 0 && hc.NumberInputButtonCaps <= 256) {
            auto n = hc.NumberInputButtonCaps;
            d.caps.resize(n);
            if (HidP_GetButtonCaps(HidP_Input, d.caps.data(), &n, pp) !=
                HIDP_STATUS_SUCCESS)
              d.caps.clear();
            for (auto &b : d.caps) {
              int lo = b.IsRange ? b.Range.UsageMin : b.NotRange.Usage,
                  hi = b.IsRange ? b.Range.UsageMax : lo;
              for (int u = lo; u <= hi && d.inputs.size() < 128; u++)
                d.inputs.push_back(hidName(b, USHORT(u)));
            }
          }
        }
      }
      d.note = d.caps.empty() ? "No readable button fields. Proprietary and "
                                "analog reports are unsupported."
                              : "Descriptor buttons only. Detect to confirm "
                                "their physical position.";
    }
    metadata(path, d);
    if (d.name.empty())
      d.name = d.kind;
    devices.emplace(h, std::move(d));
  }
  return devices;
}
} // namespace kr
