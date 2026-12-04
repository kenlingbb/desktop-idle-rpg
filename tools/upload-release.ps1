# 把 1.1.0 的安装包/免安装版传到 GitHub Releases（token 从 Windows 凭据管理器取，不打印）
$ErrorActionPreference = 'Stop'
$cred = ("protocol=https`nhost=github.com`n`n" | git credential fill 2>$null) -join "`n"
if ($cred -notmatch '(?m)^password=(.+)$') { Write-Output 'NO_TOKEN'; exit 1 }
$token = $Matches[1].Trim()
$headers = @{
  Authorization          = "Bearer $token"
  Accept                 = 'application/vnd.github+json'
  'User-Agent'           = 'desktop-idle-rpg-release'
  'X-GitHub-Api-Version' = '2022-11-28'
}

$notes = (Get-Content 'update.json' -Raw -Encoding UTF8 | ConvertFrom-Json).notes
# 1. 建/取 release
$body = @{ tag_name = 'v1.1.0'; name = 'Desktop Idle RPG v1.1.0'; body = $notes; draft = $false; prerelease = $false } | ConvertTo-Json
$rel = $null
try {
  $rel = Invoke-RestMethod -Method Post -Uri 'https://api.github.com/repos/kenlingbb/desktop-idle-rpg/releases' -Headers $headers -Body $body -ContentType 'application/json' -TimeoutSec 60
} catch {
  $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/kenlingbb/desktop-idle-rpg/releases/tags/v1.1.0' -Headers $headers -TimeoutSec 60
}
Write-Output ("RELEASE: " + $rel.id + "  assets=" + $rel.assets.Count)

# 2. 逐个上传（已存在同名 asset 就跳过）
$files = @('release\DesktopIdleRPG-Setup-1.1.0.exe', 'release\DesktopIdleRPG-Portable-1.1.0.exe')
foreach ($f in $files) {
  $name = Split-Path $f -Leaf
  $exist = $rel.assets | Where-Object { $_.name -eq $name }
  if ($exist) { Write-Output "SKIP(已存在): $name"; continue }
  $uploadUrl = ($rel.upload_url -replace '\{.*\}$', '') + '?name=' + [uri]::EscapeDataString($name)
  $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $f))
  Write-Output ("UPLOAD: $name  " + [math]::Round($bytes.Length / 1MB, 1) + " MB")
  $resp = Invoke-RestMethod -Method Post -Uri $uploadUrl -Headers $headers -Body $bytes -ContentType 'application/octet-stream' -TimeoutSec 1800
  Write-Output ("OK: " + $resp.name + "  " + [math]::Round($resp.size / 1MB, 1) + " MB")
}
Write-Output 'DONE'
