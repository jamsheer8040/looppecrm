# Loope CRM Windows Email Helper

The PO Email dialog's **Open Email App** button launches `loope-po-email://open/<ticket>`. The helper retrieves exactly that prepared draft from its configured CRM API origin. The ticket expires after two minutes and is consumed once. Login/session credentials are not given to Windows or embedded in the URL. Ticket URLs are excluded from HTTP request logs. At most five pending handoffs per user and 100 globally are retained in memory; restarting the API clears pending handoffs.

## Install per Windows user

Run from this directory in Windows PowerShell:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-EmailHelper.ps1 -ApiOrigin 'http://172.16.10.190:5000'
```

The installer copies the handler and pinned API origin under `%LOCALAPPDATA%\LoopeCRM\EmailHelper` and registers only `HKCU\Software\Classes\loope-po-email`. No administrator privileges, Outlook passwords or SMTP credentials are required. Install for each Windows user/computer that uses the CRM. If the CRM server IP changes, rerun the installer with the new API origin. The browser may prompt to allow the helper to open.

## Outlook behavior

Classic Outlook: the helper finds the account whose SMTP address matches the CRM user's From email, creates a draft, sets To/Subject/Body, attaches the PO PDF and displays the compose window. If that account is absent, it explains which account is needed rather than silently selecting a different sender. Local test addresses such as `superadmin@loope.local` must be replaced with a real email account in the CRM profile and Outlook before they can be used for email.

If classic Outlook automation is unavailable, the helper opens the prepared `.eml` in the default Windows email application. That application must support email drafts and be configured with the sender account. The helper never calls Send. Review and send inside the email app.

Helper-owned attachment/draft files stay in the local Drafts directory for Outlook's attachment lifetime. Files older than seven days are cleaned up on the next launch. Helper validation mode retrieves and checks the ticket payload without creating files, opening Outlook or sending anything; the purchase integration browser test exercises that mode against a disposable database.

## Remove

Delete the per-user `HKCU\Software\Classes\loope-po-email` registration in Registry Editor and the `%LOCALAPPDATA%\LoopeCRM\EmailHelper` directory after closing any related drafts. No other application registrations or mail settings are changed by installation.
