# Organizer operations

Open the [private organizer schedule](https://kahani-sesason-7.rahulsharma-rahul.workers.dev/admin), sign in as `organizer`, and select **Download Excel** for one row per Sunday with both roles side by side. The password is the Worker’s `ADMIN_PASSWORD` secret. It must be a strong, unique password of 24–128 printable ASCII characters without spaces. Set it in the event Worker’s Variables and Secrets screen or run the following command and enter the password in its prompt.

```powershell
npx.cmd wrangler secret put ADMIN_PASSWORD --profile kahaniyan-production --config backend/wrangler.jsonc
```

To free a future Sunday slot, select **Remove and reopen** under the specific Anchor or Storyteller booking, then choose **Confirm removal**. The participant disappears from the active schedule and Excel export. Cancellation releases their original email and phone for re-registration and keeps an audit record. The other role’s booking stays in place. If a Google Calendar invitation was already sent, cancel it in Google Calendar. Use the terminal below for corrections, date blocks and permanent data deletion. Use a private Windows profile without recording session output.

## Authenticate for the session

In Cloudflare, open My Profile → API Tokens → Create Token → Custom Token. Give the organizer an individual token with Account → D1 → Edit restricted to the event account. This is powerful access across D1 in that account. Prefer a dedicated account for the event, short expiry, MFA and IP restrictions if practical. Revoke access when no longer needed. Never use a Global API Key. See the [D1 API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/).

In VS Code open only the new website folder. Open a fresh PowerShell session after installing dependencies. Paste the account ID and database ID from the Cloudflare D1 dashboard, then enter the token in the hidden prompt. Do not save this information in GitHub or frontend environment files. Run the tool directly to minimize other processes that inherit credentials.

```powershell
$env:CF_ACCOUNT = Read-Host "Cloudflare account ID"
$env:CF_DB = Read-Host "D1 database ID"
$token = Read-Host "D1 API token" -AsSecureString
$env:CF_TOKEN = [System.Net.NetworkCredential]::new("", $token).Password
function Invoke-KahaniyanAdmin { node --experimental-strip-types scripts/admin.ts @args }
Invoke-KahaniyanAdmin summary
```

An opened value of 0 means closed. Check 52 slots per role. Counts refer to the whole season. Completion is confirmed slots divided by 104. A closed season can still have vacant slots. The SQL cutoff is 15:30 UTC on each Sunday.

## Routine controls

```powershell
Invoke-KahaniyanAdmin schedule
Invoke-KahaniyanAdmin search
Invoke-KahaniyanAdmin audit
Invoke-KahaniyanAdmin open
Invoke-KahaniyanAdmin close
```

Use schedule for all 52 Sundays. Search prompts for text, month such as 03, role storyteller or anchor, then status available, booked, blocked or elapsed. Press Enter to skip any filter. Only confirmed participants appear. Open and close require typing the command name again. Closing prevents new registrations immediately at the database. Existing confirmations remain valid. The browser calendar refreshes within 30 seconds while visible.

## Change a registration

Verify the participant through the original contact before processing a change. Enter the reference only at the prompt to keep it out of shell history. Review the schedule after each command.

```powershell
Invoke-KahaniyanAdmin correct
Invoke-KahaniyanAdmin cancel
Invoke-KahaniyanAdmin block
Invoke-KahaniyanAdmin reopen
Invoke-KahaniyanAdmin unblock
Invoke-KahaniyanAdmin erase
```

- Correct prompts for all replacement details. Use two-letter uppercase country codes. Validation and unique indexes still apply. A reference stays the same.
- Cancel requires typing cancel again. Cancellation releases that slot and both contact identifiers immediately. The participant can then register again. To hold the slot, close registration first, cancel, block and reopen global registration when safe.
- Block, unblock and reopen prompt for YYYY-MM-DD and a single role. Repeat for both roles to block a whole date. A booked slot cannot be blocked. Reopen and unblock remove the block. They never restore a cancelled record or override an elapsed date.
- For an approved deletion request record the reference privately before cancelling. Run erase against the cancelled reference and confirm. Remove relevant private copies and exports too. Cloudflare recovery copies may remain under the provider’s retention settings.
- The audit table records UTC action time, action and relevant internal IDs without names or contacts. It does not distinguish individual operators. Restrict token access and review account activity separately.

## Excel exports

```powershell
Invoke-KahaniyanAdmin export storyteller
Invoke-KahaniyanAdmin export anchor
Invoke-KahaniyanAdmin export all
Invoke-KahaniyanAdmin export schedule
```

The first three options export active registrations. The last includes all Sunday slots. A role with no registrations has no export rows. The tool writes timestamped files under the Windows user profile in Kahaniyan-private. Keep this folder private and outside source control or shared sync. The CSV includes a UTF-8 BOM, ISO dates and an apostrophe prefix on formula-like values including international phone numbers. Import with Excel Data → From Text/CSV using UTF-8 and text columns. Delete obsolete copies.

## Retention and sign-out

The proposed retention window is 90 days after the year ends in UTC. Adjust retentionDays in src/config/event.ts to the approved policy and set a private calendar reminder. The tool requires a manual purge. Run it after the deadline with registrations closed. Check the target account and database carefully, then type PURGE only if permanent erasure is authorized. It removes both confirmed and cancelled registrations once eligible.

```powershell
Invoke-KahaniyanAdmin purge
```

Clear the credentials and close the terminal after every session. Revoke the token if exposed.

```powershell
Remove-Item Env:CF_TOKEN, Env:CF_ACCOUNT, Env:CF_DB
Remove-Variable token
```

If any operation fails, check the dashboard account, token expiry and permissions, input, duplicate constraints and current booking state. Inspect the schedule before retrying a write. Never paste private registration data into a public issue.