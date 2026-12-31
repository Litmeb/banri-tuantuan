#requires -Version 7.0
param(
    [string]$DevEcoHome = 'D:\DevEco Studio',
    [switch]$Rebuild
)
$ErrorActionPreference = 'Stop'
$emulator = Join-Path $DevEcoHome 'tools\emulator\Emulator.exe'
$hdc = Join-Path $DevEcoHome 'sdk\default\openharmony\toolchains\hdc.exe'
$device = 'Banri Review 26'
$server = '127.0.0.1:18724'
$target = '127.0.0.1:15346'
$bundle = 'com.banri.tuantuan.simdemo'
$hap = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\.build\simulator-demo\banri-simulator-demo.hap'))
if ($Rebuild -or !(Test-Path -LiteralPath $hap)) {
    & (Join-Path $PSScriptRoot 'build-native.ps1') -DevEcoHome $DevEcoHome -SimulatorDemo
}
$archive = [IO.Compression.ZipFile]::OpenRead($hap)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry('module.json').Open())
    try { $manifest = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    if ($manifest.app.bundleName -ne $bundle) { throw '不是团团演示包，已取消安装。' }
} finally { $archive.Dispose() }

$info = (& $emulator -list -details | Out-String | ConvertFrom-Json) | Where-Object name -eq $device
if (!$info) { throw "DevEco Studio 中未找到测试设备 $device" }
if ($info.isRunning -ne 'true') {
    Start-Process -FilePath $emulator -ArgumentList "-start `"$device`" -hdcPort 15346"
}
if (!(Get-NetTCPConnection -LocalPort 18724 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $hdc -ArgumentList "-s $server -m" -WindowStyle Hidden
}

Write-Host "正在等待 $device 启动，出现锁屏时请上滑。"
$limit = (Get-Date).AddMinutes(4)
$argsHdc = @('-s',$server,'-t',$target)
do {
    if ((Get-Date) -gt $limit) { throw "模拟器未就绪，请关闭 $device 后重试。" }
    Start-Sleep -Seconds 2
    $socket = Get-NetTCPConnection -State Listen -LocalPort 15346 -ErrorAction SilentlyContinue
    if (!$socket) { continue }
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($socket[0].OwningProcess)"
    if ($owner.Name -ne 'Emulator.exe' -or $owner.CommandLine -notlike "*`"$device`"*") {
        throw '端口 15346 不属于指定的测试设备，已取消安装。'
    }
    if (!(& $hdc -s $server list targets | Where-Object { $_.Trim() -eq $target })) {
        & $hdc -s $server tconn $target | Out-Null
    }
    $boot = & $hdc @argsHdc shell param get bootevent.boot.completed
} until ("$boot".Trim() -eq 'true')

$install = & $hdc @argsHdc install -r $hap
if ("$install" -notmatch 'install bundle successfully') { throw "安装失败：$install" }
$start = & $hdc @argsHdc shell aa start -b $bundle -a EntryAbility
if ("$start" -notmatch 'start ability successfully') { throw "启动失败：$start" }
Write-Host '已启动团团演示版。'
