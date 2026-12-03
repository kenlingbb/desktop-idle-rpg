Add-Type -AssemblyName System.Drawing
$files = @("D:\desktop-idle-rpg\assets\fx_dragon_coil.png", "D:\desktop-idle-rpg\assets\fx_charm.png")
foreach ($f in $files) {
  $b = [System.Drawing.Bitmap]::FromFile($f)
  $p = $b.GetPixel(0, 0)
  $c = $b.GetPixel([int]($b.Width/2), [int]($b.Height/2))
  Write-Output ($f + ' size=' + $b.Width + 'x' + $b.Height + ' cornerA=' + $p.A + ' centerA=' + $c.A)
  $b.Dispose()
}
