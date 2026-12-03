Add-Type -AssemblyName System.Drawing
$src = "D:\desktop-idle-rpg\docs"
$frames = @("df1.png", "df2.png", "df3.png")
$tags = @("t ≈ 0.12s 小龙初现", "t ≈ 0.32s 放到最盛", "t ≈ 0.62s 幻灭")
$cropX = 72; $cropY = 130; $cropW = 240; $cropH = 210
$cellW = 280; $cellH = 245; $gap = 10; $pad = 16; $head = 84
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

$g.DrawString("隐龙 · 【敛财】第四版：身后龙光闪现（真机连拍）", $titleFont, [System.Drawing.Brushes]::White, $pad, 16)
$g.DrawString("不再盘绕上升：金龙在人物背后由小骤然放大、亮起一瞬，随即幻灭（带一圈金光；每次施放只在背后闪一次）", $subFont, $subBrush, ($pad + 2), 54)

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
$bmp.Save("D:\desktop-idle-rpg\docs\dragon_flash_strip.png")
$bmp.Dispose()
"ok"
