Add-Type -AssemblyName System.Drawing
$root = "D:\desktop-idle-rpg\assets"
$slugs = @("iron","wind","medic","dragon")
$bkp = "$root\backup_r43"
New-Item -ItemType Directory -Force -Path $bkp | Out-Null

# light cream outline so sprites keep a readable silhouette on a bright desktop wallpaper
$oR = 255; $oG = 246; $oB = 228; $oA = 232

foreach ($slug in $slugs) {
    $path = "$root\battle_$slug.png"
    if (-not (Test-Path $path)) { continue }
    Copy-Item $path "$bkp\battle_$slug.pre-outline.png" -Force
    $src = [System.Drawing.Bitmap]::FromFile($path)
    $w = $src.Width; $h = $src.Height
    $out = New-Object System.Drawing.Bitmap($w, $h)
    for ($y = 0; $y -lt $h; $y++) {
        for ($x = 0; $x -lt $w; $x++) {
            $c = $src.GetPixel($x, $y)
            if ($c.A -gt 118) { $out.SetPixel($x, $y, $c); continue }
            # transparent pixel: if any 4-neighbour is solid, paint the ring
            $solid = $false
            foreach ($d in @(@(1,0), @(-1,0), @(0,1), @(0,-1))) {
                $nx = $x + $d[0]; $ny = $y + $d[1]
                if ($nx -ge 0 -and $nx -lt $w -and $ny -ge 0 -and $ny -lt $h) {
                    if ($src.GetPixel($nx, $ny).A -gt 118) { $solid = $true; break }
                }
            }
            if ($solid) { $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($oA, $oR, $oG, $oB)) }
            else { $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0)) }
        }
    }
    $src.Dispose()
    $tmp = "$root\battle_$slug.tmp.png"
    $out.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
    $out.Dispose()
    Move-Item $tmp $path -Force
    Write-Output "outlined $slug"
}
Write-Output "outline done"
