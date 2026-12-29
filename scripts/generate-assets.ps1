# Generates CardioPulse's original app icon, adaptive-icon foreground, splash glyph and favicon.
# Pure geometric clean-room artwork (heart + ECG pulse) drawn with System.Drawing – no external assets.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/generate-assets.ps1

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'assets\images'
New-Item -ItemType Directory -Force -Path $out | Out-Null

function New-HeartPath([single]$cx, [single]$cy, [single]$s) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    # Unit-space heart: tip (0,1), lobes up to y = -0.95, dip (0,-0.55)
    $p.StartFigure()
    $p.AddBezier($cx, ($cy + 1.0 * $s), ($cx - 0.55 * $s), ($cy + 0.47 * $s), ($cx - 1.02 * $s), ($cy + 0.08 * $s), ($cx - 1.0 * $s), ($cy - 0.34 * $s))
    $p.AddBezier(($cx - 1.0 * $s), ($cy - 0.34 * $s), ($cx - 0.99 * $s), ($cy - 0.80 * $s), ($cx - 0.52 * $s), ($cy - 1.02 * $s), $cx, ($cy - 0.56 * $s))
    $p.AddBezier($cx, ($cy - 0.56 * $s), ($cx + 0.52 * $s), ($cy - 1.02 * $s), ($cx + 0.99 * $s), ($cy - 0.80 * $s), ($cx + 1.0 * $s), ($cy - 0.34 * $s))
    $p.AddBezier(($cx + 1.0 * $s), ($cy - 0.34 * $s), ($cx + 1.02 * $s), ($cy + 0.08 * $s), ($cx + 0.55 * $s), ($cy + 0.47 * $s), $cx, ($cy + 1.0 * $s))
    $p.CloseFigure()
    return $p
}

function New-PulsePoints([single]$cx, [single]$cy, [single]$s) {
    $rel = @(
        @(-1.50, -0.10), @(-0.66, -0.10), @(-0.44, -0.32), @(-0.22, 0.30),
        @(0.04, -0.80), @(0.27, 0.22), @(0.47, -0.10), @(1.50, -0.10)
    )
    $pts = New-Object 'System.Drawing.PointF[]' $rel.Count
    for ($i = 0; $i -lt $rel.Count; $i++) {
        $pts[$i] = New-Object System.Drawing.PointF(($cx + $rel[$i][0] * $s), ($cy + $rel[$i][1] * $s))
    }
    return , $pts
}

function New-Canvas([int]$size, [bool]$transparent, [bool]$background) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    if ($transparent) {
        $g.Clear([System.Drawing.Color]::Transparent)
    }
    if ($background) {
        $rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
        $c1 = [System.Drawing.ColorTranslator]::FromHtml('#0B1220')
        $c2 = [System.Drawing.ColorTranslator]::FromHtml('#0F766E')
        $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 52.0)
        $g.FillRectangle($bg, $rect)
        $bg.Dispose()

        # Soft radial glow behind the heart for depth.
        $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $glowPath.AddEllipse(($size * 0.14), ($size * 0.12), ($size * 0.72), ($size * 0.72))
        $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
        $glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(46, 255, 255, 255)
        $glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 255, 255, 255))
        $g.FillPath($glowBrush, $glowPath)
        $glowBrush.Dispose()
        $glowPath.Dispose()
    }
    return @{ Bitmap = $bmp; Graphics = $g }
}

function Draw-Glyph($g, [single]$cx, [single]$cy, [single]$s, [single]$canvasSize) {
    $heart = New-HeartPath $cx $cy $s
    $white = [System.Drawing.Color]::FromArgb(255, 255, 255, 255)
    $whiteBrush = New-Object System.Drawing.SolidBrush($white)
    # Subtle drop shadow beneath the heart.
    $shadowMatrix = New-Object System.Drawing.Drawing2D.Matrix
    $shadowMatrix.Translate(0, (0.045 * $s))
    $shadowHeart = $heart.Clone()
    $shadowHeart.Transform($shadowMatrix)
    $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(55, 3, 10, 20))
    $g.FillPath($shadowBrush, $shadowHeart)
    $shadowBrush.Dispose()
    $shadowHeart.Dispose()
    $shadowMatrix.Dispose()

    $g.FillPath($whiteBrush, $heart)

    # ECG pulse "cut-out" inside the heart, drawn with the brand gradient.
    $state = $g.Save()
    $g.SetClip($heart)
    $pulse = New-PulsePoints $cx $cy $s
    $p1 = New-Object System.Drawing.PointF(($cx - 1.5 * $s), ($cy - 0.9 * $s))
    $p2 = New-Object System.Drawing.PointF(($cx + 1.5 * $s), ($cy + 0.5 * $s))
    $pulseBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($p1, $p2, [System.Drawing.ColorTranslator]::FromHtml('#0B1220'), [System.Drawing.ColorTranslator]::FromHtml('#0C6E67'))
    $penWidth = [single](0.17 * $s)
    $pen = New-Object System.Drawing.Pen($pulseBrush, $penWidth)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLines($pen, $pulse)
    $pen.Dispose()
    $pulseBrush.Dispose()
    $g.Restore($state)

    # Mint accent dot at the peak of the pulse.
    $peak = $pulse[4]
    $accent = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#2DD4BF'))
    $r = [single](0.085 * $s)
    $g.FillEllipse($accent, ($peak.X - $r), ($peak.Y - $r), (2 * $r), (2 * $r))
    $accent.Dispose()

    $whiteBrush.Dispose()
    $heart.Dispose()
}

function Save-Asset([string]$name, [int]$size, [bool]$background, [bool]$transparent, [single]$heartWidthFraction, [single]$cyFraction) {
    $canvas = New-Canvas $size $transparent $background
    $s = [single](($size * $heartWidthFraction) / 2.0)
    Draw-Glyph $canvas.Graphics ([single]($size / 2.0)) ([single]($size * $cyFraction)) $s ([single]$size)
    $path = Join-Path $out $name
    $canvas.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $canvas.Graphics.Dispose()
    $canvas.Bitmap.Dispose()
    Write-Output "wrote $name ($size x $size)"
}

Save-Asset 'icon.png' 1024 $true $false 0.56 0.49
Save-Asset 'android-icon-foreground.png' 1024 $false $true 0.44 0.50
Save-Asset 'splash-icon.png' 1024 $false $true 0.62 0.50
Save-Asset 'favicon.png' 64 $true $false 0.58 0.49

foreach ($unused in @('android-icon-background.png', 'android-icon-monochrome.png', 'icon-source.png')) {
    $p = Join-Path $out $unused
    if (Test-Path $p) { Remove-Item -Force $p; Write-Output "removed $unused" }
}
Write-Output 'Assets generated.'
