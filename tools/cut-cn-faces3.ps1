Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg"
$srcDir = Join-Path $root "assets\cn_src"
$outDir = $root + "\assets"
$map = @(
    @{ slug = "iron";  file = "cn_iron.png"  },
    @{ slug = "wind";  file = "cn_wind.png"  },
    @{ slug = "medic"; file = "cn_medic.png" },
    @{ slug = "dragon";file = "cn_dragon.png"}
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
    $slug = $m.slug
    $src = [System.Drawing.Bitmap]::FromFile((Join-Path $srcDir $m.file))
    $b = Get-AlphaBBox $src
    $bx = $b[0]; $by = $b[1]; $bw = $b[2]; $bh = $b[3]
    $scanBottom = $by + [int]($bh * 0.45)

    # skin cluster inside the upper 45% of the character
    $sMinX = $bx + $bw; $sMaxX = -1; $sMinY = $scanBottom; $sMaxY = -1
    $n = 0
    for ($y = $by + 4; $y -lt $scanBottom; $y += 2) {
        for ($x = $bx; $x -lt ($bx + $bw); $x += 2) {
            $c = $src.GetPixel($x, $y)
            if ($c.A -le 24) { continue }
            $r = $c.R; $gg = $c.G; $bb = $c.B
            if ($r -gt 150 -and $r -gt $gg -and $gg -gt ($bb + 12) -and $bb -gt 60 -and $bb -lt 210) {
                $n++
                if ($x -lt $sMinX) { $sMinX = $x }
                if ($x -gt $sMaxX) { $sMaxX = $x }
                if ($y -lt $sMinY) { $sMinY = $y }
                if ($y -gt $sMaxY) { $sMaxY = $y }
            }
        }
    }
    if ($sMaxX -lt 0) {
        $sMinX = $bx + [int]($bw * 0.3); $sMaxX = $bx + [int]($bw * 0.7)
        Write-Output ("{0}: skin not found, fallback center" -f $slug)
    }
    $skinW = $sMaxX - $sMinX
    $cx = $sMinX + [int]($skinW / 2)
    $side = [int]($skinW * 3.2)
    $side = [Math]::Max($side, [int]($bh * 0.30))
    $side = [Math]::Min($side, [int]($bh * 0.62))
    $fx = $cx - [int]($side / 2)
    if ($fx -lt $bx) { $fx = $bx }
    if (($fx + $side) -gt ($bx + $bw)) { $fx = $bx + $bw - $side }
    $fy = $by

    $fc = New-Object System.Drawing.Bitmap(128, 128)
    $fg = [System.Drawing.Graphics]::FromImage($fc)
    $fg.Clear([System.Drawing.Color]::Transparent)
    $fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $fg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $frect = New-Object System.Drawing.Rectangle(0, 0, 128, 128)
    $fg.DrawImage($src, $frect, $fx, $fy, $side, $side, [System.Drawing.GraphicsUnit]::Pixel)
    $fg.Dispose()
    $fc.Save((Join-Path $outDir ("portrait_face_" + $slug + ".png")), [System.Drawing.Imaging.ImageFormat]::Png)
    $fc.Dispose()
    Write-Output ("{0}: skin px {1} x[{2},{3}] crop x{4} side{5}" -f $slug, $n, $sMinX, $sMaxX, $fx, $side)
    $src.Dispose()
}
Write-Output "faces3 done"
