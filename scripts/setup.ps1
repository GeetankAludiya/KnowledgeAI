param([switch]$SkipModels)
. "$PSScriptRoot\common.ps1"
foreach ($Tool in @('uv.exe','node.exe','npm.cmd','ollama.exe')) {
    if (!(Get-Command $Tool -ErrorAction SilentlyContinue)) { throw "Missing $Tool. See docs\installation.md for official installers." }
}
if (!(Test-Path .env)) { Copy-Item .env.example .env }
& uv sync --frozen --inexact --python 3.12
if ($LASTEXITCODE -ne 0) { throw 'Python setup failed' }
Push-Location frontend
try {
    & npm.cmd ci --no-fund --prefer-offline --maxsockets=5
    if ($LASTEXITCODE -ne 0) { throw 'Frontend installation failed' }
} finally { Pop-Location }
if (!$SkipModels) { & "$PSScriptRoot\setup_models.ps1" }
Write-Host 'Ready. Run .\scripts\start.ps1.'
