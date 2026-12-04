# 发版预检 + 打包：.\tools\release.ps1
# 检查项：版本号与 CHANGELOG 是否对得上、工作区是否干净、测试是否全绿
# 用 -Build 才会真正打包；不加就只做检查（默认干跑，防止手滑）
param(
  [switch]$Build,
  [switch]$SkipTests
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
Write-Host "项目：$root" -ForegroundColor Cyan

$fail = 0
function Check($name, $ok, $hint) {
  if ($ok) { Write-Host "  [OK]  $name" -ForegroundColor Green }
  else { Write-Host "  [!!]  $name" -ForegroundColor Red; if ($hint) { Write-Host "        → $hint" -ForegroundColor Yellow }; $script:fail++ }
}

# 1. 版本号
$pkg = Get-Content 'package.json' -Raw | ConvertFrom-Json
$ver = $pkg.version
Write-Host "`n[1/4] 版本号：$ver"
Check '版本号是 x.y.z 格式' ($ver -match '^\d+\.\d+\.\d+$') 'package.json 的 version 必须是 1.0.0 这种格式'
Check '版本号不是 0.0.0' ($ver -ne '0.0.0') ''

# 2. CHANGELOG
Write-Host "`n[2/4] 变更记录"
$cl = if (Test-Path 'CHANGELOG.md') { [System.IO.File]::ReadAllText((Join-Path $root 'CHANGELOG.md'), [System.Text.Encoding]::UTF8) } else { '' }
Check 'CHANGELOG.md 存在' ($cl -ne '') '新建 CHANGELOG.md，参考 docs\发版规矩.md'
Check "CHANGELOG 里有 ## $ver 段落" ($cl -match "(?m)^##\s+$ver\b") "在 CHANGELOG.md 里加一段 ## $ver — 日期"

# 3. 工作区
Write-Host "`n[3/4] Git 工作区"
$dirty = @(git status --porcelain | Where-Object { $_ -notmatch '^\?\? release/' })
Check '没有未提交的改动' ($dirty.Count -eq 0) ("有 " + $dirty.Count + " 项未提交：" + (($dirty | Select-Object -First 5) -join ' | '))
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
Write-Host "       当前分支：$branch"

# 4. 测试
if ($SkipTests) {
  Write-Host "`n[4/4] 测试：已跳过（-SkipTests）" -ForegroundColor Yellow
} else {
  Write-Host "`n[4/4] 测试"
  foreach ($t in @('test-affix.js', 'test-save.js', 'test-lan.js', 'test-update.js', 'test-autopotion.js')) {
    $out = & node $t 2>&1
    $code = $LASTEXITCODE
    $summary = ($out | Select-Object -Last 1)
    Check "$t" ($code -eq 0) "重跑 node $t 看失败项"
    if ($code -ne 0) { $out | Select-Object -Last 15 | ForEach-Object { Write-Host "        $_" -ForegroundColor DarkGray } }
  }
  $ud = Join-Path $env:APPDATA 'desktop-idle-rpg'
  $out = if (Test-Path $ud) { & node test-migrate.js $ud 2>&1 } else { & node test-migrate.js 2>&1 }
  $code = $LASTEXITCODE
  Check 'test-migrate.js（含真实历史存档）' ($code -eq 0) '有老存档读不进来了，先修存档迁移再发版'
  if ($code -ne 0) { $out | Select-Object -Last 15 | ForEach-Object { Write-Host "        $_" -ForegroundColor DarkGray } }
}

Write-Host ''
if ($fail -gt 0) {
  Write-Host "预检未通过（$fail 项），已停止。" -ForegroundColor Red
  exit 1
}
Write-Host "预检全部通过。" -ForegroundColor Green

if (-not $Build) {
  Write-Host "`n现在只是干跑。确认无误后执行：" -ForegroundColor Cyan
  Write-Host "  .\tools\release.ps1 -Build" -ForegroundColor White
  exit 0
}

# 5. 打包
Write-Host "`n开始打包…" -ForegroundColor Cyan
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
& npx electron-builder --win
if ($LASTEXITCODE -ne 0) { Write-Host '打包失败' -ForegroundColor Red; exit 1 }

# 5.5 校验 asar 真的带上了 build.files 里的入口文件
#     白名单漏一项，打包版就会在 require 处直接崩，而且开发模式完全看不出来
$asar = 'release\win-unpacked\resources\app.asar'
if (Test-Path $asar) {
  $need = @($pkg.build.files | Where-Object { $_ -notmatch '[*]' })
  $list = (((& npx asar list $asar 2>$null) -join "`n") -replace '\\', '/')
  $missing = @($need | Where-Object { $list -notmatch [regex]::Escape($_) })
  if ($missing.Count -gt 0) {
    Write-Host "`n[!!] app.asar 缺少入口文件：$($missing -join ', ')" -ForegroundColor Red
    Write-Host "     → 把缺的文件加进 package.json 的 build.files 后重新打包" -ForegroundColor Yellow
    exit 1
  }
  Write-Host "`n[OK] app.asar 已包含全部 $($need.Count) 个入口文件" -ForegroundColor Green
}

# 6. 把安装说明带进发布目录
if (Test-Path 'docs\安装说明.txt') {
  Copy-Item 'docs\安装说明.txt' 'release\安装说明.txt' -Force
}

Write-Host "`n打包完成，产物：" -ForegroundColor Green
Get-ChildItem 'release' -Filter '*.exe' | ForEach-Object {
  Write-Host ("  {0}  {1:N1} MB" -f $_.Name, ($_.Length / 1MB)) -ForegroundColor White
}

# 7. 生成 update.json —— 客户端检查更新的唯一数据源
#    安装包地址指向 GitHub Releases 的固定命名，所以先把 exe 上传到 Releases 对应 tag，推送 update.json 后玩家才拿得到
$setup = Get-ChildItem 'release' -Filter "DesktopIdleRPG-Setup-$ver.exe" | Select-Object -First 1
if ($setup) {
  $sha = (Get-FileHash $setup.FullName -Algorithm SHA256).Hash.ToLower()
  $notes = ''
  $m = [regex]::Match($cl, "(?ms)^##\s+$ver[^\r\n]*\r?\n(.*?)(?=^##\s|\z)")
  if ($m.Success) {
    $notes = (($m.Groups[1].Value -split "\r?\n") |
      ForEach-Object { $_.Trim() } |
      Where-Object { $_ -ne '' } |
      ForEach-Object { $_ -replace '^[-*]\s*', '' }) -join "`n"
  }
  if (-not $notes) { $notes = "v$ver 更新" }

  $obj = [ordered]@{
    version    = $ver
    pubDate    = (Get-Date -Format 'yyyy-MM-dd')
    notes      = $notes
    url        = "https://didr-update.oss-cn-beijing.aliyuncs.com/DesktopIdleRPG-Setup-$ver.exe"
    urlBackup  = @("https://github.com/kenlingbb/desktop-idle-rpg/releases/download/v$ver/DesktopIdleRPG-Setup-$ver.exe")
    page       = 'https://github.com/kenlingbb/desktop-idle-rpg/releases'
    size       = $setup.Length
    sha256     = $sha
    minVersion = $null
  }
  $json = $obj | ConvertTo-Json -Depth 4
  $outFile = Join-Path $root 'update.json'
  [System.IO.File]::WriteAllText($outFile, $json, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "`n已生成 update.json（v$ver，$([math]::Round($setup.Length / 1MB, 1)) MB）：" -ForegroundColor Green
  Write-Host "  $outFile" -ForegroundColor White
  Write-Host "  sha256 $sha" -ForegroundColor DarkGray
} else {
  Write-Host "`n[!!] 没找到 release\DesktopIdleRPG-Setup-$ver.exe，update.json 未生成" -ForegroundColor Red
}

Write-Host "`n下一步（顺序不能换）：" -ForegroundColor Cyan
Write-Host "  1. pwsh tools\upload-release.ps1（上传到 GitHub Releases，作为备用下载源）" -ForegroundColor White
Write-Host "  2. node tools\sync-oss.js pub（把 update.json + 安装包同步到 OSS，主下载源）" -ForegroundColor White
Write-Host "  3. git add update.json package.json CHANGELOG.md; git commit -m `"release: v$ver`"; git push" -ForegroundColor White
Write-Host "  4. 确认 https://raw.githubusercontent.com/kenlingbb/desktop-idle-rpg/master/update.json 已是新版本" -ForegroundColor White
