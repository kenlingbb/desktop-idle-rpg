Add-Type -AssemblyName System.Drawing

$root = "D:\desktop-idle-rpg"
$srcDir = Join-Path $root "assets\cn_src"
$outDir = $root + "\assets"
$bkpDir = $root + "\assets\backup_r43"
New-Item -ItemType Directory -Force -Path $srcDir | Out-Null
New-Item -ItemType Directory -Force -Path $bkpDir | Out-Null

$map = @(
    @{ slug = "iron";  file = "cn_iron.png"  },
    @{ slug = "wind";  file = "cn_wind.png"  },
    @{ slug = "medic"; file = "cn_medic.png" },
    @{ slug = "dragon";file = "cn_dragon.png"}
)

function Get-AlphaBBox($bmp) {
    $w = $bmp.Width; $h = $bmp.Height
    $minX = $w; $minY = $h; $maxX = -1; $maxY = -1
    # sample every 2px for speed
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
    $pad = 4
    $minX = [Math]::Max(0, $minX - $pad); $minY = [Math]::Max(0, $minY - $pad)
    $maxX = [Math]::Min($w - 1, $maxX + $pad); $maxY = [Math]::Min($h - 1, $maxY + $pad)
    return @($minX, $minY, ($maxX - $minX + 1), ($maxY - $minY + 1))
}

foreach ($m in $map) {
    $slug = $m.slug
    $src = [System.Drawing.Bitmap]::FromFile((Join-Path $srcDir $m.file))
    $b = Get-AlphaBBox $src
    Write-Output ("{0}: src {1}x{2} bbox {3}" -f $slug, $src.Width, $src.Height, ($b -join ","))

    # ---- battle sprite 64x64 (full body, fit with 2px margin) ----
    $canvas = New-Object System.Drawing.Bitmap(64, 64)
    $g = [System.Drawing.Graphics]::FromImage($canvas)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
    $avail = 60
    $sc = [Math]::Min([double]$avail / $b[2], [double]$avail / $b[3])
    $dw = [int]($b[2] * $sc); $dh = [int]($b[3] * $sc)
    $dx = [int]((64 - $dw) / 2); $dy = 64 - $dh - 2
    $rect = New-Object System.Drawing.Rectangle($dx, $dy, $dw, $dh)
    $g.DrawImage($src, $rect, $b[0], $b[1], $b[2], $b[3], [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $battlePath = Join-Path $outDir ("battle_" + $slug + ".png")
    if (Test-Path $battlePath) { Copy-Item $battlePath (Join-Path $bkpDir ("battle_" + $slug + ".png")) -Force }
    $canvas.Save($battlePath, [System.Drawing.Imaging.ImageFormat]::Png)
    $canvas.Dispose()

    # ---- portrait_face 128x128 : head + shoulders ----
    $faceSide = [int]($b[2] * 0.50)
    $faceW = [Math]::Min($faceSide, $b[2])
    $faceH = [Math]::Min([int]($b[3] * 0.55), $b[3])
    $faceX = $b[0] + [int](($b[2] - $faceW) / 2)
    $faceY = $b[1]
    $fc = New-Object System.Drawing.Bitmap(128, 128)
    $fg = [System.Drawing.Graphics]::FromImage($fc)
    $fg.Clear([System.Drawing.Color]::Transparent)
    $fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $fg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $fsc = [Math]::Min([double]124 / $faceW, [double]124 / $faceH)
    $fdw = [int]($faceW * $fsc); $fdh = [int]($faceH * $fsc)
    $fdx = [int]((128 - $fdw) / 2); $fdy = [int]((128 - $fdh) / 3)
    $frect = New-Object System.Drawing.Rectangle($fdx, $fdy, $fdw, $fdh)
    $fg.DrawImage($src, $frect, $faceX, $faceY, $faceW, $faceH, [System.Drawing.GraphicsUnit]::Pixel)
    $fg.Dispose()
    $facePath = Join-Path $outDir ("portrait_face_" + $slug + ".png")
    if (Test-Path $facePath) { Copy-Item $facePath (Join-Path $bkpDir ("portrait_face_" + $slug + ".png")) -Force }
    $fc.Save($facePath, [System.Drawing.Imaging.ImageFormat]::Png)
    $fc.Dispose()

    # ---- portrait 128x128 full body (kept in portrait_src for reference) ----
    $pc = New-Object System.Drawing.Bitmap(128, 128)
    $pg = [System.Drawing.Graphics]::FromImage($pc)
    $pg.Clear([System.Drawing.Color]::Transparent)
    $pg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $pg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $psc = [Math]::Min([double]118 / $b[2], [double]118 / $b[3])
    $pdw = [int]($b[2] * $psc); $pdh = [int]($b[3] * $psc)
    $prect = New-Object System.Drawing.Rectangle([int]((128 - $pdw) / 2), [int]((128 - $pdh) / 2), $pdw, $pdh)
    $pg.DrawImage($src, $prect, $b[0], $b[1], $b[2], $b[3], [System.Drawing.GraphicsUnit]::Pixel)
    $pg.Dispose()
    $pc.Save((Join-Path (Join-Path $root "assets\portrait_src") ("portrait_" + $slug + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $pc.Dispose()

    $src.Dispose()
    Write-Output ("{0}: battle {1} face {2}" -f $slug, $battlePath, $facePath)
}
Write-Output "done"
