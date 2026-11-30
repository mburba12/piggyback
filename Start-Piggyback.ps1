# Starts Piggyback locally. First run installs dependencies and creates demo data.
#   .\Start-Piggyback.ps1            start (keeps existing data)
#   .\Start-Piggyback.ps1 -Reset     wipe the local demo database and re-seed
param([switch]$Reset)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies (first run)..." -ForegroundColor Cyan
  npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
}
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
npx prisma generate | Out-Null
if ($Reset -or -not (Test-Path "prisma\dev.db")) {
  Write-Host "Creating demo data..." -ForegroundColor Cyan
  npm run db:setup
  if ($LASTEXITCODE -ne 0) { throw "database setup failed" }
}

# The adapter with a default gateway is the real Wi-Fi/Ethernet one (skips WSL/Hyper-V adapters).
$lan = (Get-NetIPConfiguration -ErrorAction SilentlyContinue |
  Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } |
  Select-Object -First 1).IPv4Address.IPAddress

Write-Host ""
Write-Host "Piggyback is starting..." -ForegroundColor Green
Write-Host "  On this PC:     http://localhost:3400"
if ($lan) { Write-Host "  On your phone:  http://${lan}:3400   (same Wi-Fi; allow Node through Windows Firewall if asked)" }
Write-Host "  Demo logins (password piggyback123): ava@olivet.edu, jordan@olivet.edu, admin@piggyback.test"
Write-Host ""
npm run dev
