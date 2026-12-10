[CmdletBinding()]
param(
    [switch]$SkipModelSetup
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$version = 'v1.11.0'
$releaseBase = "https://github.com/olluorg/voicy/releases/download/$version"
$installDir = Join-Path $env:LOCALAPPDATA 'Volodka\VoiceTools\Voicy'
$exePath = Join-Path $installDir 'voicy.exe'
$checksumPath = Join-Path $installDir 'voicy-windows-x64.exe.sha256'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null

Write-Host "Downloading Voicy $version..."
Invoke-WebRequest -Uri "$releaseBase/voicy-windows-x64.exe" -OutFile $exePath
Invoke-WebRequest -Uri "$releaseBase/voicy-windows-x64.exe.sha256" -OutFile $checksumPath

$checksumText = Get-Content -Raw -Path $checksumPath
$match = [regex]::Match($checksumText, '(?i)\b[0-9a-f]{64}\b')
if (-not $match.Success) {
    throw "Voicy checksum file did not contain a SHA-256 hash: $checksumPath"
}
$expected = $match.Value.ToLowerInvariant()
$actual = (Get-FileHash -Algorithm SHA256 -Path $exePath).Hash.ToLowerInvariant()
if ($actual -ne $expected) {
    Remove-Item -Force $exePath
    throw "Voicy SHA-256 mismatch. Download removed."
}

Write-Host "Verified Voicy SHA-256: $actual"
Write-Host "Executable: $exePath"

if (-not $SkipModelSetup) {
    Write-Host "The first setup downloads about 8 GB of local models and runtimes."
    Write-Host "Voicy documents its bundled Russian voice references as LibriVox public-domain recordings."
    & $exePath setup
    if ($LASTEXITCODE -ne 0) {
        throw "Voicy model setup failed with exit code $LASTEXITCODE."
    }
}

Write-Host "Starting the local Voicy server..."
& $exePath up
if ($LASTEXITCODE -ne 0) {
    throw "Voicy failed to start with exit code $LASTEXITCODE."
}

Write-Host "Voicy should now be available at http://127.0.0.1:8080."
Write-Host "Keep this local service private; do not expose port 8080 to the public internet."
