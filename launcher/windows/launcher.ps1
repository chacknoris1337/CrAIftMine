#requires -version 5.1
<#
    CrAIftMine — Windows-лаунчер версий без установки.
    Читает историю версий из versions\manifest.js и открывает выбранную
    сборку в браузере по умолчанию. Запускается через Play.bat.
#>

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$manifestPath = Join-Path $root 'versions\manifest.js'

$channelNames = @{
    stable    = 'стабильная'
    beta      = 'бета'
    prototype = 'прототип'
    archive   = 'архив'
}

function Format-CrDate([string]$isoDate) {
    $parts = $isoDate.Split('-')
    if ($parts.Count -eq 3) { return "$($parts[2]).$($parts[1]).$($parts[0])" }
    return $isoDate
}

function Read-CrManifest {
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        throw 'Не найден файл versions\manifest.js рядом с лаунчером.'
    }

    $text = Get-Content -Raw -LiteralPath $manifestPath -Encoding UTF8

    $latestMatch = [regex]::Match($text, "latest:\s*'([^']+)'")
    $latest = if ($latestMatch.Success) { $latestMatch.Groups[1].Value } else { '' }

    $pattern = "id:\s*'([^']+)'[\s\S]*?version:\s*'([^']+)'[\s\S]*?date:\s*'([^']+)'[\s\S]*?channel:\s*'([^']+)'[\s\S]*?title:\s*'([^']+)'[\s\S]*?entry:\s*'([^']+)'[\s\S]*?hills:\s*(\d+)[\s\S]*?blocks:\s*(\d+)"

    $list = @()
    foreach ($match in [regex]::Matches($text, $pattern)) {
        $list += [pscustomobject]@{
            Id      = $match.Groups[1].Value
            Version = $match.Groups[2].Value
            Date    = $match.Groups[3].Value
            Channel = $match.Groups[4].Value
            Title   = $match.Groups[5].Value
            Entry   = $match.Groups[6].Value
            Hills   = [int]$match.Groups[7].Value
            Blocks  = [int]$match.Groups[8].Value
        }
    }

    if ($list.Count -eq 0) {
        throw 'В versions\manifest.js не нашлось ни одной версии.'
    }
    if ([string]::IsNullOrWhiteSpace($latest)) { $latest = $list[0].Id }

    return [pscustomobject]@{ Latest = $latest; Versions = $list }
}

function Show-Header($manifest) {
    Clear-Host
    $latestVersion = $manifest.Versions | Where-Object { $_.Id -eq $manifest.Latest } | Select-Object -First 1
    $latestText = ''
    if ($latestVersion) {
        $latestText = " · последняя: v$($latestVersion.Version) от $(Format-CrDate $latestVersion.Date)"
    }

    Write-Host ''
    Write-Host '  ##############################################################' -ForegroundColor DarkGreen
    Write-Host '  #                                                            #' -ForegroundColor DarkGreen
    Write-Host '  #   C r A I f t M i n e   -   L a u n c h e r                #' -ForegroundColor Green
    Write-Host '  #   история версий                                           #' -ForegroundColor DarkGreen
    Write-Host '  #                                                            #' -ForegroundColor DarkGreen
    Write-Host '  ##############################################################' -ForegroundColor DarkGreen
    Write-Host "     всего версий: $($manifest.Versions.Count)$latestText" -ForegroundColor DarkGray
    Write-Host '     без установки: версия открывается в браузере' -ForegroundColor DarkGray
    Write-Host ''
}

try {
    $manifest = Read-CrManifest
} catch {
    Show-Header @{ Versions = @(); Latest = '' }
    Write-Host "  Ошибка: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ''
    Read-Host '  Нажмите Enter, чтобы закрыть'
    exit 1
}

function Get-VersionFile($version) {
    return Join-Path $root ($version.Entry -replace '/', '\')
}

function Start-Version($version) {
    $file = Get-VersionFile $version
    if (-not (Test-Path -LiteralPath $file)) {
        Write-Host ''
        Write-Host "  Файл версии не найден: $($version.Entry)" -ForegroundColor Red
        Read-Host '  Нажмите Enter' | Out-Null
        return $false
    }
    Write-Host ''
    Write-Host "  Запускаем v$($version.Version) — $($version.Title)..." -ForegroundColor Green
    Start-Process -FilePath $file
    Start-Sleep -Milliseconds 700
    return $true
}

while ($true) {
    Show-Header $manifest

    for ($i = 0; $i -lt $manifest.Versions.Count; $i++) {
        $v = $manifest.Versions[$i]
        $channel = $channelNames[$v.Channel]
        if (-not $channel) { $channel = $v.Channel }
        $latest = ''
        if ($v.Id -eq $manifest.Latest) { $latest = ' · последняя' }

        Write-Host ("  [{0}] " -f ($i + 1)) -ForegroundColor Cyan -NoNewline
        Write-Host ("v{0}" -f $v.Version) -ForegroundColor Yellow -NoNewline
        Write-Host (" · {0} · {1}{2}" -f (Format-CrDate $v.Date), $channel, $latest) -ForegroundColor DarkGray
        Write-Host ("      {0}" -f $v.Title) -ForegroundColor Gray
        $relief = if ($v.Hills -gt 0) { "холмы до $($v.Hills)" } else { 'плоский' }
        Write-Host ("      блоков: {0} · рельеф: {1}" -f $v.Blocks, $relief) -ForegroundColor DarkGray
    }

    Write-Host ''
    Write-Host '  [Enter] запустить последнюю версию' -ForegroundColor Cyan
    Write-Host '  [L]     открыть окно лаунчера в браузере' -ForegroundColor Cyan
    Write-Host '  [P]     открыть папку с версиями' -ForegroundColor Cyan
    Write-Host '  [0]     выход' -ForegroundColor Cyan
    Write-Host ''

    $choice = Read-Host '  Номер версии'

    if ([string]::IsNullOrWhiteSpace($choice)) {
        $latestVersion = $manifest.Versions | Where-Object { $_.Id -eq $manifest.Latest } | Select-Object -First 1
        if ($latestVersion -and (Start-Version $latestVersion)) { break }
        continue
    }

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
    if ([int]::TryParse($choice, [ref]$index) -and $index -ge 1 -and $index -le $manifest.Versions.Count) {
        $version = $manifest.Versions[$index - 1]
        if (Start-Version $version) { break }
        continue
    }

    Write-Host ''
    Write-Host '  Нет такого пункта, попробуйте ещё раз.' -ForegroundColor Red
    Start-Sleep -Milliseconds 900
}
