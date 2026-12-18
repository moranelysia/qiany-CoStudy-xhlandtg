param([switch]$Acceptance, [string]$ElectronDir)
$ErrorActionPreference = 'Stop'
# 子进程输出是 UTF-8，控制台默认按本地代码页解码会乱码
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
. "$PSScriptRoot/invoke-selftest.ps1"
if (!$ElectronDir) { $ElectronDir = Join-Path $root 'node_modules/electron/dist' }
if (!(Test-Path "$ElectronDir/electron.exe")) { throw 'Specify -ElectronDir with a working Electron runtime' }
$logs = Join-Path $env:TEMP ('costudy-check-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $logs | Out-Null
Write-Host "Logs $logs"
$modes = @(
  '--selftest',
  '--learntest',
  '--mistaketest',
  '--pointtest',
  '--memtest',
  '--compresstest',
  '--llmtest',
  '--safetest',
  '--privacytest',
  '--datatest',
  '--uitest',
  '--smoke',
  '--wintest',
  '--mcptest',
  '--outboxtest',
  '--memsearchtest',
  '--permtest',
  '--codetest',
  '--autoanalyzetest',
  '--layertest',
  '--cleartest',
  '--hometest',
  '--plugintest',
  '--chartzoomtest',
  '--callparsetest',
  '--pluginprobe',
  '--phototest',
  '--asrtest',
  '--contexttest',
  '--routetest',
  '--leakprobe',
  '--librarytest',
  '--fadetest',
  '--studytimetest',
  '--dailytest',
  '--transitiontest'
)

$checks = @('--quiztest','--genuitest')
if ($Acceptance) { $modes = $checks } else { $modes += $checks }
$fail = 0
$started = Get-Date

foreach ($mode in $modes) {
  $out = Join-Path $logs "$mode.out"
  $t0 = Get-Date
  try {
    Invoke-CoStudySelfTest $ElectronDir $root $mode $logs
    Write-Host ("  {0,-16} PASS  {1}s" -f $mode, [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)) -ForegroundColor Green
  } catch {
    Write-Warning $_
    $fail = $fail + 1
    Write-Host ("  {0,-16} FAIL  {1}s" -f $mode, [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)) -ForegroundColor Red
  }
  # 子进程输出是 UTF-8，必须显式按 UTF-8 读，否则中文全是乱码
  Get-Content $out -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match 'result|prompt len|PERF' } | ForEach-Object { Write-Host "    $_" }
  Start-Sleep -Milliseconds 300
}

$elapsed = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
Write-Host ""
Write-Host ("  failed {0} / {1}    {2}s" -f $fail, $modes.Count, $elapsed)
if ($fail -eq 0) { exit 0 } else { exit 1 }