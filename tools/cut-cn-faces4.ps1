Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg"
$srcDir = Join-Path $root "assets\cn_src"
$outDir = $root + "\assets"
# per-character tuning: cxFrac = head center as fraction of bbox width, sideFrac = crop side as fraction of bbox height
$map = @(
    @{ slug = "iron";  file = "cn_iron.png";  cxFrac = 0.62; sideFrac = 0.42 },
    @{ slug = "wind";  file = "cn_wind.png";  cxFrac = 0.56; sideFrac = 0.40 },
    @{ slug = "medic"; file = "cn_medic.png"; cxFrac = 0.50; sideFrac = 0.38 },
    @{ slug = "dragon";file = "cn_dragon.png";cxFrac = 0.55; sideFrac = 0.40 }
)

function Get-AlphaBBox($bmp) {
    $w = $bmp.Width; $h = $bmp.Height
    $minX = $w; $minY = $h; $maxX = -1; $maxY = -1
    for ($y = 0; $y -lt $h; $y += 2) {
        for ($x = 0; $x -lt $w; $x += 2) {
            $c = $bmp.GetPixel($x, $y)
            if ($c.A -gt 24) {
                if ($x -lt $minX) { $minX = $x }
                if ($x -gt $maxX) { $maxX = $x }
                if ($y -lt $minY) { $minY = $y }
                if ($y -gt $maxY) { $maxY = $y }
            }
        }
    }
    if ($maxX -lt 0) { return @(0, 0, $w, $h) }
    return @($minX, $minY, ($maxX - $minX + 1), ($maxY - $minY + 1))
}

foreach ($m in $map) {
    $src = [System.Drawing.Bitmap]::FromFile((Join-Path $srcDir $m.file))
    $b = Get-AlphaBBox $src
    $bx = $b[0]; $by = $b[1]; $bw = $b[2]; $bh = $b[3]

    $side = [int]($bh * $m.sideFrac)
    if ($side -gt $bw) { $side = $bw }
    $cx = $bx + [int]($bw * $m.cxFrac)
    $fx = $cx - [int]($side / 2)
    if ($fx -lt $bx) { $fx = $bx }
    if (($fx + $side) -gt ($bx + $bw)) { $fx = $bx + $bw - $side }
    $fy = $by - [int]($side * 0.04)
    if ($fy -lt 0) { $fy = 0 }
    if (($fy + $side) -gt $src.Height) { $fy = $src.Height - $side }

    $fc = New-Object System.Drawing.Bitmap(128, 128)
    $fg = [System.Drawing.Graphics]::FromImage($fc)
    $fg.Clear([System.Drawing.Color]::Transparent)
    $fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $fg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $frect = New-Object System.Drawing.Rectangle(0, 0, 128, 128)
    $fg.DrawImage($src, $frect, $fx, $fy, $side, $side, [System.Drawing.GraphicsUnit]::Pixel)
    $fg.Dispose()
    $fc.Save((Join-Path $outDir ("portrait_face_" + $m.slug + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $fc.Dispose()
    Write-Output ("{0}: bbox {1} crop x{2} y{3} side{4}" -f $m.slug, ($b -join ","), $fx, $fy, $side)
    $src.Dispose()
}
Write-Output "faces4 done"
