Add-Type -AssemblyName System.Drawing
function CropZoom($src,$out,$x,$y,$w,$h,$z){
  $img=[System.Drawing.Image]::FromFile($src)
  $crop=New-Object System.Drawing.Bitmap([int]($w*$z),[int]($h*$z))
  $g=[System.Drawing.Graphics]::FromImage($crop)
  $g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.DrawImage($img,(New-Object System.Drawing.Rectangle(0,0,[int]($w*$z),[int]($h*$z))),(New-Object System.Drawing.Rectangle($x,$y,$w,$h)),[System.Drawing.GraphicsUnit]::Pixel)
  $crop.Save($out)
}
CropZoom "D:\desktop-idle-rpg\docs\swing_windup.png" "D:\desktop-idle-rpg\docs\z_swing_windup.png" 150 200 200 140 4
CropZoom "D:\desktop-idle-rpg\docs\swing_hit.png" "D:\desktop-idle-rpg\docs\z_swing_hit.png" 150 200 200 140 4
