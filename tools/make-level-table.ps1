Add-Type -AssemblyName System.Drawing
$rows=@(
@("关卡","等级上限","升一级需求","单杀经验","每级只数","本关只数","一关≈升"),
@("1","4","69","5","14","8","0.58 级"),
@("5","8","93","6","16","17","1.10 级"),
@("10","13","136","9","16","21","1.39 级"),
@("20","23","294","18","17","25","1.53 级"),
@("30","33","634","39","17","28","1.72 级"),
@("40","43","1369","83","17","30","1.82 级"),
@("50","53","2955","178","17","30","1.81 级")
)
$W=900; $rowH=44; $H=90+$rows.Count*$rowH
$bmp=New-Object System.Drawing.Bitmap($W,$H)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(252,252,252))
$g.TextRenderingHint=[System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$title=New-Object System.Drawing.Font("Microsoft YaHei",20,[System.Drawing.FontStyle]::Bold)
$head=New-Object System.Drawing.Font("Microsoft YaHei",13,[System.Drawing.FontStyle]::Bold)
$body=New-Object System.Drawing.Font("Microsoft YaHei",13)
$g.DrawString("升级节奏表：等级上限 = 当前关卡 + 3",$title,[System.Drawing.Brushes]::Black,20,18)
$g.DrawString("单杀经验 = 升到下一级所需经验的 6%（≈17 只升一级）",$body,[System.Drawing.Brushes]::Gray,20,56)
$colW=@(70,110,135,120,120,120,140)
$x0=20
$y=86
for($r=0;$r -lt $rows.Count;$r++){
  $x=$x0
  for($c=0;$c -lt 7;$c++){
    $f= if($r -eq 0){$head}else{$body}
    $br= if($r -eq 0){[System.Drawing.Brushes]::Black}else{[System.Drawing.Brushes]::DarkSlateGray}
    $g.DrawString($rows[$r][$c],$f,$br,$x,$y+10)
    $x+=$colW[$c]
  }
  $pen=New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(225,225,225))
  $g.DrawLine($pen,$x0,$y+$rowH-8,$x0+($colW|Measure-Object -Sum).Sum,$y+$rowH-8)
  $y+=$rowH
}
$bmp.Save("D:\desktop-idle-rpg\docs\level_pacing.png")
