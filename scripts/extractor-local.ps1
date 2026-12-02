# Start the extractor service on 127.0.0.1:8001 for local development.
# Reads GEMINI_API_KEY, ANTHROPIC_API_KEY and EXTRACTOR_* from frontend/.env.local so the
# web app and the service share one EXTRACTOR_API_KEY. Prints no values.
# Run from the repo root:  powershell -File scripts/extractor-local.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root "frontend/.env.local"
if (-not (Test-Path $envFile)) { throw "frontend/.env.local not found" }

$wanted = '^(GEMINI_API_KEY|ANTHROPIC_API_KEY|EXTRACTOR_[A-Z_]+)$'
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
  $name, $value = $line -split '=', 2
  $name = $name.Trim()
  if ($name -match $wanted -and $name -ne 'EXTRACTOR_URL') {
    Set-Item -Path "env:$name" -Value $value.Trim().Trim('"')
  }
}
if (-not $env:EXTRACTOR_API_KEY) { throw "EXTRACTOR_API_KEY is not set in frontend/.env.local" }

Set-Location $root
python -m uvicorn services.extractor.api:app --host 127.0.0.1 --port 8001
