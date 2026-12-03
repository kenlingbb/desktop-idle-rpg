Add-Type -AssemblyName System.Drawing
$ws = "C:\Users\kenli\AppData\Local\Doubao\User Data\Default\.doubao\agent_mode\workspace\.sessions\38457047647743234\agents\m_0cwGilTqVoJ"
$assetRoot = "D:\desktop-idle-rpg\assets"

$variants = @(
    @{ fam = '汉仪劲楷简';     label = 'A 楷体（汉仪劲楷简）' },
    @{ fam = '汉仪小隶书简';   label = 'B 隶书（汉仪小隶书简）' },
    @{ fam = '华文行楷';       label = 'C 行楷（华文行楷）' },
    @{ fam = '方正小标宋简体'; label = 'D 宋体（方正小标宋简体）' }
)

$PW = 264; $PH = 476; $sc = 2
$pad = 14
$gold = [System.Drawing.Color]::FromArgb(255, 232, 209, 154)
$goldDim = [System.Drawing.Color]::FromArgb(255, 200, 176, 128)
$panelBg = [System.Drawing.Color]::FromArgb(255, 32, 37, 46)
$border = [System.Drawing.Color]::FromArgb(255, 92, 84, 68)
$white = [System.Drawing.Color]::FromArgb(255, 240, 240, 240)
$grey = [System.Drawing.Color]::FromArgb(255, 152, 152, 152)

function New-Font($fam, $size, $style) {
    try { return New-Object System.Drawing.Font($fam, $size, $style) }
    catch { return New-Object System.Drawing.Font("Microsoft YaHei", $size, $style) }
}

function Fit-Font($g, $fam, $size, $style, $text, $maxW) {
    $sz = $size
    while ($sz -gt 5) {
        $f = New-Font $fam $sz $style
        if ($g.MeasureString($text, $f).Width -le $maxW) { return @($f, $sz) }
        $f.Dispose()
        $sz = $sz - 0.5
    }
    return @((New-Font $fam 5 $style), 5)
}

function Draw-Panel($g, $fam, $ox, $oy) {
    $bg = New-Object System.Drawing.SolidBrush($panelBg)
    $g.FillRectangle($bg, $ox, $oy, $PW, $PH)
    $pen = New-Object System.Drawing.Pen($border, 2)
    $g.DrawRectangle($pen, $ox, $oy, $PW, $PH)
    $bg.Dispose(); $pen.Dispose()

    $contentW = $PW - $pad * 2

    # ---- name + flame + level ----
    $fName = New-Font $fam (18 * $sc) ([System.Drawing.FontStyle]::Bold -bor [System.Drawing.FontStyle]::Italic)
    $nameStr = '隐龙'
    $nameSize = $g.MeasureString($nameStr, $fName)
    $nameX = $ox + $pad; $nameY = $oy - 24
    $flamePath = Join-Path $assetRoot 'fx_name_flame.png'
    if (Test-Path $flamePath) {
        $fl = [System.Drawing.Image]::FromFile($flamePath)
        $g.DrawImage($fl, (New-Object System.Drawing.Rectangle(($nameX - 8), ($nameY + 10), [int]($nameSize.Width + 20), 46)), 0, 0, $fl.Width, $fl.Height, [System.Drawing.GraphicsUnit]::Pixel)
        $fl.Dispose()
    }
    $sbW = New-Object System.Drawing.SolidBrush($white)
    $g.DrawString($nameStr, $fName, $sbW, $nameX, $nameY)
    $sbW.Dispose(); $fName.Dispose()

    $fLv = New-Font $fam (10 * $sc) ([System.Drawing.FontStyle]::Bold)
    $lvStr = 'Lv.88'
    $lvSize = $g.MeasureString($lvStr, $fLv)
    $sbGold = New-Object System.Drawing.SolidBrush($gold)
    $g.DrawString($lvStr, $fLv, $sbGold, ($ox + $PW - $pad - $lvSize.Width), ($nameY + $nameSize.Height - $lvSize.Height))
    $fLv.Dispose()

    # ---- portrait ----
    $px = $ox + $pad; $py = $oy + 30
    $side = 60
    $pb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 247, 242, 230))
    $g.FillRectangle($pb, $px, $py, $side, $side)
    $pb.Dispose()
    $face = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'portrait_face_dragon.png'))
    $g.DrawImage($face, (New-Object System.Drawing.Rectangle($px, $py, $side, $side)), 0, 0, 128, 128, [System.Drawing.GraphicsUnit]::Pixel)
    $face.Dispose()

    # ---- right column of portrait: player name / power ----
    $colX = $px + $side + 10
    $colW = $ox + $PW - $pad - $colX
    $r1, $s1 = Fit-Font $g $fam (11 * $sc) ([System.Drawing.FontStyle]::Bold) '凌小胖' $colW
    $sbW2 = New-Object System.Drawing.SolidBrush($white)
    $g.DrawString('凌小胖', $r1, $sbW2, $colX, ($py + 2))
    $sbW2.Dispose(); $r1.Dispose()
    $r2, $s2 = Fit-Font $g $fam (10 * $sc) ([System.Drawing.FontStyle]::Regular) '战力 2.7K' $colW
    $sbDim = New-Object System.Drawing.SolidBrush($goldDim)
    $g.DrawString('战力 2.7K', $r2, $sbDim, $colX, ($py + 6 + $s1 * 1.35))
    $sbDim.Dispose(); $r2.Dispose()

    $y = $oy + 30 + $side + 16

    # ---- stats row: two fitted halves ----
    $halfW = ($contentW - 12) / 2
    $fA, $za = Fit-Font $g $fam (10 * $sc) ([System.Drawing.FontStyle]::Regular) '击拳 112.6K' $halfW
    $g.DrawString('击拳 112.6K', $fA, $sbGold, ($ox + $pad), $y)
    $fA.Dispose()
    $fB, $zb = Fit-Font $g $fam (10 * $sc) ([System.Drawing.FontStyle]::Regular) '金币 1.2M' $halfW
    $g.DrawString('金币 1.2M', $fB, $sbGold, ($ox + $pad + $halfW + 12), $y)
    $fB.Dispose()
    $y = $y + ([Math]::Max($za, $zb) * 1.4) + 8

    # ---- bars with numbers ----
    $barH = 12
    $fNum, $zn = Fit-Font $g $fam (7.5 * $sc) ([System.Drawing.FontStyle]::Regular) '35443/43678' ($contentW - 12)
    $sbNum = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 236, 236, 236))
    $gb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 58, 64, 74))
    $g.FillRectangle($gb, ($ox + $pad), $y, $contentW, $barH)
    $green = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 96, 186, 96))
    $g.FillRectangle($green, ($ox + $pad), $y, [int]($contentW * 0.98), $barH)
    $green.Dispose()
    $t1 = '931/950'
    $g.DrawString($t1, $fNum, $sbNum, ($ox + $PW - $pad - 6 - $g.MeasureString($t1, $fNum).Width), ($y - $zn * 0.9))
    $y = $y + $barH + 14
    $g.FillRectangle($gb, ($ox + $pad), $y, $contentW, $barH)
    $blue = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 86, 150, 214))
    $g.FillRectangle($blue, ($ox + $pad), $y, [int]($contentW * 0.81), $barH)
    $blue.Dispose()
    $t2 = '35443/43678'
    $g.DrawString($t2, $fNum, $sbNum, ($ox + $PW - $pad - 6 - $g.MeasureString($t2, $fNum).Width), ($y - $zn * 0.9))
    $gb.Dispose(); $sbNum.Dispose(); $fNum.Dispose()
    $y = $y + $barH + 14

    # ---- stage ----
    $fSt, $zs = Fit-Font $g $fam (10 * $sc) ([System.Drawing.FontStyle]::Regular) '第 27 关 · 27/27' $contentW
    $g.DrawString('第 27 关 · 27/27', $fSt, $sbGold, ($ox + $pad), $y)
    $fSt.Dispose()
    $y = $y + $zs * 1.5 + 6

    # ---- button ----
    $btnH = 34
    $btnBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 176, 138, 74))
    $g.FillRectangle($btnBrush, ($ox + $pad), $y, $contentW, $btnH)
    $btnBrush.Dispose()
    $fBtn, $zb2 = Fit-Font $g $fam (10 * $sc) ([System.Drawing.FontStyle]::Bold) '挑战下一关' ($contentW - 16)
    $sbDark = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 34, 28, 20))
    $tw = $g.MeasureString('挑战下一关', $fBtn).Width
    $g.DrawString('挑战下一关', $fBtn, $sbDark, ($ox + $pad + [int]($contentW / 2) - [int]($tw / 2)), ($y + 5))
    $sbDark.Dispose(); $fBtn.Dispose()
    $y = $y + $btnH + 14

    # ---- potions / bag ----
    $fSm, $zsm = Fit-Font $g $fam (9 * $sc) ([System.Drawing.FontStyle]::Regular) '红瓶 ×2' ($contentW / 2)
    $sbDim2 = New-Object System.Drawing.SolidBrush($goldDim)
    $g.DrawString('红瓶 ×2', $fSm, $sbDim2, ($ox + $pad), $y)
    $g.DrawString('蓝瓶 ×2', $fSm, $sbDim2, ($ox + $pad + [int]($contentW / 2)), $y)
    $fSm.Dispose()
    $y = $y + $zsm * 1.5
    $fBag, $zbag = Fit-Font $g $fam (9 * $sc) ([System.Drawing.FontStyle]::Regular) '背包 2/12' $contentW
    $g.DrawString('背包 2/12', $fBag, $sbDim2, ($ox + $pad), $y)
    $fBag.Dispose()
    $sbDim2.Dispose()
    $y = $y + $zbag * 1.5 + 4

    $fTeam, $zt = Fit-Font $g $fam (7 * $sc) ([System.Drawing.FontStyle]::Regular) '队伍：未组队 · 点击组队' $contentW
    $sbGrey = New-Object System.Drawing.SolidBrush($grey)
    $g.DrawString('队伍：未组队 · 点击组队', $fTeam, $sbGrey, ($ox + $pad), $y)
    $sbGrey.Dispose(); $fTeam.Dispose()
}

$gap = 26
$sheetW = [int](4 * (264 + 26) + 26)
$sheetH = [int](40 + 476 + 40)
$bmp = New-Object System.Drawing.Bitmap($sheetW, $sheetH)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 236, 232, 224))
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$fLabel = New-Object System.Drawing.Font('Microsoft YaHei', 13, [System.Drawing.FontStyle]::Bold)
for ($i = 0; $i -lt $variants.Count; $i++) {
    $v = $variants[$i]
    $ox = $gap + $i * ($PW + $gap)
    Draw-Panel $g $v.fam $ox 40
    $g.DrawString($v.label, $fLabel, [System.Drawing.Brushes]::Black, $ox, (40 + $PH + 8))
}
$g.Dispose()
$bmp.Save((Join-Path $ws 'hud_font_compare.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output 'saved hud_font_compare.png'

$fb = New-Object System.Drawing.Bitmap(920, 680)
$fg = [System.Drawing.Graphics]::FromImage($fb)
$fg.Clear([System.Drawing.Color]::FromArgb(255, 246, 244, 240))
$fg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$hero = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'battle_dragon.png'))
$fg.DrawImage($hero, (New-Object System.Drawing.Rectangle(392, 440, 192, 192)), 0, 0, 64, 64, [System.Drawing.GraphicsUnit]::Pixel)
$hero.Dispose()
$mon = [System.Drawing.Image]::FromFile((Join-Path $assetRoot 'monster.png'))
$fg.DrawImage($mon, (New-Object System.Drawing.Rectangle(192, 500, 144, 144)), 0, 0, 64, 64, [System.Drawing.GraphicsUnit]::Pixel)
$mon.Dispose()
Draw-Panel $fg '汉仪劲楷简' 644 204
$fg.Dispose()
$fb.Save((Join-Path $ws 'hud_font_full_kai.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$fb.Dispose()
Write-Output 'saved hud_font_full_kai.png'
