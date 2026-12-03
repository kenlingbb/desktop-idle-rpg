Add-Type -AssemblyName System.Drawing
$ws = "C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ"
$files = @("$ws\ironA.png", "$ws\ironB.png")
$labels = @("A", "B")
$cell = 380
$pad = 20
$W = ($cell * $files.Count) + ($pad * ($files.Count + 1))
$H = $cell + 110

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 246, 242, 234))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality

$font = New-Object System.Drawing.Font("Arial", 16, [System.Drawing.FontStyle]::Bold)
$brush = [System.Drawing.Brushes]::Black
$border = New-Object System.Drawing.Pen([System.Drawing.Color]::Gray, 1)

for ($i = 0; $i -lt $files.Count; $i++) {
    $src = [System.Drawing.Bitmap]::FromFile($files[$i])
    Write-Output ("loaded {0}: {1}x{2}" -f $labels[$i], $src.Width, $src.Height)
    $x = $pad + $i * ($cell + $pad)
    $y = $pad

    $ratio = [Math]::Min([double]$cell / $src.Width, [double]$cell / $src.Height)
    $dw = [int]($src.Width * $ratio)
    $dh = [int]($src.Height * $ratio)
    $dx = $x + [int](($cell - $dw) / 2)
    $dy = $y + [int](($cell - $dh) / 2)

    $destRect = New-Object System.Drawing.Rectangle($dx, $dy, $dw, $dh)
    $g.DrawImage($src, $destRect, 0, 0, $src.Width, $src.Height, [System.Drawing.GraphicsUnit]::Pixel)

    # 64px
    $tw = 64; $th = 64
    $tx = $x + 8
    $ty = $y + $cell + 12
    $g.FillRectangle([System.Drawing.Brushes]::White, ($tx - 5), ($ty - 5), ($tw + 10), ($th + 10))
    $g.DrawRectangle($border, ($tx - 5), ($ty - 5), ($tw + 10), ($th + 10))
    $thumbRect = New-Object System.Drawing.Rectangle($tx, $ty, $tw, $th)
    $g.DrawImage($src, $thumbRect, 0, 0, $src.Width, $src.Height, [System.Drawing.GraphicsUnit]::Pixel)

    $g.DrawString($labels[$i], $font, $brush, ($tx + 80), ($ty + 20))
    $src.Dispose()
}

$g.Dispose()
$bmp.Save("$ws\iron_compare2.png", [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved iron_compare2.png"
