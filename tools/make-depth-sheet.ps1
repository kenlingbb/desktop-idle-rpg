Add-Type -AssemblyName System.Drawing

$ws = 'C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ'
$files = @('depth_a.png','depth_b.png','depth_c.png','depth_d.png')
$labels = @('A  Korean painterly','B  Ink + light wash','C  16-bit pixel','D  Flat cartoon')

$colW = 250
$sheet = New-Object System.Drawing.Bitmap(1070, 520)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::FromArgb(46, 48, 54))
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

$titleFont = New-Object System.Drawing.Font('Segoe UI', 12)
$smallFont = New-Object System.Drawing.Font('Segoe UI', 9)
$brush = [System.Drawing.Brushes]::Gainsboro

$i = 0
foreach ($f in $files) {
  $src = [System.Drawing.Bitmap]::FromFile((Join-Path $ws $f))

  $minx = $src.Width; $miny = $src.Height; $maxx = -1; $maxy = -1
  for ($y = 0; $y -lt $src.Height; $y += 2) {
    for ($x = 0; $x -lt $src.Width; $x += 2) {
      $c = $src.GetPixel($x, $y)
      if ($c.R -lt 238 -or $c.G -lt 238 -or $c.B -lt 238) {
        if ($x -lt $minx) { $minx = $x }
        if ($x -gt $maxx) { $maxx = $x }
        if ($y -lt $miny) { $miny = $y }
        if ($y -gt $maxy) { $maxy = $y }
      }
    }
  }
  $bw = $maxx - $minx + 1
  $bh = $maxy - $miny + 1

  $x0 = 15 + $i * $colW
  $scale = 250.0 / $bh
  $wide = $bw * $scale
  if ($wide -gt 225) { $scale = 225.0 / $bw }
  $dw = [int]($bw * $scale)
  $dh = [int]($bh * $scale)
  $dx = $x0 + 10 + [int]((225 - $dw) / 2)

  $srcRect = New-Object System.Drawing.Rectangle($minx, $miny, $bw, $bh)
  $dstRect = New-Object System.Drawing.Rectangle($dx, 15, $dw, $dh)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

  $tiny = New-Object System.Drawing.Bitmap(64, 64)
  $tg = [System.Drawing.Graphics]::FromImage($tiny)
  $tg.Clear([System.Drawing.Color]::Transparent)
  $tg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $th = 62.0
  $tw = $bw * ($th / $bh)
  if ($tw -gt 62) { $tw = 62.0; $th = $bh * (62.0 / $bw) }
  $tdx = [int]((64 - $tw) / 2)
  $tdy = [int](64 - $th)
  $tRect = New-Object System.Drawing.Rectangle($tdx, $tdy, [int]$tw, [int]$th)
  $tg.DrawImage($src, $tRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $tg.Dispose()

  $g.DrawRectangle((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(70, 220, 220, 220))), $x0 + 10, 280, 68, 68)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.DrawImage($tiny, $x0 + 10, 280, 136, 136)

  $g.DrawString($labels[$i], $titleFont, $brush, $x0 + 5, 430)
  $g.DrawString('in-game 64px (x2)', $smallFont, $brush, $x0 + 12, 460)

  $tiny.Dispose(); $src.Dispose(); $i++
}
$g.Dispose()
$sheet.Save((Join-Path $ws 'depth_compare.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$sheet.Dispose()
'saved'


