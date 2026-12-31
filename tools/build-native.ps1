param(
    [string]$DevEcoHome = 'D:\DevEco Studio',
    [string]$BuildRoot = 'D:\HarmonyProjects\banri-tuantuan',
    [switch]$SimulatorDemo
)
$ErrorActionPreference = 'Stop'
$source = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\harmony'))
$demoRoot = 'D:\HarmonyProjects\banri-simulator-demo'
if ($SimulatorDemo) {
    if ($PSBoundParameters.ContainsKey('BuildRoot')) { throw 'SimulatorDemo uses its own isolated build directory.' }
    $BuildRoot = $demoRoot
}
$destination = [IO.Path]::GetFullPath($BuildRoot)
if (!$SimulatorDemo -and $destination.TrimEnd('\') -eq $demoRoot) { throw 'BuildRoot reserved for SimulatorDemo.' }
if ($destination -match '[^\x00-\x7F]' -or $destination -eq $source) {
    throw 'BuildRoot must be a separate ASCII-only path.'
}
$node = Join-Path $DevEcoHome 'tools\node\node.exe'
$hvigor = Join-Path $DevEcoHome 'tools\hvigor\bin\hvigorw.js'
if (!(Test-Path -LiteralPath $node) -or !(Test-Path -LiteralPath $hvigor)) {
    throw "DevEco toolchain not found at $DevEcoHome"
}

# Keep the original workspace intact: Hvigor rejects non-ASCII project paths.
& robocopy $source $destination /E /XD .hvigor oh_modules build .idea /XF local.properties /NFL /NDL /NJH /NJS
if ($LASTEXITCODE -ge 8) { throw "Source sync failed: $LASTEXITCODE" }
if ($SimulatorDemo) {
    $appFile = Join-Path $destination 'AppScope\app.json5'
    $app = Get-Content -LiteralPath $appFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $app.app.bundleName = 'com.banri.tuantuan.simdemo'
    $app | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $appFile -Encoding utf8
    foreach ($scope in 'AppScope','entry\src\main') {
        $path = Join-Path $destination "$scope\resources\base\element\string.json"
        $labels = Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json
        ($labels.string | Where-Object name -eq 'app_name').value = '团团演示版'
        $labels | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $path -Encoding utf8
    }
    $manifest = Join-Path $destination 'entry\src\main\module.json5'
    $module = Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    $module.module.requestPermissions = @($module.module.requestPermissions | Where-Object {
        $_.name -notin 'ohos.permission.MICROPHONE','ohos.permission.CAMERA','ohos.permission.PUBLISH_AGENT_REMINDER'
    })
    $module | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $manifest -Encoding utf8
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'simulator\Simulator.ets') `
        -Destination (Join-Path $destination 'entry\src\main\ets\platform\Simulator.ets')
}
$oldPath = $env:PATH
$oldJava = $env:JAVA_HOME
$oldSdk = $env:DEVECO_SDK_HOME
try {
    $env:JAVA_HOME = Join-Path $DevEcoHome 'jbr'
    $env:DEVECO_SDK_HOME = Join-Path $DevEcoHome 'sdk'
    $env:PATH = "$(Join-Path $DevEcoHome 'tools\node');$(Join-Path $DevEcoHome 'tools\ohpm\bin');$(Join-Path $DevEcoHome 'jbr\bin');$oldPath"
    Push-Location -LiteralPath $destination
    try {
        & $node $hvigor --mode module -p product=default -p module=entry@default clean assembleHap --no-daemon 2>&1 |
            Tee-Object -FilePath (Join-Path $destination 'native-build.log')
        if ($LASTEXITCODE -ne 0) { throw "Native build failed: $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
    $hap = Join-Path $destination 'entry\build\default\outputs\default\entry-default-unsigned.hap'
    if (!(Test-Path -LiteralPath $hap)) { throw "Build output missing: $hap" }
    if ($SimulatorDemo) {
        $artifacts = New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot '..\.build\simulator-demo')
        Copy-Item -LiteralPath $hap -Destination (Join-Path $artifacts.FullName 'banri-simulator-demo.hap')
    }
    Write-Output "HAP: $hap"
} finally {
    $env:PATH = $oldPath
    $env:JAVA_HOME = $oldJava
    $env:DEVECO_SDK_HOME = $oldSdk
}
