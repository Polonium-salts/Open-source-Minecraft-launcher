# Windows x64. Both inputs must be unpacked electron-builder outputs.
param([Parameter(Mandatory)][string]$PreviousDir,
      [Parameter(Mandatory)][string]$PreviousVersion,
      [string]$CurrentDir = "release/.build/win/win-unpacked")
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
    $current = (Resolve-Path -LiteralPath $CurrentDir).Path
    function Get-LauncherVersion([string]$Directory) {
        $asar = (Resolve-Path (Join-Path $Directory 'resources/app.asar')).Path
        $result = node -e "console.log(JSON.parse(require('@electron/asar').extractFile(process.argv[1],'package.json')).version)" $asar
        if ($LASTEXITCODE) { throw "Cannot read launcher version from $asar" }
        return $result
    }
    if ((Get-LauncherVersion $current) -ne $version) { throw 'Build the current Windows package first.' }
    if ((Get-LauncherVersion $PreviousDir) -ne $PreviousVersion) { throw 'Old version mismatch.' }
    $delta = "release/OSML-$PreviousVersion-to-$version.exe"
    $archive = Join-Path (Resolve-Path release).Path "OSML-$version-full.7z"
    if (Test-Path $archive) { throw 'Move the existing archive first to avoid retaining stale files.' }
    node scripts/delta.mjs $PreviousDir $current $delta
    if ($LASTEXITCODE) { throw 'Delta build failed.' }
    $z = (Resolve-Path node_modules/7zip-bin/win/x64/7za.exe).Path
    Push-Location $current
    try {
        & $z a -t7z -mx=9 -m0=BCJ2 -m1=LZMA:d=192m:fb=128 -m2=LZMA:d=16m -m3=LZMA:d=16m -mb0:1 -mb0s1:2 -mb0s2:3 -ms=on -mtm=off $archive .
        if ($LASTEXITCODE) { throw 'Archive build failed.' }
    } finally { Pop-Location }
    Get-FileHash -LiteralPath $archive,$delta | ForEach-Object {
        "$($_.Hash)  $(Split-Path $_.Path -Leaf)"
    } | Set-Content "release/compact-$version-SHA256SUMS.txt" -Encoding ascii
} finally { Pop-Location }
