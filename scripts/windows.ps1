param([int]$SelfPid = 0)

# Proses latar yang dipakai dock untuk menggantikan taskbar Windows:
# - mengirim daftar jendela yang terbuka (JSON, satu baris) setiap ~0,8 detik
# - menerima perintah lewat stdin:
#     activate <hwnd>      pindah ke jendela itu (atau minimize kalau sudah aktif)
#     close <hwnd>         tutup jendela
#     keys <vk> [vk ...]   tekan kombinasi tombol (misal 91 = tombol Windows)
#     hidetaskbar 1|0      sembunyikan / tampilkan taskbar asli
#     appbar <hwnd> <l> <t> <r> <b>   sediakan ruang di bawah layar untuk dock
#     appbar-remove
#     wallpaper <hwnd>     taruh jendela wallpaper di belakang ikon desktop
#     wallpaper-off        lepas wallpaper dan gambar ulang wallpaper Windows
# - mengirim {"click":[x,y]} saat desktop kosong diklik (untuk efek di wallpaper)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class LunarWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder s, ref int size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr res);
  [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr child, IntPtr parent);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SystemParametersInfo(uint a, uint p, StringBuilder s, uint f);
  [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA {
    public int cbSize; public IntPtr hWnd; public uint uCallbackMessage; public uint uEdge; public RECT rc; public IntPtr lParam;
  }
  [DllImport("shell32.dll")] static extern IntPtr SHAppBarMessage(uint msg, ref APPBARDATA d);

  static string Esc(string s) {
    var sb = new StringBuilder();
    foreach (char c in s) {
      if (c == '"' || c == '\\') { sb.Append('\\'); sb.Append(c); }
      else if (c < 32) sb.Append(' ');
      else sb.Append(c);
    }
    return sb.ToString();
  }

  static Dictionary<uint, string> pathCache = new Dictionary<uint, string>();
  static string ProcPath(uint pid) {
    string p;
    if (pathCache.TryGetValue(pid, out p)) return p;
    p = "";
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h != IntPtr.Zero) {
      var sb = new StringBuilder(1024); int size = sb.Capacity;
      if (QueryFullProcessImageName(h, 0, sb, ref size)) p = sb.ToString();
      CloseHandle(h);
    }
    if (pathCache.Count > 500) pathCache.Clear();
    pathCache[pid] = p;
    return p;
  }

  public static string List(int selfPid) {
    var items = new List<string>();
    IntPtr fg = GetForegroundWindow();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      if (GetWindow(h, 4) != IntPtr.Zero) return true;              // punya owner (dialog kecil)
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0 && (ex & 0x40000) == 0) return true;     // tool window
      int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;                                // jendela tersembunyi (UWP dll)
      int len = GetWindowTextLength(h);
      if (len == 0) return true;
      var cls = new StringBuilder(256); GetClassName(h, cls, 256);
      string c = cls.ToString();
      if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd") return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == (uint)selfPid) return true;
      var t = new StringBuilder(len + 1); GetWindowText(h, t, len + 1);
      bool cov = false;
      if (!IsIconic(h)) {
        RECT wr; GetWindowRect(h, out wr);
        cov = IsZoomed(h) || (wr.l <= 0 && wr.t <= 0 && wr.r >= GetSystemMetrics(0) && wr.b >= GetSystemMetrics(1));
      }
      items.Add("{\"h\":\"" + h.ToInt64() + "\",\"t\":\"" + Esc(t.ToString()) + "\",\"p\":\"" + Esc(ProcPath(pid)) +
        "\",\"fg\":" + (h == fg ? "true" : "false") + ",\"min\":" + (IsIconic(h) ? "true" : "false") +
        ",\"cov\":" + (cov ? "true" : "false") + "}");
      return true;
    }, IntPtr.Zero);
    return "{\"windows\":[" + string.Join(",", items) + "]}";
  }

  public static void Activate(IntPtr h) {
    if (h == GetForegroundWindow() && !IsIconic(h)) { ShowWindow(h, 6); return; }   // sudah aktif -> minimize
    if (IsIconic(h)) ShowWindow(h, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);   // trik tombol Alt supaya Windows mengizinkan pindah jendela
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h);
  }

  public static void Keys(byte[] vks) {
    foreach (var k in vks) keybd_event(k, 0, 0, UIntPtr.Zero);
    for (int i = vks.Length - 1; i >= 0; i--) keybd_event(vks[i], 0, 2, UIntPtr.Zero);
  }

  public static void SetAutoHide(bool on) {
    var d = new APPBARDATA(); d.cbSize = Marshal.SizeOf(d);
    d.hWnd = FindWindow("Shell_TrayWnd", null);
    d.lParam = (IntPtr)(on ? 1 : 2);
    SHAppBarMessage(10, ref d);
  }

  public static void ShowTaskbars(bool show) {
    int cmd = show ? 5 : 0;
    IntPtr t = FindWindow("Shell_TrayWnd", null);
    if (t != IntPtr.Zero && IsWindowVisible(t) != show) ShowWindow(t, cmd);
    IntPtr s = IntPtr.Zero;
    while ((s = FindWindowEx(IntPtr.Zero, s, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) {
      if (IsWindowVisible(s) != show) ShowWindow(s, cmd);
    }
  }

  static APPBARDATA bar;
  static bool barOn = false;
  public static void AppBar(IntPtr h, int l, int t, int r, int b) {
    if (barOn) AppBarRemove();
    bar = new APPBARDATA(); bar.cbSize = Marshal.SizeOf(bar); bar.hWnd = h; bar.uCallbackMessage = 0x8000 + 77;
    SHAppBarMessage(0, ref bar);                // ABM_NEW
    bar.uEdge = 3;                              // ABE_BOTTOM
    bar.rc.l = l; bar.rc.t = t; bar.rc.r = r; bar.rc.b = b;
    SHAppBarMessage(2, ref bar);                // ABM_QUERYPOS
    bar.rc.t = bar.rc.b - (b - t);
    SHAppBarMessage(3, ref bar);                // ABM_SETPOS
    barOn = true;
  }
  // ----- Wallpaper di belakang ikon desktop -----
  static IntPtr wallH = IntPtr.Zero, wallParent = IntPtr.Zero;
  static RECT wallRect;

  public static void Embed(IntPtr h) {
    if (!IsWindow(h)) return;
    IntPtr progman = FindWindow("Progman", null);
    if (progman == IntPtr.Zero) return;
    IntPtr res;
    // Minta Explorer membuat lapisan WorkerW di belakang ikon desktop
    SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out res);
    SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out res);
    IntPtr worker = IntPtr.Zero;
    EnumWindows((top, l) => {
      if (FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
        worker = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
      return true;
    }, IntPtr.Zero);
    if (worker == IntPtr.Zero) worker = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);  // Windows 11 24H2
    if (worker == IntPtr.Zero) worker = progman;
    if (wallH != h) GetWindowRect(h, out wallRect);
    SetParent(h, worker);
    var p = new POINT(); p.x = wallRect.l; p.y = wallRect.t;
    ScreenToClient(worker, ref p);
    SetWindowPos(h, new IntPtr(1), p.x, p.y, wallRect.r - wallRect.l, wallRect.b - wallRect.t, 0x0010 | 0x0040);
    wallH = h; wallParent = worker;
  }

  // Pasang ulang kalau Explorer sempat menyusun ulang desktop
  public static void KeepWallpaper() {
    if (wallH == IntPtr.Zero) return;
    if (!IsWindow(wallH)) { wallH = IntPtr.Zero; return; }
    if (!IsWindow(wallParent) || GetParent(wallH) != wallParent) Embed(wallH);
  }

  public static void Unembed() {
    if (wallH == IntPtr.Zero) return;
    wallH = IntPtr.Zero;
    // Gambar ulang wallpaper Windows supaya desktop tidak hitam
    var sb = new StringBuilder(520);
    if (SystemParametersInfo(0x73, 520, sb, 0)) SystemParametersInfo(0x14, 0, sb, 0x2);
  }

  static bool wasDown = false;
  public static string PollClick() {
    if (wallH == IntPtr.Zero) return null;
    bool down = (GetAsyncKeyState(0x01) & 0x8001) != 0;
    string r = null;
    if (down && !wasDown) {
      POINT p; GetCursorPos(out p);
      IntPtr w = WindowFromPoint(p);
      IntPtr root = GetAncestor(w, 2);
      var c = new StringBuilder(64); GetClassName(root, c, 64);
      string cn = c.ToString();
      if (cn == "Progman" || cn == "WorkerW" || root == wallH || w == wallH)
        r = "{\"click\":[" + p.x + "," + p.y + "]}";
    }
    wasDown = (GetAsyncKeyState(0x01) & 0x8000) != 0;
    return r;
  }

  public static void AppBarRemove() {
    if (!barOn) return;
    SHAppBarMessage(1, ref bar);                // ABM_REMOVE
    barOn = false;
  }
}
"@

$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
$hideTaskbar = $false
$i = 0

while ($true) {
  # Perintah dari aplikasi
  while ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) {               # aplikasi utama tertutup
      [LunarWin]::AppBarRemove()
      [LunarWin]::Unembed()
      if ($hideTaskbar) { [LunarWin]::ShowTaskbars($true); [LunarWin]::SetAutoHide($false) }
      exit 0
    }
    $parts = $line.Trim() -split '\s+'
    try {
      switch ($parts[0]) {
        'activate' { [LunarWin]::Activate([IntPtr][long]$parts[1]) }
        'close'    { [void][LunarWin]::PostMessage([IntPtr][long]$parts[1], 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) }
        'keys'     { [LunarWin]::Keys([byte[]]($parts[1..($parts.Length - 1)] | ForEach-Object { [byte]$_ })) }
        'hidetaskbar' {
          $hideTaskbar = ($parts[1] -eq '1')
          [LunarWin]::SetAutoHide($hideTaskbar)
          [LunarWin]::ShowTaskbars(-not $hideTaskbar)
        }
        'appbar'   { [LunarWin]::AppBar([IntPtr][long]$parts[1], [int]$parts[2], [int]$parts[3], [int]$parts[4], [int]$parts[5]) }
        'appbar-remove' { [LunarWin]::AppBarRemove() }
        'wallpaper'     { [LunarWin]::Embed([IntPtr][long]$parts[1]) }
        'wallpaper-off' { [LunarWin]::Unembed() }
      }
    } catch { }
    $pending = $stdin.ReadLineAsync()
  }

  # Klik di desktop kosong (dicek setiap 30 ms)
  $click = [LunarWin]::PollClick()
  if ($null -ne $click) { [Console]::Out.WriteLine($click); [Console]::Out.Flush() }

  # Daftar jendela setiap ~0,8 detik, jaga taskbar tetap tersembunyi, dan jaga posisi wallpaper
  if ($i % 27 -eq 0) {
    try {
      [Console]::Out.WriteLine([LunarWin]::List($SelfPid))
      [Console]::Out.Flush()
    } catch { }
    if ($hideTaskbar) { [LunarWin]::ShowTaskbars($false) }
    [LunarWin]::KeepWallpaper()
  }
  $i++
  Start-Sleep -Milliseconds 30
}
