$ErrorActionPreference = 'Continue'
$log = 'D:\desktop-idle-rpg\.gh_push.log'
function Log([string]$m) { "$(Get-Date -Format 'HH:mm:ss') $m" | Add-Content -Path $log -Encoding UTF8 }

$cid = '178c6fc778ccc68e1d6a'
$deviceCode = (Get-Content 'D:\desktop-idle-rpg\.gh_device_code' -Raw).Trim()
$userName = 'kenlingbb'
$repoName = 'desktop-idle-rpg'
$token = $null

Log '开始轮询授权'
$deadline = (Get-Date).AddMinutes(14)
while (-not $token -and (Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 5
  try {
    $res = Invoke-RestMethod -Method Post -Uri 'https://github.com/login/oauth/access_token' `
      -Headers @{ Accept = 'application/json' } `
      -Body @{ client_id = $cid; device_code = $deviceCode; grant_type = 'urn:ietf:params:oauth:grant-type:device_code' } `
      -TimeoutSec 20
    if ($res.access_token) { $token = $res.access_token; Log '已获得授权' }
    elseif ($res.error) { Log ("等待中：" + $res.error) }
  } catch { Log ("轮询异常：" + $_.Exception.Message) }
}

if (-not $token) { Log '授权超时，未获得 token'; 'FAILED' | Set-Content 'D:\desktop-idle-rpg\.gh_result'; exit 1 }

# 把 token 存进 Windows 凭据管理器（不落盘明文）
$cred = "protocol=https`nhost=github.com`nusername=$userName`npassword=$token`n"
try {
  $cred | & 'C:\Program Files\Git\mingw64\bin\git-credential-manager-core.exe' store 2>&1 | Out-Null
  Log '凭据已写入凭据管理器'
} catch { Log ("凭据写入失败：" + $_.Exception.Message) }

# 创建私有仓库（已存在则跳过）
$headers = @{ Authorization = "token $token"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'doubao-agent' }
try {
  $body = @{ name = $repoName; private = $true; description = 'Phaser 3 + Electron 透明桌面挂机 RPG' } | ConvertTo-Json
  $repo = Invoke-RestMethod -Method Post -Uri 'https://api.github.com/user/repos' -Headers $headers -Body $body -ContentType 'application/json' -TimeoutSec 30
  Log ('仓库已创建：' + $repo.html_url)
} catch {
  Log ('创建仓库返回：' + $_.Exception.Message)
  try {
    $repo = Invoke-RestMethod -Method Get -Uri "https://api.github.com/repos/$userName/$repoName" -Headers $headers -TimeoutSec 20
    Log ('仓库已存在：' + $repo.html_url)
  } catch { Log '仓库不存在且创建失败'; 'FAILED' | Set-Content 'D:\desktop-idle-rpg\.gh_result'; exit 1 }
}

# 配置远端并推送
Set-Location 'D:\desktop-idle-rpg'
git remote remove origin 2>$null
git remote add origin "https://github.com/$userName/$repoName.git"
$out = git push -u origin master 2>&1 | Out-String
Log ("push: " + $out.Trim())

if ($out -match 'master -> master' -or $out -match 'new branch') {
  Log '推送成功'
  'OK' | Set-Content 'D:\desktop-idle-rpg\.gh_result'
} else {
  # 退路：用带 token 的临时地址推送，推完立刻还原
  git remote set-url origin "https://x-access-token:$token@github.com/$userName/$repoName.git"
  $out2 = git push -u origin master 2>&1 | Out-String
  git remote set-url origin "https://github.com/$userName/$repoName.git"
  Log ("push(fallback): " + $out2.Trim())
  if ($out2 -match 'master -> master') { Log '推送成功（fallback）'; 'OK' | Set-Content 'D:\desktop-idle-rpg\.gh_result' }
  else { 'FAILED' | Set-Content 'D:\desktop-idle-rpg\.gh_result' }
}
Log '结束'
