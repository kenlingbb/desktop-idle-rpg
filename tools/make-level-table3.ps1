Add-Type -AssemblyName System.Drawing
$rows=@(
@("关卡","单关时长","本关只数","单只挨刀","小怪血量","单杀金币","累计到本关"),
@("1","7 分钟","195","2","44","6","0.1 小时"),
@("5","13 分钟","404","2","62","9","0.8 小时"),
@("9","28 分钟","559","3","121","16","2.3 小时"),
@("13","66 分钟","966","4","198","23","5.1 小时"),
@("17","2 小时","1803","4","235","24","11.4 小时"),
@("22","5 小时","2990","6","421","38","1.1 天"),
@("27","12.4 小时","6378","7","572","46","3 天"),
@("32","30 小时","12000","9","838","61","7.1 天"),
@("47","33.3 小时","12000","10","1277","72","27.1 天"),
@("77","33.3 小时","12000","10","1966","77","66.3 天")
)
$W=1000; $rowH=42; $H=170+$rows.Count*$rowH
$bmp=New-Object System.Drawing.Bitmap($W,$H)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(252,252,252))
$g.TextRenderingHint=[System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$title=New-Object System.Drawing.Font("Microsoft YaHei",20,[System.Drawing.FontStyle]::Bold)
$body=New-Object System.Drawing.Font("Microsoft YaHei",13)
$head=New-Object System.Drawing.Font("Microsoft YaHei",12,[System.Drawing.FontStyle]::Bold)
$small=New-Object System.Drawing.Font("Microsoft YaHei",11)
$g.DrawString("升级节奏表 v3：单关时长指数曲线（等级 = 关卡 + 3）",$title,[System.Drawing.Brushes]::Black,20,16)
$g.DrawString("单关目标 = 6.5 分钟 × 1.2^(关卡-1)，第 33 关起封顶（12000 只 × 10 刀 ≈ 33 小时）",$body,[System.Drawing.Brushes]::Gray,20,56)
$g.DrawString("只数只涨不跌（封顶后恒为 12000 只），耐打度靠小怪血量随关卡抬；BOSS 关（10/20/30…）先清 3 波小怪再打 BOSS",$small,[System.Drawing.Brushes]::DimGray,20,72)
$g.DrawString("1→10 级 ≈ 89 分钟｜10→30 级 ≈ 70 小时｜30→50 级 ≈ 24 天｜50→80 级 ≈ 39 天",$small,[System.Drawing.Brushes]::DimGray,20,92)
$colW=@(70,120,120,110,110,110,140)
$x0=20
$y=124
for($r=0;$r -lt $rows.Count;$r++){
  $x=$x0
  for($c=0;$c -lt 7;$c++){
    $f= if($r -eq 0){$head}else{$body}
    $br= if($r -eq 0){[System.Drawing.Brushes]::Black}else{[System.Drawing.Brushes]::DarkSlateGray}
    $g.DrawString($rows[$r][$c],$f,$br,$x,$y+9)
    $x+=$colW[$c]
  }
  $pen=New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(225,225,225))
  $g.DrawLine($pen,$x0,$y+$rowH-8,$x0+($colW|Measure-Object -Sum).Sum,$y+$rowH-8)
  $y+=$rowH
}
$bmp.Save("D:\desktop-idle-rpg\docs\level_pacing_v3.png")


