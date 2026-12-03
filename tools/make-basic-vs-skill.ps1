Add-Type -AssemblyName System.Drawing

$dir = 'D:\desktop-idle-rpg\docs'
$files = @(
  @{ f = 'basic_dragon3.png'; t = '基础攻击 · 隐龙：前冲半步 + 小刀光（不耗蓝）' },
  @{ f = 'basic_wind.png';    t = '基础攻击 · 疾风：小箭飞出（不耗蓝）' },
  @{ f = 'skill_dragon.png';  t = '技能【敛财】· 隐龙：金环 + 金符（扣 SP 147）' },
  @{ f = 'skill_medic.png';   t = '技能【圣愈】· 岐医：药葫芦升起 + 药气（扣 SP）' }
)

$w = 460
$h = 340
$bar = 26
$gap = 10
$cols = 2
$rows = 2
[int]$sw = $w * $cols + $gap * ($cols + 1)
[int]$sh = ($h + $bar) * $rows + $gap * ($rows + 1)

$sheet = New-Object System.Drawing.Bitmap($sw, $sh)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::FromArgb(255, 246, 244, 240))
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$font = New-Object System.Drawing.Font('Microsoft YaHei', 12, [System.Drawing.FontStyle]::Bold)
$brText = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 24, 28, 32))
$brWhite = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 208, 204, 196), 1)

for ($i = 0; $i -lt $files.Count; $i++) {
  $col = $i % 2
  $row = [math]::Floor($i / 2)
  [int]$x = $gap + $col * ($w + $gap)
  [int]$y = $gap + $row * ($h + $bar + $gap)

  $label = $files[$i].t
  $g.FillRectangle($brWhite, $x, $y, $w, $bar)
  $g.DrawRectangle($pen, $x, $y, $w, $bar)
  $g.DrawString($label, $font, $brText, $x + 8, $y + 5)

  $img = [System.Drawing.Image]::FromFile((Join-Path $dir $files[$i].f))
  $g.DrawImage($img, $x, $y + $bar, $w, $h)
  $g.DrawRectangle($pen, $x, $y + $bar, $w, $h)
  $img.Dispose()
}

$out = Join-Path $dir 'basic_vs_skill.png'
$sheet.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$sheet.Dispose()
"$out"


