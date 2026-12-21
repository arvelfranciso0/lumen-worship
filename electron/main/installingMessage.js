// Tells a user who opens Lumen while its update is still installing to wait, then opens it for them.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const MARKER_FILE = "update-installing.json";

// Runs outside Lumen's folder, because the installer force-closes everything started from it.
const MESSAGE_SCRIPT = `
$firstMessage = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\\LumenInstallingMessage', [ref]$firstMessage)
if (-not $firstMessage) { exit }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object System.Windows.Forms.Form -Property @{
  Text = $env:LUMEN_NAME; ClientSize = '400,96'; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'
  MaximizeBox = $false; MinimizeBox = $false; TopMost = $true; Font = New-Object System.Drawing.Font('Segoe UI', 10)
}
$form.Controls.Add((New-Object System.Windows.Forms.Label -Property @{
  Text = 'The update is still installing. Please wait.'; Location = '20,20'; Size = '360,24'
}))
$form.Controls.Add((New-Object System.Windows.Forms.ProgressBar -Property @{ Style = 'Marquee'; Location = '20,56'; Size = '360,16' }))
$script:finished = $false
$deadline = (Get-Date).AddMinutes(5)
$timer = New-Object System.Windows.Forms.Timer -Property @{ Interval = 500 }
$timer.Add_Tick({
  if ((Get-Process -Name $env:LUMEN_INSTALLER -ErrorAction SilentlyContinue) -and (Get-Date) -lt $deadline) { return }
  $timer.Stop()
  $script:finished = $true
  $form.Close()
})
$timer.Start()
[void]$form.ShowDialog()
if ($script:finished -and $env:LUMEN_REOPENS -ne '1' -and (Test-Path -LiteralPath $env:LUMEN_EXE)) { Start-Process -FilePath $env:LUMEN_EXE }
`;

function system32(...parts) {
  return path.join(process.env.SystemRoot || "C:\\Windows", "System32", ...parts);
}

function isProcessRunning(imageName) {
  const { stdout } = spawnSync(system32("tasklist.exe"), ["/FI", `IMAGENAME eq ${imageName}`, "/FO", "CSV", "/NH"], {
    encoding: "utf8", windowsHide: true, timeout: 5000,
  });
  return (stdout || "").toLowerCase().includes(imageName.toLowerCase());
}

// Records the update about to install; `reopens` is true when the installer opens Lumen itself.
function markInstalling(userDataDir, { version, installerName, reopens }) {
  try {
    fs.writeFileSync(path.join(userDataDir, MARKER_FILE), JSON.stringify({ version, installerName, reopens }));
  } catch { /* the message is a courtesy; the update goes on without it */ }
}

// The update still being installed over this older copy, or null; forgets one that's done.
function findRunningInstall(userDataDir, currentVersion, isRunning = isProcessRunning) {
  const markerPath = path.join(userDataDir, MARKER_FILE);
  let marker;
  try {
    marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
  } catch {
    return null;
  }
  const valid = typeof marker?.installerName === "string" && /^[^"\\/:*?<>|]+\.exe$/i.test(marker.installerName);
  if (valid && marker.version !== currentVersion && isRunning(marker.installerName)) return marker;
  fs.rmSync(markerPath, { force: true });
  return null;
}

// Shows the message in its own process, which outlives this one; PowerShell quits at once if it's spawned detached, so `start` launches it.
function showInstallingMessage({ installerName, reopens }, { appName, exePath }) {
  const powershell = system32("WindowsPowerShell", "v1.0", "powershell.exe");
  const command = `start "" /b "${powershell}" -NoProfile -STA -Command "& ([scriptblock]::Create($env:LUMEN_MESSAGE))"`;
  spawnSync(system32("cmd.exe"), ["/d", "/s", "/c", `"${command}"`], {
    cwd: os.tmpdir(), stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true, timeout: 5000,
    env: {
      ...process.env, LUMEN_MESSAGE: MESSAGE_SCRIPT, LUMEN_NAME: appName, LUMEN_EXE: exePath, LUMEN_REOPENS: reopens ? "1" : "0",
      LUMEN_INSTALLER: installerName.replace(/\.exe$/i, ""),
    },
  });
}

module.exports = { markInstalling, findRunningInstall, showInstallingMessage };
