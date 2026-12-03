Add-Type -AssemblyName System.Drawing

function Measure-Lum([System.Drawing.Bitmap]$b){
  $sum=0.0; $n=0
  for($y=0;$y -lt $b.Height;$y++){
    for($x=0;$x -lt $b.Width;$x++){
      $c=$b.GetPixel($x,$y)
      if($c.A -lt 40){ continue }
      $sum += 0.299*$c.R + 0.587*$c.G + 0.114*$c.B; $n++
    }
  }
  if($n -eq 0){ return 0.0 }
  return $sum/$n
}

function Load-Lum([string]$p){
  $b=[System.Drawing.Bitmap]::FromFile($p)
  $v=Measure-Lum $b
  $b.Dispose()
  return $v
}

function Apply-Gamma([string]$inPath,[string]$outPath,[double]$g){
  $src=New-Object System.Drawing.Bitmap($inPath)
  $w=$src.Width; $h=$src.Height
  $out=New-Object System.Drawing.Bitmap($w,$h,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)

  [int[]]$tbl = New-Object 'int[]' 256
  for($i=0;$i -lt 256;$i++){
    $v = 255.0*[Math]::Pow($i/255.0,$g)
    if($v -gt 255){$v=255}
    if($v -lt 0){$v=0}
    $tbl[$i]=[int]$v
  }

  for($y=0;$y -lt $h;$y++){
    for($x=0;$x -lt $w;$x++){
      $c=$src.GetPixel($x,$y)
      if($c.A -eq 0){ continue }
      $r=$tbl[[int]$c.R]; $gg=$tbl[[int]$c.G]; $b=$tbl[[int]$c.B]
      $r=[int]($r*0.88 + $c.R*0.12); $gg=[int]($gg*0.88 + $c.G*0.12); $b=[int]($b*0.88 + $c.B*0.12)
      $lum = 0.299*$r + 0.587*$gg + 0.114*$b
      $r=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($r-$lum)*1.18)))
      $gg=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($gg-$lum)*1.18)))
      $b=[Math]::Min(255,[Math]::Max(0,[int]($lum + ($b-$lum)*1.18)))
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb($c.A,$r,$gg,$b))
    }
  }
  $src.Dispose()
  $out.Save($outPath,[System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
}

function Tune([string]$path,[double]$target){
  $name=[System.IO.Path]::GetFileName($path)
  $base=Load-Lum $path
  $g=1.0
  if($base -gt 0){ $g=[Math]::Log($target/255.0)/[Math]::Log([Math]::Max(0.02,$base/255.0)) }
  $tmp=[System.IO.Path]::Combine($env:TEMP,"lit_tmp.png")
  $best=$g
  for($k=0;$k -lt 3;$k++){
    Apply-Gamma $path $tmp $g
    $m=Load-Lum $tmp
    if([Math]::Abs($m-$target) -lt 3){ $best=$g; break }
    $g = $g * ([Math]::Log($target/255.0)/[Math]::Log([Math]::Max(0.02,$m/255.0)))
    if($g -lt 0.2){$g=0.2}; if($g -gt 2.5){$g=2.5}
    $best=$g
  }
  Apply-Gamma $path $tmp $best
  Copy-Item -LiteralPath $tmp -Destination $path -Force
  $after=Load-Lum $path
  "{0,-22} {1,6:N1} -> {2,6:N1}   gamma={3:N2}" -f $name,$base,$after,$best
}

Tune 'D:\desktop-idle-rpg\assets\portrait_iron.png'   145
Tune 'D:\desktop-idle-rpg\assets\portrait_dragon.png' 145
Tune 'D:\desktop-idle-rpg\assets\portrait_wind.png'   148
Tune 'D:\desktop-idle-rpg\assets\portrait_medic.png'  162
