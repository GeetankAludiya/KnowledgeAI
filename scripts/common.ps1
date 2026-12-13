$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $Root
$env:Path = "$Root\storage\tools\node;$Root\storage\tools\gh\bin;$Root\.venv\Scripts;$env:Path"
$env:UV_CACHE_DIR = "$Root\storage\uv"
$env:npm_config_cache = "$Root\storage\npm"
$env:PYTHONUTF8 = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:OLLAMA_NO_CLOUD = '1'
$Python = Join-Path $Root '.venv\Scripts\python.exe'
$State = Join-Path $Root 'storage\processes.json'
New-Item -ItemType Directory -Force -Path "$Root\storage","$Root\logs" | Out-Null
function Read-LocalSetting([string]$Key,[string]$Default) {
    $Value = [Environment]::GetEnvironmentVariable($Key)
    if (-not $Value -and (Test-Path .env)) {
        $Line = Get-Content .env | Where-Object { $_ -match "^$Key=" } | Select-Object -First 1
        if ($Line) { $Value = ($Line -split '=',2)[1].Trim().Trim('"').Trim("'") }
    }
    if ($Value) { return $Value }
    return $Default
}
function Test-LocalEndpoint([string]$Url) {
    try { $null = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 3; return $true } catch { return $false }
}
function Start-LocalService([string]$Name,[string]$Exe,[string[]]$Arguments,[string]$Folder,[string]$Health) {
    if (Test-LocalEndpoint $Health) { Write-Host "$Name already available. Leaving that process unmanaged."; return }
    $Service = Start-Process -WindowStyle Hidden -FilePath $Exe -ArgumentList $Arguments -WorkingDirectory $Folder -PassThru -RedirectStandardOutput "$Root\logs\$Name.out.log" -RedirectStandardError "$Root\logs\$Name.err.log"
    $Records = @()
    if (Test-Path $State) { $Records = @(Get-Content -Raw $State | ConvertFrom-Json) }
    $Records += [pscustomobject]@{Name=$Name; Id=$Service.Id; Ticks=$Service.StartTime.ToUniversalTime().Ticks.ToString(); Image=$Service.Path}
    ConvertTo-Json -InputObject $Records | Set-Content -Encoding UTF8 -LiteralPath $State
    for ($i=0;$i -lt 45;$i++) {
        if ($Service.HasExited) { throw "$Name exited. See logs\$Name.err.log" }
        if (Test-LocalEndpoint $Health) { return }
        Start-Sleep -Seconds 1
    }
    throw "$Name did not become ready. Inspect logs\$Name.err.log and port availability."
}
function Connect-LocalOllama {
    $env:OLLAMA_BASE_URL = Read-LocalSetting 'OLLAMA_BASE_URL' 'http://127.0.0.1:11434'
    $env:OLLAMA_BASE_URL = $env:OLLAMA_BASE_URL.TrimEnd('/')
    if ($env:OLLAMA_BASE_URL -notmatch '^http://(127\.0\.0\.1|localhost):\d+$') { throw 'Use a local Ollama URL in .env for Windows startup.' }
    $env:OLLAMA_HOST = $env:OLLAMA_BASE_URL
    $Local = Test-Path "$Root\storage\models\manifests"
    if ($Local) {
        $env:OLLAMA_MODELS = "$Root\storage\models"
        if (Test-LocalEndpoint "$env:OLLAMA_BASE_URL/api/tags") {
            $Names = @((Invoke-RestMethod "$env:OLLAMA_BASE_URL/api/tags").models.name)
            if ($Names -notcontains (Read-LocalSetting 'OLLAMA_MODEL' 'qwen3:1.7b')) {
                $env:OLLAMA_HOST = 'http://127.0.0.1:11435'
                $env:OLLAMA_BASE_URL = $env:OLLAMA_HOST
            }
        }
    }
    Start-LocalService 'ollama' (Get-Command ollama.exe).Source @('serve') $Root "$env:OLLAMA_BASE_URL/api/tags"
}
