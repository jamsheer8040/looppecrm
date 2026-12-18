# Isolated local testing on Windows

This runner uses Node and an installed MySQL 8 binary distribution. Docker is not required. By default, it binds the frontend, API, and database to loopback only. Optional LAN access binds the frontend and API to a specific network address; the database and stop control always remain on loopback. This is not a public deployment.

Install project dependencies and build the frontend using the workspace README first. In the backend directory, run:

```powershell
$env:LOCAL_MYSQL_BIN = 'C:\path\to\mysql\bin'
npm run local:start
```

Use the MySQL binary directory containing `mysqld.exe`, `mysql.exe`, and `mysqladmin.exe`. The first launch remembers this directory. Later launches can use `npm run local:start` without setting it again.

Open `http://localhost:3195/auth/login`. The generated owner login is saved privately on this machine in `.local/local-test/LOGIN.txt`. It is not a default production password. These files must stay private: Windows filesystem permissions are inherited from the workspace; Node's Unix file mode does not establish Windows ACLs.

The runner creates a separate `crm_local` database in `.local/local-test/mysql-data`, on port 3319. It never reads business records from the old database or changes existing `.env` files. It creates one SUPER owner, one main branch, a sales pipeline with four stages, and five execution templates. Customers, leads, deals, quotes, orders, and other business records start empty. Avatar uploads stay under `.local/local-test/uploads`.

Only the isolated local MySQL root account is used here. A public deployment needs separate restricted application and migration accounts, HTTPS, backups, and production configuration.

Automatic outbound WhatsApp messages are disabled by the local runner so test enquiries do not contact real people. Internal audit and local workflow events still run.

The runner checks database schema and migration history on every startup. It retains test records and password changes across restarts. The generated login file is not updated when you change the password through the app. It does not reseed or reset an existing account.

Keep the start terminal open. Stop it with Ctrl+C, or from another backend terminal:

```powershell
npm run local:stop
```

Stopping shuts down MySQL and retains the local data. Ports 3195, 5000, and 3319 must be free before starting. Logs are in `.local/local-test/`. If the runner or computer crashes, inspect the processes and logs before removing a stale `control.json`; do not remove the database or settings files as a routine recovery step.

## Access from the same network

Stop the runner, then set the computer's current LAN IPv4 address before starting it:

```powershell
npm run local:stop
$env:LOCAL_NETWORK_HOST = '172.16.10.190'
npm run local:start
```

Open `http://172.16.10.190:3195/auth/login` from devices on the same network. The API, avatars, and real-time connection use the matching address on port 5000. Both ports must be allowed through Windows Firewall for the local subnet. Router or WiFi client isolation can still prevent other devices from connecting.

The LAN address is saved for restarts. If DHCP changes it, repeat with the new address. To return to loopback mode, stop the runner and restart with `$env:LOCAL_NETWORK_HOST = ''`. Data and credentials are retained in either mode.
