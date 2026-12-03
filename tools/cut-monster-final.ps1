Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg"
$bmp = [System.Drawing.Bitmap]::FromFile("$root\assets\cn_src\cn_monster_cut.png")
$w = $bmp.Width; $h = $bmp.Height
$minX = $w; $minY = $h; $maxX = -1; $maxY = -1
for ($y = 0; $y -lt $h; $y += 2) {
    for ($x = 0; $x -lt $w; $x += 2) {
        if ($bmp.GetPixel($x, $y).A -gt 24) {
            if ($x -lt $minX) { $minX = $x }
            if ($x -gt $maxX) { $maxX = $x }
            if ($y -lt $minY) { $minY = $y }
            if ($y -gt $maxY) { $maxY = $y }
        }
    }
}
$bw = $maxX - $minX + 1; $bh = $maxY - $minY + 1
Write-Output "monster bbox $minX,$minY,$bw,$bh"

$canvas = New-Object System.Drawing.Bitmap(64, 64)
$g = [System.Drawing.Graphics]::FromImage($canvas)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$sc = [Math]::Min([double]58 / $bw, [double]58 / $bh)
$dw = [int]($bw * $sc); $dh = [int]($bh * $sc)
$rect = New-Object System.Drawing.Rectangle([int]((64 - $dw) / 2), (64 - $dh - 2), $dw, $dh)
$g.DrawImage($bmp, $rect, $minX, $minY, $bw, $bh, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$canvas.Save("$root\assets\monster.png", [System.Drawing.Imaging.ImageFormat]::Png)
$canvas.Dispose()
$bmp.Dispose()
Write-Output "monster.png written 64x64"
