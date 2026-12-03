Add-Type -AssemblyName System.Drawing
$ws = "C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ"
$assetRoot = "D:\desktop-idle-rpg\assets"

# four typeface candidates
$variants = @(
    @{ key = 'kai';  fam = '汉仪劲楷简';         label = 'A 楷体（汉仪劲楷简）' },
    @{ key = 'li';   fam = '汉仪小隶书简';       label = 'B 隶书（汉仪小隶书简）' },
    @{ key = 'xk';   fam = '华文行楷';           label = 'C 行楷（华文行楷）' },
    @{ key = 'song'; fam = '方正小标宋简体';     label = 'D 宋体（方正小标宋简体）' }
)

$PW = 264; $PH = 476;      # 2x of 132x238
$scale = 2

$gold = [System.Drawing.Color]::FromArgb(255, 232, 209, 154)
$goldDim = [System.Drawing.Color]::FromArgb(255, 200, 176, 128)
$panelBg = [System.Drawing.Color]::FromArgb(255, 32, 37, 46)
$border = [System.Drawing.Color]::FromArgb(255, 92, 84, 68)
$white = [System.Drawing.Color]::FromArgb(255, 240, 240, 240)

function New-Font($fam, $size, $style) {
    try { return New-Object System.Drawing.Font($fam, $size, $style) }
    catch { return New-Object System.Drawing.Font("Microsoft YaHei", $size, $style) }
}

function Draw-Panel($g, $fam, $ox, $oy) {
    # panel body
    $bg = New-Object System.Drawing.SolidBrush($panelBg)
    $g.FillRectangle($bg, $ox, $oy, $PW, $PH)
    $pen = New-Object System.Drawing.Pen($border, 2)
    $g.DrawRectangle($pen, $ox, $oy, $PW, $PH)
    $bg.Dispose(); $pen.Dispose()

    # ---- character name (18px, italic bold) with flame behind ----
    $fName = New-Font $fam (18 * $scale) ([System.Drawing.FontStyle]::Bold -bor [System.Drawing.FontStyle]::Italic)
    $flamePath = Join-Path $assetRoot 'fx_name_flame.png'
    $nameStr = '隐龙'
    $size = $g.MeasureString($nameStr, $fName)
    $nameX = $ox + 14; $nameY = $oy - 26
    if (Test-Path $flamePath) {
        $fl = [System.Drawing.Image]::FromFile($flamePath)
        $g.DrawImage($fl, (New-Object System.Drawing.Rectangle(($nameX - 10), ($nameY + 6), [int]($size.Width + 20), 54)), 0, 0, $fl.Width, $fl.Height, [System.Drawing.GraphicsUnit]::Pixel)
        $fl.Dispose()
    }
    $sb = New-Object System.Drawing.SolidBrush($white)
    $g.DrawString($nameStr, $fName, $sb, $nameX, $nameY)
    $sb.Dispose()
    $fName.Dispose()

    # ---- level, right aligned, same baseline as name ----
    $fLv = New-Font $fam (10 * $scale) ([System.Drawing.FontStyle]::Bold)
    $lvStr = 'Lv.88'
    $lvSize = $g.MeasureString($lvStr, $fLv)
    $lvX = $ox + $PW - 16 - $lvSize.Width
    $lvY = $nameY + ($size.Height - $lvSize.Height)
    $sbLv = New-Object System.Drawing.SolidBrush($gold)
    $g.DrawString($lvStr, $fLv, $sbLv, $lvX, $lvY)
    $sbLv.Dispose(); $fLv.Dispose()

    # ---- portrait block ----
    $px = $ox + 14; $py = $oy + 36
    $pb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 247, 242, 230))
    $g.FillRectangle($pb, $px, $py, 64, 64)
    $pb.Dispose()
    $face = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'portrait_face_dragon.png'))
    $g.DrawImage($face, (New-Object System.Drawing.Rectangle($px, $py, 64, 64)), 0, 0, 128, 128, [System.Drawing.GraphicsUnit]::Pixel)
    $face.Dispose()

    # ---- player name + power ----
    $fBody$fBody$fNum$fTeam = New-Font $fam (7.5 * $scale) ([System.Drawing.FontStyle]::Regular)
    $sbT = New-Object System.Drawing.SolidBrush($white)
    $g.DrawString('凌小胖', $fBody, $sbT, ($px + 74), ($py + 2))
    $sbT.Dispose()
    $fPow$fBody$fNum$fTeam = New-Font $fam (7.5 * $scale) ([System.Drawing.FontStyle]::Regular)
    $sbDim = New-Object System.Drawing.SolidBrush($goldDim)
    $g.DrawString('战力 2.7K', $fPow, $sbDim, ($px + 74), ($py + 22))
    $sbDim.Dispose(); $fPow.Dispose()

    # ---- stats row ----
    $sbG = New-Object System.Drawing.SolidBrush($gold)
    $g.DrawString('击拳 112.6K', $fBody, $sbG, ($ox + 14), ($py + 74))
    $st = $g.MeasureString('击拳 112.6K', $fBody)
    $g.DrawString('金币 1.2M', $fBody, $sbG, ($ox + 14 + $st.Width + 12), ($py + 74))
    $sbG.Dispose()

    # ---- bars ----
    $barX = $ox + 14; $barW = $PW - 28
    $barY1 = $py + 100; $barY2 = $py + 118
    $gb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 58, 64, 74))
    $g.FillRectangle($gb, $barX, $barY1, $barW, 12)
    $g.FillRectangle($gb, $barX, $barY2, $barW, 12)
    $gb.Dispose()
    $green = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 96, 186, 96))
    $blue = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 86, 150, 214))
    $g.FillRectangle($green, $barX, $barY1, [int]($barW * 0.98), 12)
    $g.FillRectangle($blue, $barX, $barY2, [int]($barW * 0.81), 12)
    $green.Dispose(); $blue.Dispose()

    $fNum$fNum$fTeam = New-Font $fam (7.5 * $scale) ([System.Drawing.FontStyle]::Regular)
    $sbNum = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 236, 236, 236))
    $g.DrawString('931/950', $fNum, $sbNum, ($barX + $barW - 60), ($barY1 - 2))
    $g.DrawString('35443/43678', $fNum, $sbNum, ($barX + $barW - 92), ($barY2 - 2))
    $sbNum.Dispose()

    # ---- stage ----
    $sbStage = New-Object System.Drawing.SolidBrush($gold)
    $g.DrawString('第 27 关 · 27/27', $fBody, $sbStage, ($ox + 14), ($barY2 + 24))
    $sbStage.Dispose()

    # ---- button ----
    $btnY = $barY2 + 58
    $btnBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 176, 138, 74))
    $g.FillRectangle($btnBrush, $barX, $btnY, $barW, 34)
    $btnBrush.Dispose()
    $bx = $barX + [int](($barW - $g.MeasureString('挑战下一关', $fBody).Width) / 2)
    $sbBtn = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 34, 28, 20))
    $g.DrawString('挑战下一关', $fBody, $sbBtn, $bx, ($btnY + 6))
    $sbBtn.Dispose()

    # ---- potions / bag ----
    $sbP = New-Object System.Drawing.SolidBrush($goldDim)
    $g.DrawString('红瓶 ×2', $fBody, $sbP, $barX, ($btnY + 46))
    $g.DrawString('蓝瓶 ×2', $fBody, $sbP, ($ox + 148), ($btnY + 46))
    $g.DrawString('背包 2/12', $fBody, $sbP, $barX, ($btnY + 70))
    $sbP.Dispose()

    $fTeam$fTeam = New-Font $fam (7.5 * $scale) ([System.Drawing.FontStyle]::Regular)
    $sbTeam = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 150, 150, 150))
    $g.DrawString('队伍：未组队 · 点击组队', $fTeam, $sbTeam, $barX, ($btnY + 100))
    $sbTeam.Dispose(); $fTeam.Dispose()
    $fBody.Dispose()
}

# ---------- contact sheet ----------
$gap = 26
$sheetW = $variants.Count * ($PW + $gap) + $gap
$sheetH = 40 + $PH + 40
$bmp = New-Object System.Drawing.Bitmap($sheetW, $sheetH)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 236, 232, 224))
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

$fLabel = New-Object System.Drawing.Font('Microsoft YaHei', 13, [System.Drawing.FontStyle]::Bold)
for ($i = 0; $i -lt $variants.Count; $i++) {
    $v = $variants[$i]
    $ox = $gap + $i * ($PW + $gap)
    $oy = 40
    Draw-Panel $g $v.fam $ox $oy
    $g.DrawString($v.label, $fLabel, [System.Drawing.Brushes]::Black, $ox, ($oy + $PH + 8))
}
$g.Dispose()
$out1 = Join-Path $ws 'hud_font_compare.png'
$bmp.Save($out1, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved hud_font_compare.png"

# ---------- single full-screen mock with 楷体 at 1x ----------
$W = 460; $H = 340
$fb = New-Object System.Drawing.Bitmap($W, $H)
$fg = [System.Drawing.Graphics]::FromImage($fb)
$fg.Clear([System.Drawing.Color]::FromArgb(255, 246, 244, 240))
$fg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$hero = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'battle_dragon.png'))
$fg.DrawImage($hero, (New-Object System.Drawing.Rectangle(196, 220, 96, 96)), 0, 0, 64, 64, [System.Drawing.GraphicsUnit]::Pixel)
$hero.Dispose()
$mon = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'monster.png'))
$fg.DrawImage($mon, (New-Object System.Drawing.Rectangle(96, 250, 72, 72)), 0, 0, 64, 64, [System.Drawing.GraphicsUnit]::Pixel)
$mon.Dispose()

# panel at 1x -> draw the 2x panel scaled down into place
$panelX = 322; $panelY = 102
$tmp = New-Object System.Drawing.Bitmap($PW, $PH)
$tg = [System.Drawing.Graphics]::FromImage($tmp)
$tg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$tg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
Draw-Panel $tg '汉仪劲楷简' 0 0
$tg.Dispose()
$fg.DrawImage($tmp, (New-Object System.Drawing.Rectangle($panelX, $panelY, 132, 238)), 0, 0, $PW, $PH, [System.Drawing.GraphicsUnit]::Pixel)
$tmp.Dispose()
$fg.Dispose()
$out2 = Join-Path $ws 'hud_font_full_kai.png'
$fb.Save($out2, [System.Drawing.Imaging.ImageFormat]::Png)
$fb.Dispose()
Write-Output "saved hud_font_full_kai.png"
