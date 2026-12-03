Add-Type -AssemblyName System.Drawing
$files = @("f2_45","f2_115","f2_175","f2_235")
$cw=150; $ch=115; $z=4
$out=New-Object System.Drawing.Bitmap(($cw*$z*4),($ch*$z))
$gout=[System.Drawing.Graphics]::FromImage($out)
$gout.Clear([System.Drawing.Color]::White)
$i=0
foreach($f in $files){
  $img=[System.Drawing.Image]::FromFile("D:\desktop-idle-rpg\docs\$f.png")
  $gout.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $gout.DrawImage($img,(New-Object System.Drawing.Rectangle(($i*$cw*$z),0,($cw*$z),($ch*$z))),(New-Object System.Drawing.Rectangle(90,228,$cw,$ch)),[System.Drawing.GraphicsUnit]::Pixel)
  $i++
}
$out.Save("D:\desktop-idle-rpg\docs\swing_strip2.png")
