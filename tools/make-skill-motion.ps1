Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$rows = @(
  @{ title = "铁甲 · 【铁壁】"; sub = "护体气盾罩身呼吸 + 双气刃反向绕身（减伤 20%，15 秒 / CD 20 秒）"; a = "iron_m1.png"; b = "iron_m2.png"; crop = @(80,140,240,200) },
  @{ title = "疾风 · 【瞬斩】"; sub = "三片风刃绕身快转 + 残影闪烁（攻速 +30%，15 秒 / CD 25 秒）"; a = "wind_m1.png"; b = "wind_m2.png"; crop = @(80,140,240,200) },
  @{ title = "岐医 · 【圣愈】"; sub = "药葫芦升起旋转 + 青绿药气自脚下升腾绕身（立刻回血 40%，CD 21 秒）"; a = "medic_m1.png"; b = "medic_m2.png"; crop = @(80,120,240,215) },
  @{ title = "隐龙 · 【敛财】"; sub = "身后龙光闪现（每次施放闪一次）+ 符箓里圈反向飘（金币 +70% / 暴击 +15%，12 秒）"; a = "df1.png"; b = "df2.png"; crop = @(72,130,240,210) }
)
$cellW = 340; $cellH = 270; $labH = 52; $gap = 8; $rowGap = 14; $pad = 20
$W = $pad * 2 + $cellW * 2 + $gap
$H = 92 + $pad + ($cellH + $labH + $rowGap) * 4
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::FromArgb(18, 22, 30))

$titleF = New-Object System.Drawing.Font("Microsoft YaHei", 22, [System.Drawing.FontStyle]::Bold)
$subF   = New-Object System.Drawing.Font("Microsoft YaHei", 11)
$labF   = New-Object System.Drawing.Font("Microsoft YaHei", 15, [System.Drawing.FontStyle]::Bold)
$descF  = New-Object System.Drawing.Font("Microsoft YaHei", 9)
$grey   = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(150,160,175))
$grey2  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(160,172,188))

$g.DrawString("四职业技能动效 · 连拍两帧（隐龙为第四版）", $titleF, [System.Drawing.Brushes]::White, $pad, 16)
$g.DrawString("每职业左 = 施放瞬间，右 = 持续期内；真机实拍、冻结画面，HUD 已隐藏", $subF, $grey, ($pad + 2), 58)

for ($i = 0; $i -lt $rows.Count; $i++) {
  $y = 92 + $pad + $i * ($cellH + $labH + $rowGap)
  foreach ($k in 0, 1) {
    $x = $pad + $k * ($cellW + $gap)
    $cardBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(30,35,46))
    $g.FillRectangle($cardBrush, $x, $y, $cellW, $cellH)
    $fn = if ($k -eq 0) { $rows[$i].a } else { $rows[$i].b }
    $img = [System.Drawing.Image]::FromFile((Join-Path $src $fn))
    $cx, $cy, $cw, $ch = $rows[$i].crop
    $dst = New-Object System.Drawing.Rectangle($x, $y, $cellW, $cellH)
    $srcRect = New-Object System.Drawing.Rectangle($cx, $cy, $cw, $ch)
    $g.DrawImage($img, $dst, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
    $img.Dispose()
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60,70,86), 1)
    $g.DrawRectangle($pen, $x, $y, $cellW, $cellH)
    $tag = if ($k -eq 0) { "t ≈ 0.9s" } else { "t ≈ 2.4s" }
    if ($i -eq 2) { $tag = if ($k -eq 0) { "t ≈ 0.4s" } else { "t ≈ 1.0s" } }
    if ($i -eq 3) { $tag = if ($k -eq 0) { "t ≈ 0.12s" } else { "t ≈ 0.32s" } }
    $g.DrawString($tag, $descF, $grey2, ($x + 8), ($y + 6))
  }
  $g.DrawString($rows[$i].title, $labF, [System.Drawing.Brushes]::White, $pad, ($y + $cellH + 4))
  $g.DrawString($rows[$i].sub, $descF, $grey2, $pad, ($y + $cellH + 28))
}
$bmp.Save("D:\desktop-idle-rpg\docs\skills_motion_4x2.png")
$bmp.Dispose()
"ok"
