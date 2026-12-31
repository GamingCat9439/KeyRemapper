#define WIN32_LEAN_AND_MEAN
#include <string>
#include <windows.h>
using std::wstring;
namespace {
bool capture = false;
unsigned legacy = 0, raw = 0, marked = 0;
unsigned firstDown = 0, repeated = 0, released = 0, originalMouse = 0;
wstring last;
LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
  switch (msg) {
  case WM_CREATE:
    CreateWindowW(L"BUTTON", L"Start / stop capture",
                  WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON, 20, 20, 190, 40, h,
                  (HMENU)1, nullptr, nullptr);
    {
      RAWINPUTDEVICE inputs[] = {{1, 2, 0, h}, {1, 6, 0, h}};
      if (!RegisterRawInputDevices(inputs, 2, sizeof(inputs[0])))
        last = L"Raw Input unavailable";
    }
    return 0;
  case WM_COMMAND:
    if (LOWORD(wp) == 1) {
      capture = !capture;
      if (capture) {
        legacy = raw = marked = 0;
        firstDown = repeated = released = originalMouse = 0;
        last.clear();
      }
      SetFocus(h);
      InvalidateRect(h, nullptr, TRUE);
    }
    return 0;
  case WM_ACTIVATE:
    if (LOWORD(wp) == WA_INACTIVE) {
      capture = false;
      InvalidateRect(h, nullptr, TRUE);
    }
    break;
  case WM_INPUT:
    if (capture) {
      RAWINPUT r{};
      UINT size = sizeof r;
      if (GetRawInputData(HRAWINPUT(lp), RID_INPUT, &r, &size,
                          sizeof(RAWINPUTHEADER)) != UINT(-1) &&
          (r.header.dwType == RIM_TYPEKEYBOARD || r.data.mouse.usButtonFlags)) {
        raw++;
        InvalidateRect(h, nullptr, TRUE);
      }
    }
    break;
  case WM_KEYDOWN:
  case WM_KEYUP:
  case WM_SYSKEYUP:
  case WM_SYSKEYDOWN:
  case WM_LBUTTONDOWN:
  case WM_LBUTTONUP:
  case WM_RBUTTONDOWN:
  case WM_RBUTTONUP:
  case WM_MBUTTONDOWN:
  case WM_MBUTTONUP:
  case WM_XBUTTONDOWN:
  case WM_XBUTTONUP:
  case WM_MOUSEWHEEL:
  case WM_MOUSEHWHEEL:
    if (capture) {
      legacy++;
      if (GetMessageExtraInfo() == 0x4B524D50) {
        marked++;
        last = L"Last KeyRemapper message: " + std::to_wstring(msg);
        if (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN) {
          // Bit 30 indicates that the key was already down.
          if (lp & (1LL << 30))
            repeated += LOWORD(lp);
          else {
            ++firstDown;
            repeated += LOWORD(lp) - 1;
          }
        } else if (msg == WM_KEYUP || msg == WM_SYSKEYUP)
          ++released;
      } else if (msg == WM_MBUTTONDOWN || msg == WM_RBUTTONDOWN ||
                 msg == WM_XBUTTONDOWN || msg == WM_MOUSEWHEEL ||
                 msg == WM_MOUSEHWHEEL)
        ++originalMouse;
      InvalidateRect(h, nullptr, TRUE);
    }
    break;
  case WM_PAINT: {
    PAINTSTRUCT ps;
    auto dc = BeginPaint(h, &ps);
    RECT area;
    GetClientRect(h, &area);
    area.left = 22;
    area.top = 78;
    area.right -= 15;
    auto text =
        wstring(capture ? L"Listening in this window" : L"Paused") +
        L"\n\nPress a mapped button while this window is "
        L"active.\n\nWindows key / button messages: " +
        std::to_wstring(legacy) + L"\nMessages tagged by KeyRemapper: " +
        std::to_wstring(marked) + L"\nRaw button / key packets: " +
        std::to_wstring(raw) + L"\nMapped keys   Down " +
        std::to_wstring(firstDown) + L"    Repeat " +
        std::to_wstring(repeated) + L"    Up " + std::to_wstring(released) +
        L"\nUntagged middle, side, right or wheel actions: " +
        std::to_wstring(originalMouse) + L"\n" + last +
        L"\n\nCounts only. No typed text is stored. Games can behave "
        L"differently.";
    DrawTextW(dc, text.c_str(), -1, &area, DT_LEFT | DT_WORDBREAK);
    EndPaint(h, &ps);
    return 0;
  }
  case WM_DESTROY:
    PostQuitMessage(0);
    return 0;
  }
  return DefWindowProcW(h, msg, wp, lp);
}
} // namespace
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, LPWSTR, int show) {
  WNDCLASSW c{};
  c.lpfnWndProc = proc;
  c.hInstance = instance;
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
  c.lpszClassName = L"KeyRemapperTester";
  if (!RegisterClassW(&c))
    return 1;
  auto h = CreateWindowW(c.lpszClassName, L"KeyRemapper | Input tester",
                         WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, 650,
                         462, nullptr, nullptr, instance, nullptr);
  if (!h)
    return 2;
  ShowWindow(h, show);
  MSG msg;
  while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }
  return 0;
}
