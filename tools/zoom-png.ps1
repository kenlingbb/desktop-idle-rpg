param(
  [string]$src,
  [string]$dst,
  [int]$x = 40,
  [int]$y = 80,
  [int]$w = 250,
  [int]$h = 170,
  [double]$zoom = 3
)
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile($src)
$bmp = New-Object System.Drawing.Bitmap([int]($w * $zoom), [int]($h * $zoom))
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.Clear([System.Drawing.Color]::FromArgb(18, 22, 30))
$srcRect = New-Object System.Drawing.Rectangle($x, $y, $w, $h)
$dstRect = New-Object System.Drawing.Rectangle(0, 0, [int]($w * $zoom), [int]($h * $zoom))
$g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$bmp.Save($dst)
$g.Dispose()
$bmp.Dispose()
$img.Dispose()
"ok $dst"
