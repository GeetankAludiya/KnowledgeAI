param([switch]$FromLauncher)
. "$PSScriptRoot\common.ps1"
if (!(Test-Path $State)) { Write-Host 'No managed services.'; return }
$Records = @(Get-Content -Raw $State | ConvertFrom-Json)
[array]::Reverse($Records)
foreach ($Record in $Records) {
    $Service = Get-Process -Id $Record.Id -ErrorAction SilentlyContinue
    if (!$Service) { continue }
    if (($Service.StartTime.ToUniversalTime().Ticks.ToString() -ne $Record.Ticks) -or ($Service.Path -ne $Record.Image) -or ($Record.Name -notin @('backend','frontend','ollama'))) {
        Write-Warning 'Process identity changed. Skipping.'
        continue
    }
    Stop-Process -InputObject $Service
    Write-Host "Stopped $($Record.Name)"
}
Remove-Item -LiteralPath $State
if ($FromLauncher -and (Test-Path "$Root\storage\stop.request")) { Remove-Item -LiteralPath "$Root\storage\stop.request" }
