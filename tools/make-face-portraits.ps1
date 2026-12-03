Add-Type -AssemblyName System.Drawing

$dir = 'D:\desktop-idle-rpg\assets'
$names = @('dragon','wind','iron','medic')

foreach($n in $names){
  $src = [System.Drawing.Bitmap]::FromFile((Join-Path $dir "portrait_$n.png"))
  $w = $src.Width
  $side = [int]([Math]::Round($w * 0.42))
  $cx = [int](($w - $side) / 2)
  # 取上半身：从顶部往下 side 像素（头部 + 肩）
  $rect = New-Object System.Drawing.Rectangle($cx, 0, $side, $side)

  $out = New-Object System.Drawing.Bitmap(128,128,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle(0,0,128,128)), $rect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $out.Save((Join-Path $dir "portrait_face_$n.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose(); $src.Dispose()
  "face $n ok  (crop {0}x{1} at x={2})" -f $side,$side,$cx
}
