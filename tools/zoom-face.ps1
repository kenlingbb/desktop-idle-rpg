Add-Type -AssemblyName System.Drawing
$src="D:\desktop-idle-rpg\docs\live_face.png"
$img=[System.Drawing.Image]::FromFile($src)
"src $($img.Width)x$($img.Height)"
$crop=New-Object System.Drawing.Bitmap(220,100)
$g=[System.Drawing.Graphics]::FromImage($crop)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.DrawImage($img,(New-Object System.Drawing.Rectangle(0,0,220,100)),(New-Object System.Drawing.Rectangle(80,240,110,50)),[System.Drawing.GraphicsUnit]::Pixel)
$big=New-Object System.Drawing.Bitmap(880,400)
$g2=[System.Drawing.Graphics]::FromImage($big)
$g2.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.DrawImage($crop,0,0,880,400)
$big.Save("D:\desktop-idle-rpg\docs\z_face.png")
