Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg"
$srcMon = "$root\assets\cn_src\cn_monster.png"
$srcBoss = "$root\assets\cn_src\cn_boss.png"

function Get-AlphaBBox($bmp) {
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
    if ($maxX -lt 0) { return @(0, 0, $w, $h) }
    return @($minX, $minY, ($maxX - $minX + 1), ($maxY - $minY + 1))
}

function Resize-Trimmed($srcPath, $outPath, $size) {
    $src = [System.Drawing.Bitmap]::FromFile($srcPath)
    $b = Get-AlphaBBox $src
    $canvas = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($canvas)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $avail = $size - 4
    $sc = [Math]::Min([double]$avail / $b[2], [double]$avail / $b[3])
    $dw = [int]($b[2] * $sc); $dh = [int]($b[3] * $sc)
    $dx = [int](($size - $dw) / 2); $dy = $size - $dh - 2
    $rect = New-Object System.Drawing.Rectangle($dx, $dy, $dw, $dh)
    $g.DrawImage($src, $rect, $b[0], $b[1], $b[2], $b[3], [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $canvas.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $canvas.Dispose()
    $src.Dispose()
    Write-Output ("{0} -> {1} ({2}x{2}) bbox {3}" -f (Split-Path $srcPath -Leaf), (Split-Path $outPath -Leaf), $size, ($b -join ","))
}

$bkp = "$root\assets\backup_r43"
New-Item -ItemType Directory -Force -Path $bkp | Out-Null
if (Test-Path "$root\assets\monster.png") { Copy-Item "$root\assets\monster.png" "$bkp\monster.png" -Force }
if (Test-Path "$root\assets\boss.png") { Copy-Item "$root\assets\boss.png" "$bkp\boss.png" -Force }

Resize-Trimmed $srcMon "$root\assets\monster.png" 64
Resize-Trimmed $srcBoss "$root\assets\boss.png" 128
Write-Output "monsters done"
