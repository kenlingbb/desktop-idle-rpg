Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg\assets"
$slugs = @("iron","wind","medic","dragon")
$W = 4 * 220 + 40
$H = 620
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 246, 242, 234))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$font = New-Object System.Drawing.Font("Arial", 11, [System.Drawing.FontStyle]::Bold)

for ($i = 0; $i -lt 4; $i++) {
    $slug = $slugs[$i]
    $x = 40 + $i * 220

    # battle 64 -> shown 3x
    $b = [System.Drawing.Bitmap]::FromFile("$root\battle_$slug.png")
    $g.DrawImage($b, (New-Object System.Drawing.Rectangle($x, 30, 192, 192)), 0, 0, 64, 64, [System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString("$slug battle 64 (3x)", $font, [System.Drawing.Brushes]::Black, $x, 8)
    $b.Dispose()

    # face 128
    $f = [System.Drawing.Bitmap]::FromFile("$root\portrait_face_$slug.png")
    $g.DrawImage($f, (New-Object System.Drawing.Rectangle($x, 250, 128, 128)), 0, 0, 128, 128, [System.Drawing.GraphicsUnit]::Pixel)
    # face 32 (HUD real size)
    $g.DrawImage($f, (New-Object System.Drawing.Rectangle(($x + 150), 250, 32, 32)), 0, 0, 128, 128, [System.Drawing.GraphicsUnit]::Pixel)
    # face 32 zoom 4 for review
    $g.DrawImage($f, (New-Object System.Drawing.Rectangle(($x + 150), 300, 64, 64)), 0, 0, 128, 128, [System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString("$slug face 128 / 32 / 32*2", $font, [System.Drawing.Brushes]::Black, $x, 230)
    $f.Dispose()
}
$g.Dispose()
$outPath = "C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ\art_check.png"
$bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved $outPath"
