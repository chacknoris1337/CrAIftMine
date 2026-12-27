#requires -version 5.1
<#
    CrAIftMine — простой Windows-лаунчер без установки.
    Читает список версий из versions\manifest.js и открывает игру в браузере по умолчанию.
    Запускается через Play.bat (двойной клик).
#>

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$manifestPath = Join-Path $root 'versions\manifest.js'

function Read-CrAIftMineVersions {
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        throw "Не найден файл versions\manifest.js рядом с лаунчером."
    }

    $text = Get-Content -Raw -LiteralPath $manifestPath -Encoding UTF8
    $pattern = "id:\s*'([^']+)'[\s\S]*?label:\s*'([^']+)'[\s\S]*?name:\s*'([^']+)'[\s\S]*?entry:\s*'([^']+)'[\s\S]*?tagline:\s*'([^']+)'"

    $list = @()
    foreach ($match in [regex]::Matches($text, $pattern)) {
        $list += [pscustomobject]@{
            Id      = $match.Groups[1].Value
            Label   = $match.Groups[2].Value
            Name    = $match.Groups[3].Value
            Entry   = $match.Groups[4].Value
            Tagline = $match.Groups[5].Value
        }
    }

    if ($list.Count -eq 0) {
        throw "В versions\manifest.js не нашлось ни одной версии."
    }
    return $list
}

function Show-Header {
    Clear-Host
    Write-Host ""
    Write-Host "  ####################################################" -ForegroundColor DarkGreen
    Write-Host "  #                                                  #" -ForegroundColor DarkGreen
    Write-Host "  #   C r A I f t M i n e   -   L a u n c h e r      #" -ForegroundColor Green
    Write-Host "  #                                                  #" -ForegroundColor DarkGreen
    Write-Host "  ####################################################" -ForegroundColor DarkGreen
    Write-Host "     плоский мир: трава и камень, без установки" -ForegroundColor DarkGray
    Write-Host ""
}

try {
    $versions = Read-CrAIftMineVersions
} catch {
    Show-Header
    Write-Host "  Ошибка: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Read-Host "  Нажмите Enter, чтобы закрыть"
    exit 1
}

while ($true) {
    Show-Header
    for ($i = 0; $i -lt $versions.Count; $i++) {
        $v = $versions[$i]
        Write-Host ("  [{0}]  {1}  {2}" -f ($i + 1), $v.Label.PadRight(8), $v.Name) -ForegroundColor Yellow -NoNewline
        Write-Host ("  -  {0}" -f $v.Tagline) -ForegroundColor DarkGray
    }
    Write-Host ""
    Write-Host "  [L]  Открыть окно лаунчера в браузере" -ForegroundColor Cyan
    Write-Host "  [P]  Открыть папку с версиями" -ForegroundColor Cyan
    Write-Host "  [0]  Выход" -ForegroundColor Cyan
    Write-Host ""

    $choice = Read-Host "  Введите номер версии"

    if ([string]::IsNullOrWhiteSpace($choice)) { continue }
    $choice = $choice.Trim()

    if ($choice -eq '0') { break }

    if ($choice -eq 'L' -or $choice -eq 'l') {
        Start-Process -FilePath (Join-Path $root 'launcher\ui\index.html')
        continue
    }

    if ($choice -eq 'P' -or $choice -eq 'p') {
        Start-Process -FilePath (Join-Path $root 'versions')
        continue
    }

    $index = 0
    if ([int]::TryParse($choice, [ref]$index) -and $index -ge 1 -and $index -le $versions.Count) {
        $version = $versions[$index - 1]
        $file = Join-Path $root ($version.Entry -replace '/', '\')
        if (-not (Test-Path -LiteralPath $file)) {
            Write-Host ""
            Write-Host "  Файл версии не найден: $($version.Entry)" -ForegroundColor Red
            Read-Host "  Нажмите Enter"
            continue
        }
        Write-Host ""
        Write-Host ("  Запускаем {0} — {1}..." -f $version.Label, $version.Name) -ForegroundColor Green
        Start-Process -FilePath $file
        Start-Sleep -Milliseconds 600
        break
    }

    Write-Host ""
    Write-Host "  Нет такого пункта, попробуйте ещё раз." -ForegroundColor Red
    Start-Sleep -Milliseconds 900
}
