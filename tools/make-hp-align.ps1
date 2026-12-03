Add-Type -AssemblyName System.Drawing

$a = [System.Drawing.Image]::FromFile('D:\desktop-idle-rpg\docs\z_hud_hp_sp5.png')
$b = [System.Drawing.Image]::FromFile('D:\desktop-idle-rpg\docs\z_hud_hp_sp6.png')
[int]$w = $a.Width
[int]$h = $a.Height
[int]$gap = 8
[int]$bar = 22
[int]$sh = ($h + $bar) * 2 + $gap * 3

$sheet = New-Object System.Drawing.Bitmap($w, $sh)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::FromArgb(255, 246, 244, 240))
$font = New-Object System.Drawing.Font('Microsoft YaHei', 11, [System.Drawing.FontStyle]::Bold)
$br = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 24, 28, 32))

$g.DrawString('HP 946/1008 · 位数变多，右端不动', $font, $br, 8, $gap)
$g.DrawImage($a, 0, ($gap + $bar))
[int]$y2 = $gap + $bar + $h + $gap
$g.DrawString('HP 184/1008 · 左端标签固定，只有数字段变化', $font, $br, 8, $y2)
$g.DrawImage($b, 0, ($y2 + $bar))

$sheet.Save('D:\desktop-idle-rpg\docs\hp_sp_align.png', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $sheet.Dispose(); $a.Dispose(); $b.Dispose()
'ok'
