# Booking notifications

Each confirmed anchor or storyteller gets a separate Gmail confirmation and a private Google Calendar invitation. The participant is the sole guest on the invitation, and the Gmail account below is the organizer. Google may require a recipient to accept the invitation before it appears on their calendar.

The Cloudflare schedule queues both reminders for Tuesday at 9:00 p.m. India time and 7:30 p.m. UAE time, five days before the Sunday event. It checks due messages every ten minutes. WhatsApp reminders are optional and use the registered mobile number if the participant opted in. The system skips reminder jobs that miss the event’s Tuesday window. Existing participants get future Gmail reminders. The update does not send retrospective confirmations or invitations or infer prior WhatsApp consent.

## Authorize Gmail and Google Calendar

1. Sign in as **hindisahityaarpan@gmail.com** at [Google Cloud Console](https://console.cloud.google.com/). Select a project for this event. Enable the Gmail API and Google Calendar API. Configure its OAuth consent screen. Use a Web application OAuth client with `https://developers.google.com/oauthplayground` added as an authorized redirect URI.
2. Open the [Google OAuth Playground](https://developers.google.com/oauthplayground). In Settings, enable **Use your own OAuth credentials** and use the OAuth client ID and secret from the project. In step 1 enter the scopes below. Sign in as **hindisahityaarpan@gmail.com**, authorize both scopes and exchange the authorization code for a refresh token in step 2. Configure the consent screen for the intended lifetime before relying on unattended delivery. Google’s external Testing mode can issue refresh tokens that expire in seven days. See [Google’s OAuth documentation](https://developers.google.com/identity/protocols/oauth2#expiration).
3. In **Workers & Pages → kahani-sesason-7 → Settings → Variables and Secrets**, add these as secrets. Store the refresh token and client secret only through the secure dashboard or Wrangler secret prompt.

```text
https://www.googleapis.com/auth/gmail.send
https://www.googleapis.com/auth/calendar.events.owned
```

| Worker secret | Value |
| --- | --- |
| GOOGLE_CLIENT_ID | The event project’s OAuth client ID |
| GOOGLE_CLIENT_SECRET | The event project’s OAuth client secret |
| GOOGLE_REFRESH_TOKEN | The refresh token authorized by hindisahityaarpan@gmail.com |

The Worker calls Gmail with the specific sender address and creates invitations on that account’s primary calendar. It supplies Google’s required end field and marks the end time as unspecified. Each participant gets their own event, so bookings for both roles on the same Sunday produce two separate entries for the organizer.

## Connect WhatsApp

Use a [WhatsApp Business Platform](https://business.whatsapp.com/products/business-platform) sender and its approved utility template. Review [Meta’s pricing](https://business.whatsapp.com/products/platform-pricing) before enabling delivery. The event uses no personal WhatsApp automation.

Create and get approval for a utility template with exactly three positional body parameters in this order. A suitable English template body is:

> Reminder from Sahitya Arpan Dubai. Your confirmed Kahaniyan Season 7 role is {{1}} on {{2}} at {{3}}. Please contact the organizer if you need to update your registration.

Add the sender configuration in the same Worker’s Variables and Secrets screen. Set the template language and Graph API version to the exact values in Meta’s dashboard.

| Worker setting | Value |
| --- | --- |
| WHATSAPP_ACCESS_TOKEN | Cloud API token with WhatsApp messaging permission. Save as a secret. |
| WHATSAPP_PHONE_NUMBER_ID | Meta’s sender phone number ID |
| WHATSAPP_GRAPH_VERSION | Supported API version, with its v prefix |
| WHATSAPP_TEMPLATE_NAME | The approved utility template name |
| WHATSAPP_TEMPLATE_LANGUAGE | The template’s approved language code |

When a participant withdraws WhatsApp consent, set their registration’s WhatsApp reminders flag to zero in D1 before the scheduled send. The queue checks this flag when it claims a job.

## Review deliveries

The organizer page shows channel configuration and a count of failed delivery jobs. Configuration means the required values are set. Validate with an organizer-owned address and number in a staging environment before relying on real delivery. A saved registration stays valid even if a provider is offline.

The Worker retries resource limits and recoverable Calendar errors until the send window closes. A failed or ambiguous Gmail or WhatsApp attempt needs manual review before resending to avoid duplicates. Cancelled registrations are excluded from pending sends. If a calendar invitation has already gone out and a participant cancels, remove the guest or delete their event in Google Calendar and notify them there. No provider message body, access token, email address or phone number appears in delivery logs.