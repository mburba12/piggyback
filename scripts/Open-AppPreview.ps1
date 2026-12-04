<#
.SYNOPSIS
  Opens Piggyback in a phone-sized app window that the site treats as the store app
  (welcome screen with Log in, no marketing homepage). Push notifications only work on a real phone.

.EXAMPLE
  .\scripts\Open-AppPreview.ps1                 # live site
  .\scripts\Open-AppPreview.ps1 -Local          # local dev server (http://localhost:3400)
  .\scripts\Open-AppPreview.ps1 -Url https://piggyback-jmsz.vercel.app   # e.g. when school Wi-Fi blocks the domain
  .\scripts\Open-AppPreview.ps1 -Android        # Android phone shape and user agent instead of iPhone
#>
param(
  [string]$Url = "https://piggybackdeliveryapp.com",
  [switch]$Local,
  [switch]$Android
)

if ($Local) { $Url = "http://localhost:3400" }
$Url = $Url.TrimEnd("/")

$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Error "Microsoft Edge or Google Chrome is needed."; exit 1 }

# Same marker the real app adds (capacitor.config.ts appendUserAgent), on a phone user agent.
if ($Android) {
  $ua = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 PiggybackApp"
  $w = 412; $h = 915
} else {
  $ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PiggybackApp"
  $w = 390; $h = 844
}

# Its own profile, so the app's sign-in stays separate from your normal browser.
$profile = Join-Path $env:LOCALAPPDATA "Piggyback\AppPreview"
New-Item -ItemType Directory -Force $profile | Out-Null

Start-Process $edge -ArgumentList @(
  "--app=$Url/welcome",
  "--user-data-dir=`"$profile`"",
  "--user-agent=`"$ua`"",
  "--window-size=$w,$($h + 40)",
  "--no-first-run",
  "--no-default-browser-check"
)
Write-Host "Opened the Piggyback app preview at $Url/welcome"
