param([Parameter(Mandatory = $true)][string]$ApiOrigin)
$ErrorActionPreference = 'Stop'
$server = [Uri]$ApiOrigin
if ($server.Scheme -notin @('http', 'https') -or $server.UserInfo -or $server.AbsolutePath -ne '/' -or $server.Query -or $server.Fragment) { throw 'Provide the CRM API origin, e.g. http://172.16.10.190:5000' }
$installRoot = Join-Path $env:LOCALAPPDATA 'LoopeCRM\EmailHelper'
New-Item -ItemType Directory -Path $installRoot -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Open-PurchaseEmail.ps1') -Destination (Join-Path $installRoot 'Open-PurchaseEmail.ps1') -Force
@{ apiOrigin = $server.AbsoluteUri.TrimEnd('/') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $installRoot 'config.json') -Encoding UTF8
$protocolKey = 'HKCU:\Software\Classes\loope-po-email'
New-Item -Path $protocolKey -Force | Out-Null
Set-Item -LiteralPath $protocolKey -Value 'URL:Loope CRM Purchase Email'
New-ItemProperty -LiteralPath $protocolKey -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
$commandKey = New-Item -Path ($protocolKey + '\shell\open\command') -Force
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$handler = Join-Path $installRoot 'Open-PurchaseEmail.ps1'
Set-Item -LiteralPath $commandKey.PSPath -Value ('"' + $powershell + '" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $handler + '" "%1"')
Write-Output 'Loope CRM Email Helper installed for this Windows user.'
