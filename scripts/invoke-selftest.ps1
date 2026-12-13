function Invoke-CoStudySelfTest {
  param($ElectronDir, $Root, $Mode, $LogDir)
  $sandbox = Join-Path ([IO.Path]::GetTempPath()) ('costudy-test-' + [guid]::NewGuid())
  New-Item -ItemType Directory -Path $sandbox | Out-Null
  $settings = @{
    ELECTRON_RUN_AS_NODE=$null
    NODE_OPTIONS=$null
    COSTUDY_CONFIG_FILE="$sandbox/costudy.config.json"
    COSTUDY_DATA_DIR="$sandbox/data"
    COSTUDY_CARD_FILE="$sandbox/data/cards/active.card.json"
    COSTUDY_WORKSPACE_ROOT="$sandbox/workspace"
    COSTUDY_CACHE_DIR="$sandbox/cache"
    COSTUDY_LEARNING_DIR="$sandbox/learning"
    COSTUDY_DIAG_FILE="$sandbox/diag.log"
  }
  $p = $null
  $previous = @{}
  try {
    foreach ($key in $settings.Keys) {
      $previous[$key] = [Environment]::GetEnvironmentVariable($key)
      if ($null -eq $settings[$key]) { Remove-Item "Env:$key" -ErrorAction SilentlyContinue }
      else { [Environment]::SetEnvironmentVariable($key,$settings[$key]) }
    }
    $argsList = @(('"'+$Root+'"'), $Mode, ('--user-data-dir="'+$sandbox+'/profile"'))
    $p = Start-Process -FilePath (Join-Path $ElectronDir 'electron.exe') -ArgumentList $argsList -WorkingDirectory $Root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $LogDir "$Mode.out") -RedirectStandardError (Join-Path $LogDir "$Mode.err")
    if (!$p.WaitForExit(120000)) {
      if ($PSVersionTable.PSVersion.Major -ge 7) { $p.Kill($true) } else { $p.Kill() }
      throw "$Mode timed out"
    }
    $p.WaitForExit()
    $marker = switch ($Mode) {
      '--quiztest' { '[QUIZTEST] {"answerHidden":true' }
      '--genuitest' { '[GENUITEST] PASS studio layout' }
    }
    if ($marker -and !(Select-String -LiteralPath (Join-Path $LogDir "$Mode.out") -SimpleMatch $marker -Quiet)) {
      throw "Missing completion marker for $Mode in $LogDir"
    }
    if ($p.ExitCode -ne 0) { throw "$Mode failed (exit $($p.ExitCode)), see $LogDir" }
  } finally {
    foreach ($key in $previous.Keys) {
      if ($null -eq $previous[$key]) { Remove-Item "Env:$key" -ErrorAction SilentlyContinue }
      else { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
    }
    if ($p) { $p.Dispose() }
  }
}
