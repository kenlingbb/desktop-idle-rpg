Add-Type -AssemblyName System.Drawing
$W=1080; $pad=14; $lblH=42
$canvas=New-Object System.Drawing.Bitmap($W, 1150)
$g=[System.Drawing.Graphics]::FromImage($canvas)
$g.Clear([System.Drawing.Color]::FromArgb(250,250,250))
$g.TextRenderingHint=[System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$font=New-Object System.Drawing.Font("Microsoft YaHei",18,[System.Drawing.FontStyle]::Bold)
$brush=[System.Drawing.Brushes]::Black
$y=$pad
$cw=330; $ch=118; $cropW=$W-20; $cropH=[int]($ch*$cropW/$cw)

$g.DrawString("① 普攻：加了挥砍动作（蓄力后仰 → 前倾挥出 → 回正）",$font,$brush,10,$y)
$y += $lblH
$src=[System.Drawing.Image]::FromFile("D:\desktop-idle-rpg\docs\swing_strip2.png")
$sw=$W-20
$sh=[int]($src.Height * $sw / $src.Width)
$r1=New-Object System.Drawing.Rectangle(10,$y,$sw,$sh)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($src,$r1)
$y += $sh + $pad

$g.DrawString("② 怪物出手：前倾扑击 + 红刀气，扑到才掉血",$font,$brush,10,$y)
$y += $lblH
$src2=[System.Drawing.Image]::FromFile("D:\desktop-idle-rpg\docs\mon_atk_6.png")
$dst2=New-Object System.Drawing.Rectangle(10,$y,$cropW,$cropH)
$sr2=New-Object System.Drawing.Rectangle(58,224,$cw,$ch)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.DrawImage($src2,$dst2,$sr2,[System.Drawing.GraphicsUnit]::Pixel)
$y += $cropH + $pad

$g.DrawString("③ 刷怪：左右都留出距离，怪的脸朝勇者",$font,$brush,10,$y)
$y += $lblH
$src3=[System.Drawing.Image]::FromFile("D:\desktop-idle-rpg\docs\panel_spawn2.png")
$dst3=New-Object System.Drawing.Rectangle(10,$y,$cropW,$cropH)
$g.DrawImage($src3,$dst3,$sr2,[System.Drawing.GraphicsUnit]::Pixel)
$y += $cropH + $pad

$canvas.Save("D:\desktop-idle-rpg\docs\battle_anim_v2.png")
"done $y"
