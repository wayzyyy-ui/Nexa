# Восстановление пароля после переноса ключа NEXA на другой компьютер.
# Укажите путь к windows-password.txt из расшифрованного архива.
param([Parameter(Mandatory)][string]$PasswordFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$folder = Join-Path $env:USERPROFILE '.tauri'
$key = Join-Path $folder 'nexa-updater.key'
$vault = Join-Path $folder 'nexa-updater.dpapi'
$conf = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../desktop/src-tauri/tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (!(Test-Path -LiteralPath $key -PathType Leaf) -or
    [IO.File]::ReadAllText("$key.pub").Trim() -cne $conf.plugins.updater.pubkey) {
    throw 'Check the restored key pair and tauri.conf.json.'
}
if (Test-Path -LiteralPath $vault) { throw 'Existing password vault. No files replaced.' }
$secret = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $PasswordFile).ProviderPath).Trim()
if ($secret -cnotmatch '^[A-F0-9]{64}$') { throw 'Unexpected password format.' }
$bytes = [Text.Encoding]::UTF8.GetBytes($secret)
$secret = $null
try {
    $cipher = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, 'CurrentUser')
    $stream = [IO.File]::Open($vault, 'CreateNew', 'Write', 'None')
    try { $stream.Write($cipher, 0, $cipher.Length) } finally { $stream.Dispose() }
} finally { [Array]::Clear($bytes, 0, $bytes.Length) }
Write-Output 'Password protected for this Windows user. Test with npm run release:desktop -- --dry-run.'
