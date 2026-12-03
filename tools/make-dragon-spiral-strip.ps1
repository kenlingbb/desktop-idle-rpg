Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$frames = @("dsp1.png", "dsp2.png", "dsp3.png")
$tags = @("t ≈ 0.7s", "t ≈ 2.5s", "t ≈ 5.3s")
$cropX = 60; $cropY = 100; $cropW = 260; $cropH = 235
$cellW = 360; $cellH = 326; $gap = 10; $pad = 16; $head = 86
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

$g.DrawString("隐龙 · 【敛财】新版：整条金龙螺旋盘升（真机连拍）", $titleFont, [System.Drawing.Brushes]::White, $pad, 16)
$g.DrawString("龙身本身就是盘绕的螺旋，贴着角色自下而上一轮轮拧着升（每轮 6 秒，12 秒两轮），边升边微转、略微收小", $subFont, $subBrush, ($pad + 2), 54)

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
  $g.DrawString($tags[$i], $tagFont, $tagBrush, ($x + 6), ($y + $cellH + 8))
}
$bmp.Save("D:\desktop-idle-rpg\docs\dragon_spiral_strip.png")
$bmp.Dispose()
"ok"
