Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$items = @(
  @{ f = "fx_iron_now.png";   title = "铁甲 · 【铁壁】"; sub = "气刃绕身成罩 → 护体气环外扩（减伤 20%，持续 15 秒，CD 20 秒）"; crop = @(30,105,300,232) },
  @{ f = "fx_wind_now.png";   title = "疾风 · 【瞬斩】"; sub = "三道箭痕前窜 + 残影闪烁（攻速 +30%，持续 15 秒，CD 25 秒）"; crop = @(0,105,330,232) },
  @{ f = "fx_medic_now.png";  title = "岐医 · 【圣愈】"; sub = "药葫芦升起旋转 + 青绿药气绕身（立刻回血 40%，CD 21 秒）"; crop = @(30,100,300,235) },
  @{ f = "dragon_k3.png"; title = "隐龙 · 【敛财】"; sub = "金龙绕身游走（6 秒一圈）+ 符箓反向飘（金币 +70% / 暴击 +15%，12 秒）"; crop = @(20,150,300,186) }
)
$cellW = 420; $cellH = 330; $labelH = 58; $gap = 14; $pad = 18
$W = $pad * 2 + $cellW * 2 + $gap
$H = 96 + $pad + ($cellH + $labelH) * 2 + $gap + $pad
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::FromArgb(18, 22, 30))

$titleF = New-Object System.Drawing.Font("Microsoft YaHei", 24, [System.Drawing.FontStyle]::Bold)
$subF   = New-Object System.Drawing.Font("Microsoft YaHei", 12)
$labF   = New-Object System.Drawing.Font("Microsoft YaHei", 15, [System.Drawing.FontStyle]::Bold)
$descF  = New-Object System.Drawing.Font("Microsoft YaHei", 10)

$g.DrawString("四职业技能特效 · 当前版（真机截图）", $titleF, [System.Drawing.Brushes]::White, $pad, 20)
$g.DrawString("均为战斗场景实拍，冻结在特效最饱满的一帧；HUD 已隐藏以便看特写", $subF, (New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(150,160,175))), ($pad + 2), 60)

for ($i = 0; $i -lt $items.Count; $i++) {
  $col = $i % 2; $row = [Math]::Floor($i / 2)
  $x = $pad + $col * ($cellW + $gap)
  $y = 96 + $pad + $row * ($cellH + $labelH + $gap)
  # 卡片底
  $cardBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(30,35,46))
  $g.FillRectangle($cardBrush, $x, $y, $cellW, $cellH)
  $img = [System.Drawing.Image]::FromFile((Join-Path $src $items[$i].f))
  $cx, $cy, $cw, $ch = $items[$i].crop
  $dst = New-Object System.Drawing.Rectangle($x, $y, $cellW, $cellH)
  $srcRect = New-Object System.Drawing.Rectangle($cx, $cy, $cw, $ch)
  $g.DrawImage($img, $dst, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $img.Dispose()
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60,70,86), 1)
  $g.DrawRectangle($pen, $x, $y, $cellW, $cellH)

  $g.DrawString($items[$i].title, $labF, [System.Drawing.Brushes]::White, ($x + 4), ($y + $cellH + 6))
  $g.DrawString($items[$i].sub, $descF, (New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(160,172,188))), ($x + 4), ($y + $cellH + 32))
}
$bmp.Save("D:\desktop-idle-rpg\docs\skills_now_grid.png")
$bmp.Dispose()
"ok"
