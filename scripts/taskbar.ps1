param([string]$Mode = "")

# Mengatur taskbar Windows:
#   transparent  -> taskbar jadi transparan (diulang terus karena Windows suka mengembalikannya)
#   restore      -> kembalikan tampilan taskbar normal
#   autohide-on  -> sembunyikan otomatis
#   autohide-off -> tampilkan lagi
#   show         -> pulihkan taskbar sepenuhnya (tampil, tidak tersembunyi, warna normal)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LunarTB {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA {
    public int cbSize; public IntPtr hWnd; public uint uCallbackMessage; public uint uEdge; public RECT rc; public IntPtr lParam;
  }
  [StructLayout(LayoutKind.Sequential)] public struct AccentPolicy { public int AccentState; public int AccentFlags; public int GradientColor; public int AnimationId; }
  [StructLayout(LayoutKind.Sequential)] public struct WCAD { public int Attribute; public IntPtr Data; public int SizeOfData; }

  [DllImport("shell32.dll")] public static extern IntPtr SHAppBarMessage(uint msg, ref APPBARDATA d);
  [DllImport("user32.dll")] public static extern int SetWindowCompositionAttribute(IntPtr h, ref WCAD d);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string w);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);

  public static void ShowAll() {
    ShowWindow(FindWindow("Shell_TrayWnd", null), 5);
    IntPtr s = IntPtr.Zero;
    while ((s = FindWindowEx(IntPtr.Zero, s, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) ShowWindow(s, 5);
  }

  public static void SetAutoHide(bool on) {
    var d = new APPBARDATA();
    d.cbSize = Marshal.SizeOf(d);
    d.hWnd = FindWindow("Shell_TrayWnd", null);
    d.lParam = (IntPtr)(on ? 1 : 2);
    SHAppBarMessage(10, ref d);
  }

  static void Apply(IntPtr h, int state) {
    if (h == IntPtr.Zero) return;
    var a = new AccentPolicy();
    a.AccentState = state; a.AccentFlags = 2; a.GradientColor = 0;
    int sz = Marshal.SizeOf(a);
    IntPtr p = Marshal.AllocHGlobal(sz);
    Marshal.StructureToPtr(a, p, false);
    var d = new WCAD(); d.Attribute = 19; d.Data = p; d.SizeOfData = sz;
    SetWindowCompositionAttribute(h, ref d);
    Marshal.FreeHGlobal(p);
  }

  public static void All(int state) {
    Apply(FindWindow("Shell_TrayWnd", null), state);
    IntPtr s = IntPtr.Zero;
    while ((s = FindWindowEx(IntPtr.Zero, s, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) Apply(s, state);
  }
}
"@

switch ($Mode) {
  'autohide-on'  { [LunarTB]::SetAutoHide($true) }
  'autohide-off' { [LunarTB]::SetAutoHide($false) }
  'restore'      { [LunarTB]::All(0) }
  'show'         { [LunarTB]::ShowAll(); [LunarTB]::SetAutoHide($false); [LunarTB]::All(0) }
  'transparent'  {
    while ($true) {
      [LunarTB]::All(2)
      Start-Sleep -Milliseconds 250
    }
  }
}
