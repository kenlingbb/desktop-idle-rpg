Add-Type -AssemblyName System.Drawing
$img=[System.Drawing.Image]::FromFile("D:\desktop-idle-rpg\docs\live_face2.png")
$crop=New-Object System.Drawing.Bitmap(260,80)
$g=[System.Drawing.Graphics]::FromImage($crop)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.DrawImage($img,(New-Object System.Drawing.Rectangle(0,0,260,80)),(New-Object System.Drawing.Rectangle(60,262,260,80)),[System.Drawing.GraphicsUnit]::Pixel)
$big=New-Object System.Drawing.Bitmap(1040,320)
$g2=[System.Drawing.Graphics]::FromImage($big)
$g2.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.DrawImage($crop,0,0,1040,320)
$big.Save("D:\desktop-idle-rpg\docs\z_face2.png")
