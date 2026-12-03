# 给四职业出手特效加一圈「深色外发光」
# 目的：桌面是透明窗，壁纸可能是浅色的；浅色特效直接叠在浅壁上会糊掉，
# 加一层深色柔边外发光后，无论深浅壁纸都能看清。
# 做法：对 alpha 通道做 2 像素膨胀 → 得到描边范围 → 下面铺一层半透明黑 → 原图再叠上去。
Add-Type -AssemblyName System.Drawing

$names = @('iron', 'wind', 'medic', 'dragon')
$dir = 'D:\desktop-idle-rpg\assets'
$bak = Join-Path $dir 'fx_backup'
if (!(Test-Path $bak)) { New-Item -ItemType Directory -Path $bak | Out-Null }

foreach ($n in $names) {
  $src = Join-Path $dir "fx_$n.png"
  Copy-Item -LiteralPath $src -Destination (Join-Path $bak "fx_$n.png") -Force

  $img = [System.Drawing.Bitmap]::FromFile($src)
  $w = $img.Width; $h = $img.Height
  $alphas = New-Object 'int[,]' $w, $h
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) { $alphas[$x, $y] = $img.GetPixel($x, $y).A }
  }
  $img.Dispose()

  # 膨胀 2 像素：取 5x5 邻域里最大的 alpha
  $out = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $srcImg = [System.Drawing.Bitmap]::FromFile($src)
  $R = 2
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) {
      $mx = 0
      for ($dy = -$R; $dy -le $R; $dy++) {
        $yy = $y + $dy
        if ($yy -lt 0 -or $yy -ge $h) { continue }
        for ($dx = -$R; $dx -le $R; $dx++) {
          $xx = $x + $dx
          if ($xx -lt 0 -or $xx -ge $w) { continue }
          $v = $alphas[$xx, $yy]
          if ($v -gt $mx) { $mx = $v }
        }
      }
      # 描边的黑边强度：膨胀范围里、原图几乎没有 alpha 的地方才补黑，避免糊住图案本身
      $px = $srcImg.GetPixel($x, $y)
      $own = $px.A
      $edgeAlpha = [int]([Math]::Max(0, ($mx - $own)) * 0.85 + ($mx * 0.10))
      if ($edgeAlpha -gt 200) { $edgeAlpha = 200 }
      $sh = $edgeAlpha / 255.0
      $a = $own / 255.0
      $outA = $a + $sh * (1 - $a)
      if ($outA -le 0) { $out.SetPixel($x, $y, [System.Drawing.Color]::Transparent); continue }
      $r = [int](($px.R * $a) / $outA)
      $g = [int](($px.G * $a) / $outA)
      $b = [int](($px.B * $a) / $outA)
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb([int]($outA * 255), $r, $g, $b))
    }
  }
  $srcImg.Dispose()
  $out.Save($src, [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
  "$n done"
}
