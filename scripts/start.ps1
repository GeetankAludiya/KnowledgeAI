param([switch]$WaitForStop)
. "$PSScriptRoot\common.ps1"
if (!(Test-Path $Python) -or !(Test-Path frontend\node_modules\vite\bin\vite.js)) { throw 'Run .\scripts\setup.ps1 first.' }
if (!(Get-Command node.exe -ErrorAction SilentlyContinue) -or !(Get-Command ollama.exe -ErrorAction SilentlyContinue)) { throw 'Install Node 24 LTS and Ollama, then run setup.ps1.' }
& $Python -c "import fastapi, uvicorn, langgraph, langchain_ollama, numpy, openpyxl, multipart"
if ($LASTEXITCODE -ne 0) { throw 'Python packages missing. Run .\scripts\setup.ps1.' }
Connect-LocalOllama
$Names = @((Invoke-RestMethod "$env:OLLAMA_BASE_URL/api/tags").models.name)
foreach ($Model in @((Read-LocalSetting 'OLLAMA_MODEL' 'qwen3:1.7b'), (Read-LocalSetting 'OLLAMA_EMBEDDING_MODEL' 'nomic-embed-text'))) {
    if (($Names -notcontains $Model) -and ($Names -notcontains ($Model + ':latest'))) { Write-Warning "$Model missing. Run .\scripts\setup_models.ps1." }
}
Start-LocalService 'backend' $Python @('main.py') $Root 'http://127.0.0.1:8000/api/health'
Start-LocalService 'frontend' (Get-Command node.exe).Source @('node_modules/vite/bin/vite.js') "$Root\frontend" 'http://127.0.0.1:5173'
Write-Host 'KnowledgeAI  http://127.0.0.1:5173'
Write-Host 'Backend      http://127.0.0.1:8000/api/health'
Write-Host 'Swagger      http://127.0.0.1:8000/docs'
if ($WaitForStop) {
    try { while ((Test-Path $State) -and !(Test-Path "$Root\storage\stop.request")) { Start-Sleep -Seconds 2 } }
    finally { & "$PSScriptRoot\stop.ps1" -FromLauncher }
}
