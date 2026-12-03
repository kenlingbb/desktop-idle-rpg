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

    # head band = top 22% of the character bbox
    $bandTop = $by
    $bandH = [int]($bh * 0.22)
    $counts = @()
    for ($x = $bx; $x -lt ($bx + $bw); $x++) {
        $n = 0
        for ($y = $bandTop; $y -lt ($bandTop + $bandH); $y += 2) {
            if ($src.GetPixel($x, $y).A -gt 24) { $n++ }
        }
        $counts += $n
    }
    # dense run = head (weapon shafts are thin, so they score low)
    $thr = [Math]::Max(2, [int]($bandH * 0.35 / 2))
    $bestStart = 0; $bestLen = 0; $curStart = -1; $curLen = 0
    for ($i = 0; $i -lt $counts.Count; $i++) {
        if ($counts[$i] -ge $thr) {
            if ($curStart -lt 0) { $curStart = $i; $curLen = 0 }
            $curLen++
            if ($curLen -gt $bestLen) { $bestLen = $curLen; $bestStart = $curStart }
        } else {
            $curStart = -1; $curLen = 0
        }
    }
    if ($bestLen -le 0) { $bestStart = [int]($bw / 4); $bestLen = [int]($bw / 2) }
    $headL = $bx + $bestStart
    $headW = $bestLen
    Write-Output ("{0}: bbox {1} head L{2} W{3}" -f $slug, ($b -join ","), $headL, $headW)

    # square crop: head centered, width 1.75x head width (head + shoulders), anchored at bbox top
    $side = [int]($headW * 1.75)
    $side = [Math]::Min($side, $bw)
    $side = [Math]::Min($side, [int]($bh * 0.62))
    $cx = $headL + [int]($headW / 2)
    $fx = $cx - [int]($side / 2)
    if ($fx -lt $bx) { $fx = $bx }
    if (($fx + $side) -gt ($bx + $bw)) { $fx = $bx + $bw - $side }
    $fy = $by
    $fh = $side

    $fc = New-Object System.Drawing.Bitmap(128, 128)
    $fg = [System.Drawing.Graphics]::FromImage($fc)
    $fg.Clear([System.Drawing.Color]::Transparent)
    $fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $fg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $target = 126
    $frect = New-Object System.Drawing.Rectangle(1, 1, $target, $target)
    $fg.DrawImage($src, $frect, $fx, $fy, $side, $fh, [System.Drawing.GraphicsUnit]::Pixel)
    $fg.Dispose()
    $facePath = Join-Path $outDir ("portrait_face_" + $slug + ".png")
    $fc.Save($facePath, [System.Drawing.Imaging.ImageFormat]::Png)
    $fc.Dispose()
    Write-Output ("{0}: face crop x{1} y{2} side{3}" -f $slug, $fx, $fy, $side)
    $src.Dispose()
}
Write-Output "faces done"
