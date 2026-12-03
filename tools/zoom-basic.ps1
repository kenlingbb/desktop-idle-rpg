Add-Type -AssemblyName System.Drawing

function ZoomCrop([string]$src, [string]$out, [int]$cx, [int]$cy, [int]$cw, [int]$ch, [int]$zoom) {
  $img = [System.Drawing.Image]::FromFile($src)
  $crop = New-Object System.Drawing.Bitmap($cw, $ch)
  $g1 = [System.Drawing.Graphics]::FromImage($crop)
  $g1.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $cw, $ch)), (New-Object System.Drawing.Rectangle($cx, $cy, $cw, $ch)), [System.Drawing.GraphicsUnit]::Pixel)
  [int]$zw = $cw * $zoom
  [int]$zh = $ch * $zoom
  $big = New-Object System.Drawing.Bitmap($zw, $zh)
  $g2 = [System.Drawing.Graphics]::FromImage($big)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g2.DrawImage($crop, 0, 0, $zw, $zh)
  $big.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $g1.Dispose(); $g2.Dispose(); $img.Dispose(); $crop.Dispose(); $big.Dispose()
}

ZoomCrop 'D:\desktop-idle-rpg\docs\hud_hp_sp6.png' 'D:\desktop-idle-rpg\docs\z_hud_hp_sp6.png' 345 150 125 50 7
'ok'





