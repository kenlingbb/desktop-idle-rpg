Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg"
$srcPath = "$root\assets\cn_src\cn_monster.png"
$raw = [System.Drawing.Bitmap]::FromFile($srcPath)
$bmp = New-Object System.Drawing.Bitmap($raw.Width, $raw.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g0 = [System.Drawing.Graphics]::FromImage($bmp)
$g0.DrawImage($raw, 0, 0, $raw.Width, $raw.Height)
$g0.Dispose()
$raw.Dispose()
$w = $bmp.Width; $h = $bmp.Height

# flood fill from borders over near-white / low-saturation pixels
$visited = New-Object 'bool[]' ($w * $h)
$stack = New-Object System.Collections.Generic.Stack[int]
for ($x = 0; $x -lt $w; $x++) { $stack.Push($x); $stack.Push(($h - 1) * $w + $x) }
for ($y = 0; $y -lt $h; $y++) { $stack.Push($y * $w); $stack.Push($y * $w + $w - 1) }

function Is-Bg($c) {
    $mx = [Math]::Max($c.R, [Math]::Max($c.G, $c.B))
    $mn = [Math]::Min($c.R, [Math]::Min($c.G, $c.B))
    $lum = 0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B
    return ($lum -ge 200 -and ($mx - $mn) -le 40)
}

$cleared = 0
while ($stack.Count -gt 0) {
    $idx = $stack.Pop()
    if ($visited[$idx]) { continue }
    $visited[$idx] = $true
    $x = $idx % $w; $y = [int][Math]::Floor($idx / $w)
    $c = $bmp.GetPixel($x, $y)
    if (-not (Is-Bg $c)) { continue }
    $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, $c.R, $c.G, $c.B))
    $cleared++
    if ($x -gt 0) { $stack.Push($idx - 1) }
    if ($x -lt $w - 1) { $stack.Push($idx + 1) }
    if ($y -gt 0) { $stack.Push($idx - $w) }
    if ($y -lt $h - 1) { $stack.Push($idx + $w) }
}
Write-Output "cleared $cleared px"

$bmp.Save("$root\assets\cn_src\cn_monster_cut.png", [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved cn_monster_cut.png"
