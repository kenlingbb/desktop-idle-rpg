param(
  [string[]]$frames = @("dragon_k1.png", "dragon_k2.png", "dragon_k3.png"),
  [string]$out = "D:\desktop-idle-rpg\docs\dragon_skill_strip.png"
)
Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$cropX = 20; $cropY = 150; $cropW = 300; $cropH = 190
$cellW = 420; $cellH = 266; $gap = 10; $pad = 16; $head = 78
$W = $pad * 2 + $cellW * 3 + ($gap * 2)
$H = $head + $cellH + 52 + $pad
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::FromArgb(18, 22, 30))

$titleFont = New-Object System.Drawing.Font("Microsoft YaHei", 22, [System.Drawing.FontStyle]::Bold)
$subFont = New-Object System.Drawing.Font("Microsoft YaHei", 11)
$tagFont = New-Object System.Drawing.Font("Microsoft YaHei", 10)
$subBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(150,160,175))
$tagBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,209,102))

$g.DrawString("隐龙 · 【敛财】新版演武（真机连拍）", $titleFont, [System.Drawing.Brushes]::White, $pad, 18)
$g.DrawString("金龙贴着角色绕圈游走（6 秒一圈，12 秒两圈），符箓在里圈反向飘；全程龙在角色下层，人不被挡", $subFont, $subBrush, ($pad + 2), 52)

for ($i = 0; $i -lt 3; $i++) {
  $x = $pad + $i * ($cellW + $gap)
  $y = $head
  $card = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(30,35,46))
  $g.FillRectangle($card, $x, $y, $cellW, $cellH)
  $img = [System.Drawing.Image]::FromFile((Join-Path $src $frames[$i]))
  $dst = New-Object System.Drawing.Rectangle($x, $y, $cellW, $cellH)
  $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
  $g.DrawImage($img, $dst, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $img.Dispose()
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(60,70,86)), 1
  $g.DrawRectangle($pen, $x, $y, $cellW, $cellH)
  $g.DrawString("第 $($i+1) 帧 · t ≈ $($i*1.5 + 0.7) s", $tagFont, $tagBrush, ($x + 4), ($y + $cellH + 6))
}
$bmp.Save($out)
$bmp.Dispose()
"ok $out"
