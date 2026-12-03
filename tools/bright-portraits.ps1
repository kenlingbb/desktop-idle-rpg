Add-Type -AssemblyName System.Drawing

function MeanLum([System.Drawing.Bitmap]$b){
  $sum=0.0; $n=0
  for($y=0;$y -lt $b.Height;$y++){
    for($x=0;$x -lt $b.Width;$x++){
      $c=$b.GetPixel($x,$y)
      if($c.A -lt 40){ continue }
      $sum += 0.299*$c.R + 0.587*$c.G + 0.114*$c.B; $n++
    }
  }
  if($n -eq 0){ return 0 }
  return $sum/$n
}

function Brighten([string]$path,[double]$target){
  $src = [System.Drawing.Bitmap]::FromFile($path)
  $base = MeanLum $src
  # 用 gamma 反推：mean 近似随 gamma 变换（估一次线性拟合即可，128x128 足够）
  $g = 1.0
  if($base -gt 0){
    $g = [Math]::Log($target/255.0) / [Math]::Log([Math]::Max(0.02,$base/255.0))
  }
  if($g -lt 0.1){ $g = 0.1 }
  if($g -gt 3.0){ $g = 3.0 }

  $out = New-Object System.Drawing.Bitmap($src.Width,$src.Height,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  # 预计算 0..255 的 gamma 表
  $tbl = @{}
  for($i=0;$i -le 255;$i++){
    $tbl[$i] = [Math]::Min(255,[Math]::Max(0,[int](255.0*[Math]::Pow($i/255.0,$g))))
  }
  for($y=0;$y -lt $src.Height;$y++){
    for($x=0;$x -lt $src.Width;$x++){
      $c=$src.GetPixel($x,$y)
      if($c.A -eq 0){ $out.SetPixel($x,$y,[System.Drawing.Color]::Transparent); continue }
      $r=$tbl[[int]$c.R]; $gg=$tbl[[int]$c.G]; $b=$tbl[[int]$c.B]
      # 轻微保留对比：往原色回收 12%，避免发灰
      $r=[int]($r*0.88 + $c.R*0.12); $gg=[int]($gg*0.88 + $c.G*0.12); $b=[int]($b*0.88 + $c.B*0.12)
      # 饱和度 +18%（远离灰度的方向）
      $lum = 0.299*$r + 0.587*$gg + 0.114*$b
      $r=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($r-$lum)*1.18)))
      $gg=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($gg-$lum)*1.18)))
      $b=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($b-$lum)*1.18)))
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb($c.A,$r,$gg,$b))
    }
  }
  $out.Save($path,[System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
  $after = MeanLum ([System.Drawing.Bitmap]::FromFile($path))
  "{0}  亮度 {1:N1} -> {2:N1}  (gamma {3:N2})" -f (Split-Path $path -Leaf), $base, $after, $g
  $src.Dispose()
}

$dir = 'D:\desktop-idle-rpg\assets'
Brighten (Join-Path $dir 'portrait_iron.png')  140
Brighten (Join-Path $dir 'portrait_dragon.png') 140
Brighten (Join-Path $dir 'portrait_wind.png')  145
Brighten (Join-Path $dir 'portrait_medic.png') 158
