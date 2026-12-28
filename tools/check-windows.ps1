# Runs the real app on a real Windows desktop, with a small window standing in for Roblox, and checks
# that the overlay sits on top of it, takes only the clicks on its panels and leaves the keyboard to the game.
param([string]$Exe, [string]$Out)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null

Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.Text; using Encoder = System.Drawing.Imaging.Encoder;
public static class W {
  public struct RECT { public int L, T, R, B; }
  public struct POINT { public int X, Y; }
  public delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr Style(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public static IntPtr Find(string title, uint pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, p) => { uint o; GetWindowThreadProcessId(h, out o); var s = new StringBuilder(200); GetWindowText(h, s, 200);
      if (IsWindowVisible(h) && (pid == 0 || o == pid) && (title == null ? s.Length > 0 : s.ToString() == title)) { found = h; return false; } return true; }, IntPtr.Zero);
    return found;
  }
  /// Every window of a program, for finding out what went wrong.
  public static string All(uint pid) {
    var o = new StringBuilder();
    EnumWindows((h, p) => { uint w; GetWindowThreadProcessId(h, out w); if (w != pid) return true; var t = new StringBuilder(200); GetWindowText(h, t, 200); RECT r; GetWindowRect(h, out r);
      if (t.Length > 0) o.AppendLine(string.Format("INFO    '{0}' visible={1} at {2},{3} size {4}x{5} style={6:X}", t, IsWindowVisible(h), r.L, r.T, r.R - r.L, r.B - r.T, Style(h, -20).ToInt64())); return true; }, IntPtr.Zero);
    return o.ToString();
  }
  public static void Press(byte k) { keybd_event(k, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(60); keybd_event(k, 0, 2, UIntPtr.Zero); }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  public static void Click(int x, int y) { SetCursorPos(x, y); System.Threading.Thread.Sleep(200); mouse_event(2, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(60); mouse_event(4, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(300); }
  /// The program that would get a click at the mouse.
  public static IntPtr UnderMouse() { POINT p; GetCursorPos(out p); return GetAncestor(WindowFromPoint(p), 2); }
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  /// Windows refuses to hand over the focus unless the caller just had input.
  public static void Front(IntPtr h) { keybd_event(0x87, 0, 0, UIntPtr.Zero); keybd_event(0x87, 0, 2, UIntPtr.Zero); SetForegroundWindow(h); }
  public static void Shot(string path) {
    var b = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
    using (var m = new Bitmap(b.Width, b.Height)) { using (var g = Graphics.FromImage(m)) g.CopyFromScreen(0, 0, 0, 0, b.Size); m.Save(path, ImageFormat.Png); }
  }
  /// A small copy as text, so a picture can also be read from the log.
  public static string Small(string path) {
    using (var m = new Bitmap(path)) using (var s = new Bitmap(m, new Size(960, 960 * m.Height / m.Width))) using (var o = new System.IO.MemoryStream()) {
      var q = new EncoderParameters(1); q.Param[0] = new EncoderParameter(Encoder.Quality, 60L);
      s.Save(o, Array.Find(ImageCodecInfo.GetImageEncoders(), e => e.MimeType == "image/jpeg"), q); return Convert.ToBase64String(o.ToArray());
    }
  }
}
'@
[void][W]::SetProcessDPIAware()

$script:failed = 0
function Check([string]$name, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Host "PASS  $name $detail" } else { Write-Host "FAIL  $name $detail"; $script:failed++ }
}
function Wait-For([scriptblock]$test, [int]$seconds = 15) {
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) { if (& $test) { return $true }; Start-Sleep -Milliseconds 150 }
  return [bool](& $test)
}
function Area($h) {
  $r = New-Object W+RECT; $p = New-Object W+POINT
  [void][W]::GetClientRect($h, [ref]$r); [void][W]::ClientToScreen($h, [ref]$p)
  return "$($p.X),$($p.Y),$($r.R),$($r.B)"
}
function Place($h) { $r = New-Object W+RECT; [void][W]::GetWindowRect($h, [ref]$r); return "$($r.L),$($r.T),$($r.R - $r.L),$($r.B - $r.T)" }
$through = 0x20
# In the taskbar and Alt+Tab unless it is a tool window, and always when it is an app window.
function Listed($h) { $style = [W]::Style($h, -20).ToInt64(); return (($style -band 0x80) -eq 0) -or (($style -band 0x40000) -ne 0) }

$standIn = Join-Path (Resolve-Path $Out) 'StandInGame.exe'
Add-Type -OutputAssembly $standIn -OutputType WindowsApplication -ReferencedAssemblies System.Drawing, System.Windows.Forms @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Windows.Forms;
public class Game : Form {
  public Game() { Text = "Stand-in game"; StartPosition = FormStartPosition.Manual; ResizeRedraw = true; DoubleBuffered = true; }
  // What reached the game, for the check to read.
  static void Note(string text) { System.IO.File.AppendAllText(Application.ExecutablePath + ".log", text + "\n"); }
  protected override void OnKeyDown(KeyEventArgs e) { Note("key " + e.KeyCode); }
  protected override void OnMouseDown(MouseEventArgs e) { Note("click"); }
  protected override void OnDeactivate(EventArgs e) { Note("lost focus"); }
  protected override void OnPaint(PaintEventArgs e) {
    using (var b = new LinearGradientBrush(ClientRectangle, Color.SteelBlue, Color.DarkOliveGreen, 60f)) e.Graphics.FillRectangle(b, ClientRectangle);
  }
  [STAThread] public static void Main() { Application.Run(new Game()); }
}
'@
$game = Start-Process $standIn -PassThru
[void](Wait-For { [W]::Find('Stand-in game', $game.Id) -ne [IntPtr]::Zero })
$gameWindow = [W]::Find('Stand-in game', $game.Id)
Check 'the stand-in game is open' ($gameWindow -ne [IntPtr]::Zero)
[void][W]::MoveWindow($gameWindow, 20, 10, 980, 700, $true)

try { Write-Host "INFO  backend: $((Invoke-WebRequest -UseBasicParsing http://localhost:20049/health).Content)" } catch { Write-Host "INFO  backend does not answer: $_" }
$app = Start-Process $Exe -PassThru
Check 'the launcher opens' (Wait-For { [W]::Find('HARDPVP', $app.Id) -ne [IntPtr]::Zero } 30)
$launcher = [W]::Find('HARDPVP', $app.Id)
# Every check below uses this window, and a busy machine can take long to open it the first time.
Check 'the overlay exists' (Wait-For { [W]::Find('HARDPVP Overlay', $app.Id) -ne [IntPtr]::Zero } 60)
$overlay = [W]::Find('HARDPVP Overlay', $app.Id)
Start-Sleep 7
[W]::Shot("$Out\1-launcher.png")
Write-Host ([W]::All($app.Id))
try { Write-Host "INFO  connected apps: $((Invoke-RestMethod http://localhost:20049/v1/info).status.appPlayers)" } catch { Write-Host "INFO  backend does not answer: $_" }
Check 'the overlay is out of the way while the launcher is in front' ((Place $overlay).StartsWith('-32000')) (Place $overlay)

$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$windowed = Place $launcher
[W]::Front($launcher)
[void](Wait-For { [W]::GetForegroundWindow() -eq $launcher } 5)
[W]::Press(0x7A)
Check 'F11 makes the launcher cover the whole screen' (Wait-For { (Place $launcher) -eq "0,0,$($screen.Width),$($screen.Height)" } 5) (Place $launcher)
Start-Sleep 1
[W]::Shot("$Out\1b-full-screen.png")
[W]::Press(0x7A)
Check 'F11 again brings the window back' (Wait-For { (Place $launcher) -eq $windowed } 5) "$(Place $launcher), was $windowed"

[W]::Front($gameWindow)
Check 'the overlay covers exactly the game' (Wait-For { (Place $overlay) -eq (Area $gameWindow) }) "$(Place $overlay) over $(Area $gameWindow)"
Start-Sleep 6
[W]::Shot("$Out\2-hub.png")
Write-Host ([W]::All($app.Id))
Check 'the overlay is not in the taskbar' (-not (Listed $overlay))
Check 'clicks go through the overlay' (([W]::Style($overlay, -20).ToInt64() -band $through) -ne 0)
$middle = New-Object W+POINT; $middle.X = 500; $middle.Y = 400
Check 'the game is what the mouse hits' ([W]::GetAncestor([W]::WindowFromPoint($middle), 2) -eq $gameWindow)
Check 'the game keeps the focus' ([W]::GetForegroundWindow() -eq $gameWindow)

# Where things are in the menu, from the sizes in styles.css: one rem is 12 pixels in a game this small.
$client = (Area $gameWindow).Split(',') | ForEach-Object { [int]$_ }
$menuTop = [int](($client[3] - 534) / 2); $menuLeft = [int](($client[2] - 816) / 2)
function At([int]$x, [int]$y) { return ($client[0] + $menuLeft + $x), ($client[1] + $menuTop + $y) }
# Friends is the fifth of ten tabs. Another tab moves it: when a field takes no keyboard, look at 4-friends.png first.
$friends = At 363 508; $search = At 661 39; $beside = At -68 200
$log = "$standIn.log"
function Since([scriptblock]$do) { $from = @(Get-Content $log -ErrorAction SilentlyContinue).Count; & $do | Out-Null; Start-Sleep -Milliseconds 500; return (@(Get-Content $log -ErrorAction SilentlyContinue) | Select-Object -Skip $from) -join ', ' }

# The loading film takes 68 seconds, and up to a minute more when files are late. At its end the menu is open.
[void][W]::SetCursorPos($friends[0], $friends[1])
Check 'the menu opens by itself after the loading film' (Wait-For { [W]::UnderMouse() -eq $overlay } 150)
Start-Sleep 2
[void][W]::SetCursorPos($beside[0], $beside[1])
$got = Since { [W]::Press(0x57) }
[W]::Shot("$Out\3-menu.png")
Check 'keys reach the game while the menu is open' ($got -eq 'key W') "got: $got"
Check 'the mouse beside the menu belongs to the game' ([W]::UnderMouse() -eq $gameWindow)
[void][W]::SetCursorPos($friends[0], $friends[1])
Check 'the mouse on the menu belongs to the menu' (Wait-For { [W]::UnderMouse() -eq $overlay } 5)
$got = Since { [W]::Click($friends[0], $friends[1]); [W]::Press(0x57) }
Start-Sleep 1
[W]::Shot("$Out\4-friends.png")
Check 'a click on the menu does not take the focus or reach the game' ($got -eq 'key W') "got: $got"
[W]::Click($search[0], $search[1])
Check 'a field takes the keyboard' (Wait-For { [W]::GetForegroundWindow() -eq $overlay } 5)
$got = Since { [W]::Press(0x4B); [W]::Press(0x4B) }
Check 'what is written does not reach the game' ($got -eq '') "got: $got"
Start-Sleep 1
[W]::Shot("$Out\5-search.png")
[W]::Press(0x0D)
Check 'Enter gives the keyboard back' (Wait-For { [W]::GetForegroundWindow() -eq $gameWindow } 5)
[W]::Click($search[0], $search[1])
[void](Wait-For { [W]::GetForegroundWindow() -eq $overlay } 5)
[W]::Click($beside[0], $beside[1])
Check 'a click beside the menu goes back to the game' (Wait-For { [W]::GetForegroundWindow() -eq $gameWindow } 5)
$got = Since { [W]::Press(0x57) }
Check 'the game gets keys again' ($got -eq 'key W') "got: $got"
# Going back and forth quickly. Taking a moment of Windows wrong once left the keyboard with the menu, one time in eight.
$stuck = 0
foreach ($round in 1..40) {
  [W]::Click($search[0], $search[1])
  $took = Wait-For { [W]::GetForegroundWindow() -eq $overlay } 2
  [W]::Click($beside[0], $beside[1])
  if ($took -and (Wait-For { [W]::GetForegroundWindow() -eq $gameWindow } 2)) { continue }
  $stuck++
  [W]::Press(0x70); Start-Sleep 1; [W]::Press(0x70); Start-Sleep 1
}
Check 'the game gets the keyboard back every time' ($stuck -eq 0) "stuck $stuck of 40"
Check 'the open menu is not in the taskbar either' (-not (Listed $overlay))
Check 'the menu stays over the game' ((Place $overlay) -eq (Area $gameWindow))
[W]::Press(0x70)
Start-Sleep 1
[void][W]::SetCursorPos($friends[0], $friends[1])
Start-Sleep -Milliseconds 300
Check 'F1 closes the menu and the mouse is free everywhere' ([W]::UnderMouse() -eq $gameWindow)

# In first person Roblox holds the mouse in its middle, so the menu has to take it.
[void][W]::SetCursorPos($client[0] + [int]($client[2] / 2), $client[1] + [int]($client[3] / 2))
[W]::Press(0x70)
Check 'the menu frees a mouse that the game holds' (Wait-For { [W]::GetForegroundWindow() -eq $overlay } 5)
[W]::Press(0x70)
Check 'closing it gives the focus back' (Wait-For { [W]::GetForegroundWindow() -eq $gameWindow } 5)

[void][W]::MoveWindow($gameWindow, 60, 40, 900, 640, $true)
Check 'the overlay follows the game when it moves' (Wait-For { (Place $overlay) -eq (Area $gameWindow) }) (Place $overlay)

[W]::Front($launcher)
Check 'the overlay leaves with the game' (Wait-For { (Place $overlay).StartsWith('-32000') })
[W]::Front($gameWindow)
Start-Sleep 1
Stop-Process $game
Check 'the overlay leaves when the game closes' (Wait-For { (Place $overlay).StartsWith('-32000') })

$all = Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq $app.Id -or $_.CommandLine -match 'com.awtadlabs.hardpvp' }
Write-Host ("INFO  memory: {0:N0} MB in {1} processes" -f (($all | Measure-Object WorkingSetSize -Sum).Sum / 1MB), @($all).Count)
$before = (Get-Process -Id $all.ProcessId | Measure-Object CPU -Sum).Sum; Start-Sleep 5
$after = (Get-Process -Id $all.ProcessId | Measure-Object CPU -Sum).Sum
Write-Host ("INFO  processor while idle: {0:N1}% of one core" -f (($after - $before) / 5 * 100))
Stop-Process $app
foreach ($shot in Get-ChildItem "$Out\*.png") {
  $text = [W]::Small($shot.FullName)
  for ($i = 0; $i -lt $text.Length; $i += 4000) { Write-Host "SHOT $($shot.BaseName) $($text.Substring($i, [Math]::Min(4000, $text.Length - $i)))" }
}
Write-Host "$script:failed checks failed"
exit $script:failed
