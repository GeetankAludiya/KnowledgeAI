param([int]$Count=6,[switch]$Generate)
. "$PSScriptRoot\common.ps1"
$Options = @('scripts/benchmark.py','--count',$Count)
if ($Generate) { $Options += '--generate' }
& $Python @Options
if ($LASTEXITCODE -ne 0) { throw 'Benchmark failed' }
