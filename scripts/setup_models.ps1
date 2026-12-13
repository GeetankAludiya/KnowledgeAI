. "$PSScriptRoot\common.ps1"
Connect-LocalOllama
foreach ($Model in @((Read-LocalSetting 'OLLAMA_EMBEDDING_MODEL' 'nomic-embed-text'),(Read-LocalSetting 'OLLAMA_MODEL' 'qwen3:1.7b'))) {
    $Names = @((Invoke-RestMethod "$env:OLLAMA_BASE_URL/api/tags").models.name)
    if (($Names -notcontains $Model) -and ($Names -notcontains ($Model + ':latest'))) {
        & ollama.exe pull $Model
        if ($LASTEXITCODE -ne 0) { throw "Could not download $Model" }
    }
}
& ollama.exe list
