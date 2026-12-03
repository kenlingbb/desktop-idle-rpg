Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$frames = @("dv1.png", "dv4.png", "dv2.png", "dv3.png")
$tags = @("t ≈ 0.7s 盘龙贴背", "t ≈ 1.5s 化气", "t ≈ 2.6s 腾空", "t ≈ 4.4s 升顶")
$cropX = 55; $cropY = 85; $cropW = 265; $cropH = 250
$cellW = 280; $cellH = 264; $gap = 10; $pad = 16; $head = 84
$W = $pad * 2 + $cellW * 4 + ($gap * 3)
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

$g.DrawString("隐龙 · 【敛财】新版：盘龙化气腾空（真机连拍）", $titleFont, [System.Drawing.Brushes]::White, $pad, 16)
$g.DrawString("先在角色背后盘住 → 化作金气 → 气态龙形一路腾空、边升边稀薄，到顶散尽（6 秒一轮，12 秒两轮）", $subFont, $subBrush, ($pad + 2), 54)

for ($i = 0; $i -lt 4; $i++) {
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
  $g.DrawString($tags[$i], $tagFont, $tagBrush, ($x + 6), ($y + $cellH + 8))
}
$bmp.Save("D:\desktop-idle-rpg\docs\dragon_vapor_strip.png")
$bmp.Dispose()
"ok"
