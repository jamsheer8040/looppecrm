param(
  [Parameter(Mandatory = $true)][string]$Uri,
  [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'
try {
  if ($Uri -cnotmatch '^loope-po-email://open/([a-f0-9]{64})/?$') { throw 'Invalid purchase email request.' }
  $ticket = $Matches[1]
  $config = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'config.json') -Raw | ConvertFrom-Json
  $apiOrigin = [Uri]$config.apiOrigin
  if ($apiOrigin.Scheme -notin @('http', 'https') -or $apiOrigin.UserInfo -or $apiOrigin.AbsolutePath -ne '/' -or $apiOrigin.Query -or $apiOrigin.Fragment) { throw 'Invalid helper server configuration.' }
  $reply = Invoke-RestMethod -Uri ($apiOrigin.AbsoluteUri.TrimEnd('/') + '/api/purchases/email-handoff/' + $ticket) -Method Get -TimeoutSec 30
  $draft = $reply.data
  if (!$reply.success -or !$draft -or $draft.filename -notmatch '^[A-Za-z0-9_-]+\.pdf$' -or $draft.from -match '[\r\n<>]' -or $draft.to -match '[\r\n<>]' -or !$draft.from -or !$draft.to) { throw 'Invalid purchase email data.' }
  $pdfBytes = [Convert]::FromBase64String($draft.pdfBase64)
  $emlBytes = [Convert]::FromBase64String($draft.emlBase64)
  if ($pdfBytes.Length -lt 5 -or [Text.Encoding]::ASCII.GetString($pdfBytes, 0, 5) -ne '%PDF-' -or $pdfBytes.Length -gt 20000000 -or $emlBytes.Length -gt 30000000) { throw 'Invalid PO attachment.' }
  if ($ValidateOnly) { Write-Output 'Verified one-time email handoff: sender, recipient, message, PDF and email draft.'; exit 0 }
  $draftRoot = Join-Path $env:LOCALAPPDATA 'LoopeCRM\EmailHelper\Drafts'
  New-Item -ItemType Directory -Path $draftRoot -Force | Out-Null
  # Keep recent files for Outlook attachment lifetime; remove old helper-owned drafts.
  Get-ChildItem -LiteralPath $draftRoot -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) -and $_.Extension -in @('.pdf', '.eml') } | Remove-Item -Force
  $stem = [Guid]::NewGuid().ToString('N')
  $pdfPath = Join-Path $draftRoot ($stem + '-' + $draft.filename)
  $emlPath = Join-Path $draftRoot ($stem + '.eml')
  [IO.File]::WriteAllBytes($pdfPath, $pdfBytes)
  [IO.File]::WriteAllBytes($emlPath, $emlBytes)
  $outlook = $null
  try { $outlook = New-Object -ComObject Outlook.Application } catch { }
  if ($outlook) {
    $account = $null
    foreach ($candidate in $outlook.Session.Accounts) { if ($candidate.SmtpAddress -ieq $draft.from) { $account = $candidate; break } }
    if (!$account) { throw ('Outlook has no account for ' + $draft.from + '. Add that account in Outlook, then open the email again from the CRM.') }
    $mail = $outlook.CreateItem(0)
    $mail.SendUsingAccount = $account
    $mail.To = $draft.to
    $mail.Subject = $draft.subject
    $mail.Body = $draft.body
    $mail.Attachments.Add($pdfPath) | Out-Null
    $mail.Display($false)
    # Never call Send: the user reviews the draft in Outlook.
  } else {
    Start-Process -FilePath $emlPath
  }
} catch {
  if ($ValidateOnly) { Write-Error $_.Exception.Message; exit 1 }
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($_.Exception.Message, 'Loope CRM Email Helper', 'OK', 'Warning') | Out-Null
  exit 1
}
