[CmdletBinding()]
param(
    [string]$ElectronDir,
    [string]$Makensis = 'makensis.exe',
    [string]$OutputDir,
    [string]$ReleaseTag,
    [switch]$LocalBuild
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if (!$ElectronDir) { $ElectronDir = Join-Path $repoRoot 'node_modules/electron/dist' }
$ElectronDir = (Resolve-Path -LiteralPath $ElectronDir).Path

$manifest = Get-Content -LiteralPath (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json
$version = $manifest.version
$previousRevision = $env:COSTUDY_BUILD_REVISION
if ($ReleaseTag -and $LocalBuild) { throw 'A local build cannot be a release' }
$verified = $LocalBuild -or $ReleaseTag
if ($verified) {
    if ($ReleaseTag -and $ReleaseTag -cne "v$version") { throw "Release tag must be v$version" }
    $revision = git -C $repoRoot rev-parse --verify HEAD
    if ($LASTEXITCODE -ne 0 -or $revision -notmatch '^[a-f0-9]{40}$') { throw 'Missing Git revision' }
    if ($ReleaseTag) {
        $tagCommit = git -C $repoRoot rev-parse --verify "refs/tags/$ReleaseTag^{commit}"
        if ($LASTEXITCODE -ne 0 -or $tagCommit -ne $revision) { throw 'Release tag does not match HEAD' }
    }
    $dirty = git -C $repoRoot status --porcelain
    if ($LASTEXITCODE -ne 0 -or $dirty) { throw 'Official builds require a clean checkout' }
}
$expectedRuntime = (Get-Content (Join-Path $repoRoot 'node_modules/electron/package.json') -Raw | ConvertFrom-Json).version
$runtimeVersion = (Get-Item -LiteralPath (Join-Path $ElectronDir 'electron.exe')).VersionInfo.ProductVersion
if ($runtimeVersion -ne $expectedRuntime) {
    throw "Electron 版本不符，项目需要 $expectedRuntime，提供的是 $runtimeVersion"
}

if (!$OutputDir) { $OutputDir = Join-Path $repoRoot 'dist/windows' }
if ($LocalBuild) { $OutputDir = Join-Path $OutputDir 'local' }
$versionDir = (New-Item -ItemType Directory -Path (Join-Path $OutputDir "v$version") -Force).FullName
$installer = Join-Path $versionDir 'CoStudy-Desktop-Setup.exe'
$tempRoot = (Resolve-Path ([IO.Path]::GetTempPath())).Path
$stageName = 'costudy-install-' + [guid]::NewGuid().ToString('N')
$payload = Join-Path $tempRoot $stageName

Push-Location -LiteralPath $repoRoot
try {
    $env:COSTUDY_BUILD_REVISION = if ($verified) { $revision } else { $null }
    if ($verified) {
        & pnpm run typecheck
        if ($LASTEXITCODE -ne 0) { throw 'Typecheck failed' }
    }
    & pnpm run build
    if ($LASTEXITCODE -ne 0) { throw 'CoStudy 构建失败' }

    if ($verified) {
        # Check shipped renderer assets too: CSS-hidden controls still exist in the DOM.
        $retired = @('data-hm-results','data-ov-report','data-wrap-report','data-sp-report','data-sp-view-report','learnReportOpen','data-mode-toggle','data-mode-choice','data-mode-slot','工作模式','data-toggle-drawer','data-learn-plan','data-learn-tools','data-golearn','.rail-foot','.footer-bar','.pf-entry','.pol-entry','.m3-entry','.cv-entry','模板起步','填一张卡','>忆<')
        foreach ($asset in Get-ChildItem -Path 'out/renderer/assets/*' -Include '*.js','*.css' -File) {
            $content = [IO.File]::ReadAllText($asset.FullName)
            foreach ($selector in $retired) {
                if ($content.Contains($selector)) { throw "Retired control $selector in $($asset.Name)" }
            }
        }
        if ($env:ELECTRON_RUN_AS_NODE) { throw "Disable ELECTRON_RUN_AS_NODE before release tests" }
        . "$PSScriptRoot/../invoke-selftest.ps1"
        foreach ($mode in @('--quiztest','--genuitest')) {
            Invoke-CoStudySelfTest $ElectronDir $repoRoot $mode $versionDir
        }
        $dirty = git status --porcelain
        if ($LASTEXITCODE -ne 0 -or $dirty -or (git rev-parse HEAD) -ne $revision) { throw 'Sources changed during build' }
    }
    $appDir = Join-Path $payload 'app'
    $dependencyDir = Join-Path $appDir 'node_modules'
    New-Item -ItemType Directory -Path $dependencyDir -Force | Out-Null
    Copy-Item -LiteralPath $ElectronDir -Destination (Join-Path $payload 'electron') -Recurse
    Copy-Item -LiteralPath 'out', 'templates', 'package.json' -Destination $appDir -Recurse
    New-Item -ItemType Directory -Path (Join-Path $appDir 'resources') | Out-Null
    Copy-Item -LiteralPath 'resources/costudy.ico' -Destination (Join-Path $appDir 'resources')

    $mcpDir = Join-Path $appDir 'scripts'
    New-Item -ItemType Directory -Path $mcpDir | Out-Null
    Get-ChildItem -LiteralPath 'scripts' -Filter 'mcp-*-server.mjs' -File |
        Copy-Item -Destination $mcpDir
    Copy-Item -LiteralPath 'scripts/lib' -Destination $mcpDir -Recurse
    foreach ($dependency in @('adm-zip', 'ws')) {
        $manifestPath = & node -p "require.resolve('$dependency/package.json')"
        if ($LASTEXITCODE -ne 0) { throw "找不到运行依赖 $dependency" }
        Copy-Item -LiteralPath (Split-Path -Parent $manifestPath) -Destination (Join-Path $dependencyDir $dependency) -Recurse
    }

    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'launch.cmd') -Destination (Join-Path $payload '启动.cmd')
    @"
伴学 CoStudy $version · Windows 桌面版

启动：双击桌面快捷方式，或双击本目录里的「启动.cmd」。
升级：先退出正在运行的 CoStudy，然后把新版安装到原路径。
程序和 MCP 工具：app\out 和 app\scripts
会话、角色卡及设置：app\记忆（或已有配置指向的数据目录）
学习资料：学习
代码工作区：工作区（已选过的工作区或旧版已有工作区会继续使用）
"@ | Set-Content -LiteralPath (Join-Path $payload '使用说明.txt') -Encoding utf8

    if ($verified) {
        $staged = Get-Content (Join-Path $appDir 'package.json') -Raw | ConvertFrom-Json
        if ($staged.version -ne $version) { throw 'Staged package version mismatch' }
        $revision | Set-Content (Join-Path $appDir 'revision.txt') -Encoding ascii
    }
    $options = @()
    if ($LocalBuild) { $options += '/DLOCAL_BUILD' }
    & $Makensis @options /V2 /INPUTCHARSET UTF8 "/DAPP_VERSION=$version" "/DPAYLOAD=$payload" "/DSETUP_EXE=$installer" (Join-Path $PSScriptRoot 'CoStudy.nsi')
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $installer -PathType Leaf)) { throw 'Windows 安装包编译失败' }
    $file = Get-Item -LiteralPath $installer
    if ($file.VersionInfo.FileVersion -ne $version) { throw 'Installer version mismatch' }
    if ($ReleaseTag) {
        [ordered]@{ tag = $ReleaseTag; commit = $revision; version = $version; sha256 = (Get-FileHash $installer).Hash } |
            ConvertTo-Json | Set-Content (Join-Path $versionDir 'release.json') -Encoding ascii
    }
    $file
} finally {
    $env:COSTUDY_BUILD_REVISION = $previousRevision
    Pop-Location
    if (Test-Path -LiteralPath $payload -PathType Container) {
        $resolvedStage = (Resolve-Path -LiteralPath $payload).Path
        if ($resolvedStage -eq [IO.Path]::GetFullPath($payload) -and (Split-Path -Leaf $resolvedStage) -eq $stageName) {
            Remove-Item -LiteralPath $resolvedStage -Recurse -Force
        }
    }
}
