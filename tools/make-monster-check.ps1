Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg\assets"
$items = @(
    @{ path = "$root\monster.png"; label = "monster 64"; zoom = 3 },
    @{ path = "$root\boss.png"; label = "boss 128"; zoom = 2 },
    @{ path = "$root\battle_iron.png"; label = "iron 64"; zoom = 3 },
    @{ path = "$root\battle_wind.png"; label = "wind 64"; zoom = 3 },
    @{ path = "$root\battle_medic.png"; label = "medic 64"; zoom = 3 },
    @{ path = "$root\battle_dragon.png"; label = "dragon 64"; zoom = 3 }
)
$cell = 210
$cols = 3
$rows = 2
$W = $cols * $cell + 30
$H = $rows * ($cell + 30) + 20
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
# checkerboard so transparent outline is visible like a desktop
for ($y = 0; $y -lt $H; $y += 20) {
    for ($x = 0; $x -lt $W; $x += 20) {
        $c = if (((($x / 20) + ($y / 20)) % 2) -eq 0) { [System.Drawing.Color]::FromArgb(255, 236, 232, 224) } else { [System.Drawing.Color]::FromArgb(255, 214, 214, 218) }
        $g.FillRectangle((New-Object System.Drawing.SolidBrush($c)), $x, $y, 20, 20)
    }
}
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$font = New-Object System.Drawing.Font("Arial", 11, [System.Drawing.FontStyle]::Bold)

for ($i = 0; $i -lt $items.Count; $i++) {
    $it = $items[$i]
    $col = $i % $cols
    $row = [int][Math]::Floor($i / $cols)
    $x = 15 + $col * $cell
    $y = 10 + $row * ($cell + 30)
    $img = [System.Drawing.Image]::FromFile($it.path)
    $show = [int]($img.Width * $it.zoom / 2)
    $dx = $x + [int](($cell - $show) / 2)
    $ry = $y + 10
    $dst = New-Object System.Drawing.Rectangle($dx, $ry, $show, $show)
    $g.DrawImage($img, $dst, 0, 0, $img.Width, $img.Height, [System.Drawing.GraphicsUnit]::Pixel)
    $img.Dispose()
    $g.DrawString($it.label, $font, [System.Drawing.Brushes]::Black, $x, ($ry + $show + 4))
}
$g.Dispose()
$outPath = "C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ\monster_boss_check.png"
$bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved monster_boss_check.png"
