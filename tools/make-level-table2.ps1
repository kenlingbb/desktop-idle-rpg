Add-Type -AssemblyName System.Drawing
$rows=@(
@("关卡","等级上限","升一级需求","单杀经验","每级只数","本关只数","一关≈升"),
@("1","4","69","3","23","14","0.61 级"),
@("5","8","93","4","24","28","1.20 级"),
@("9","12","126","6","21","33","1.57 级"),
@("19","22","272","11","25","40","1.62 级"),
@("29","32","587","24","25","44","1.80 级"),
@("39","42","1267","51","25","46","1.85 级"),
@("49","52","2736","110","25","46","1.85 级")
)
$W=940; $rowH=44; $H=150+$rows.Count*$rowH
$bmp=New-Object System.Drawing.Bitmap($W,$H)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(252,252,252))
$g.TextRenderingHint=[System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$title=New-Object System.Drawing.Font("Microsoft YaHei",20,[System.Drawing.FontStyle]::Bold)
$head=New-Object System.Drawing.Font("Microsoft YaHei",13,[System.Drawing.FontStyle]::Bold)
$body=New-Object System.Drawing.Font("Microsoft YaHei",13)
$small=New-Object System.Drawing.Font("Microsoft YaHei",11)
$g.DrawString("升级节奏表 v2：一关更长，升级更慢",$title,[System.Drawing.Brushes]::Black,20,18)
$g.DrawString("单杀经验 = 升到下一级所需经验的 4%（约 25 只升一级）｜小怪血量 64→180（3~5 刀一只）",$body,[System.Drawing.Brushes]::Gray,20,58)
$g.DrawString("每关 14~46 只（原 8~30）；1→30 级：裸装约 60 分钟 / 装备成型约 34 分钟，需推到第 27 关",$small,[System.Drawing.Brushes]::DimGray,20,88)
$colW=@(70,110,135,120,120,120,140)
$x0=20
$y=128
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
$bmp.Save("D:\desktop-idle-rpg\docs\level_pacing_v2.png")
