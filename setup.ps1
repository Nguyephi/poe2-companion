# One-time setup: install, test, git init, commit, create private GitHub repo.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File setup.ps1
$ErrorActionPreference = "Stop"

function Step($msg) { Write-Host "`n== $msg ==" -ForegroundColor Cyan }

Step "Checking pnpm"
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { npm install -g pnpm }

Step "Installing dependencies"
pnpm install

Step "Running tests"
pnpm test

Step "Initializing git"
if (-not (Test-Path ".git")) { git init -b main }
git add .
git commit -m "chore: initial scaffold"

Step "GitHub sign-in (a browser window will open)"
gh auth status 2>$null
if ($LASTEXITCODE -ne 0) { gh auth login --web --git-protocol https }

Step "Creating private repo and pushing"
gh repo create poe2-companion --private --source=. --push

Write-Host "`nDone. Tell Claude the repo is up." -ForegroundColor Green
