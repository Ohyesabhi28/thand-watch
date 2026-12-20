# Thand Watch (ठंड वॉच)

**Daily cold-wave check-ins for elderly people who live alone.** Built for WeMakeDevs x AWS Winter Hacks.

Every winter, cold waves hit elders who live alone hardest: no heating, no blanket, a dizzy spell, a fall at night. Their families live in other cities and only find out hours later. Thand Watch asks the elder one spoken question each morning in Hindi, reads the answer, and alerts the family the moment something sounds wrong, or when there is no answer at all.

**Invite-only hosted app:** https://2sygphz5g6.execute-api.ap-southeast-2.amazonaws.com/

## How it works

1. **Elder view.** The page asks aloud, in Hindi, how they are and whether they feel cold. The elder taps the mic and speaks (or types) in Hindi, Hinglish or English. Speech in and out uses the browser's built-in Hindi speech APIs.
2. **Check-in API.** API Gateway HTTP API -> Lambda. The Lambda triages the message into `ok`, `needs_help` or `emergency`, with a score and plain-language reasons ("dizziness, very cold").
3. **Alerts.** Anything other than `ok` is stored in DynamoDB and published to an SNS topic, which emails the family.
4. **Daily sweep.** EventBridge Scheduler runs a Lambda every day at 09:00 IST. Anyone with no check-in inside the window is marked `no_response` and the family is alerted. Silence is treated as a signal.
5. **Family dashboard.** Live cards show each elder's status, what they said, why it was flagged, and the alerts sent.

```
Browser (Hindi voice) -> API Gateway (HTTP API) -> Lambda (api) -> DynamoDB
                                                       |-> SNS -> family email
EventBridge Scheduler (09:00 IST) -> Lambda (sweep) -> DynamoDB -> SNS
```

## AWS services

Lambda (Node.js 22, arm64), API Gateway HTTP API (throttled), DynamoDB (on-demand, encrypted), SNS, EventBridge Scheduler, CloudFormation via AWS SAM. Deployed to `ap-southeast-2`.

## Design decisions

- **Rule-based triage on purpose.** The project's AWS plan blocks Bedrock model invocation and the Transcribe, Translate and Comprehend services, so triage is a pure function (`src/triage.mjs`) with Hindi, Hinglish and English phrase lists, negation handling ("not cold", "theek nahi"), and an emergency tier. It has unit tests (`triage.test.mjs`). It is one function, so a Bedrock model can replace it with no other changes.
- **Silence is an alert.** The most dangerous case is the elder who cannot answer, so the sweep matters as much as the triage.
- **Fully serverless, near-zero cost.** Nothing runs when nobody is checking in.

## Run locally

The current React app is in `dev/`; it runs against a local JSON API and does not contact AWS. Use Node.js 22:

```sh
npm ci --prefix dev
npm start --prefix dev
```

Open `http://127.0.0.1:8787/` or `http://127.0.0.1:8787/#dashboard`. Restart the server after JSX changes. Local demo data is written to ignored `dev/family.json`; use fictional details only.

## Build and deploy the hosted React app

The existing Sydney project uses the AWS CLI with the selected profile. Run from the repository root with Node 22, Python 3 and Edge installed. The preview command packages just the runtime files, reuses the stack's parameters and service role, uploads to the existing artifact bucket and creates a change set. Review the change list before executing it.

```sh
npm ci --prefix dev
npm run test:all --prefix dev
python dev/aws_admin.py preview
aws cloudformation execute-change-set --stack-name thand-watch --change-set-name CHANGE_SET_FROM_PREVIEW --region ap-southeast-2
aws cloudformation wait stack-update-complete --stack-name thand-watch --region ap-southeast-2
```

The Cognito Lite pool, classic hosted domain, public authorization-code client with PKCE, deployment role, budget, topic publishing policy and family memberships are managed outside this stack. Preserve them during updates. The callback and sign-out URL is the live API root with a trailing slash. UserPoolId, WebClientId and LoginDomain are required stack parameters. The API verifies Cognito access tokens and resolves the subject through the MEMBERS partition. A missing mapping denies access. The original family's key is `home` and it retains the original partitions and topic. Other families use prefixed partitions and separate topics.

### Invite a family

Only a trusted project administrator should run these commands. Use a unique lowercase slug without personal details. Skip create for an existing family. Invitation and notification subscription are separate emails. Confirm the SNS link and verify the entire recipient list before enabling notifications.

```sh
python dev/aws_admin.py create FAMILY_SLUG
python dev/aws_admin.py invite FAMILY_SLUG MEMBER_EMAIL
python dev/aws_admin.py subscribe FAMILY_SLUG ALERT_EMAIL
python dev/aws_admin.py enable FAMILY_SLUG
```

For home, manage the original SNS topic separately. It also receives the four CloudWatch alarms. Profile phone numbers only provide tap-to-call links. The hosted app has no reset endpoint. Remove a member's DynamoDB mapping when revoking access and review their SNS subscription separately.

### Operations

The 09:00 Asia/Kolkata schedule checks for a gap over 24 hours. The manual sweep targets today's waiting profiles within the signed-in family. CloudWatch monitors API Gateway 5xx responses, errors from both functions and a missing morning invocation. The missing-sweep alarm evaluates 26 completed hourly buckets. It fills gaps with zero and counts only the 03:00 UTC bucket (08:30–09:30 IST). Manual invocations inside that hour count too; other invocations cannot mask a missed morning. SweepErrors separately monitors execution failures. After deployment, run `python -B dev/check_sweep_alarm.py` for read-only synthetic checks of silence, off-hours activity and a scheduled-hour heartbeat. A budget warning applies above USD 1 of monthly actual spend. It does not stop resources. Check credits and expiration under AWS Settings → Billing.

## Known limits (honest list)

- All invited members of one family can edit profiles and handle alerts. Use fictional data until privacy, retention and recovery controls are reviewed.
- Check-ins come through a web page, not a phone call. Real calls would use Amazon Connect or a WhatsApp integration.
- Keyword triage can miss unusual phrasing. It is built to over-alert rather than miss a fall.
- Voice needs Chrome or Edge; other browsers fall back to typing.

## AI tools used
Codex

## Local family preview

Use the family dashboard to load demo names, then select an elder and city in Daily check-in. The local server bundles the React interface on startup. The welcome page lets you preview replies without saving data.

- The browser requests city coordinates from Open-Meteo every 15 minutes. City choice is stored per elder in this browser. A current, apparent or daily low temperature of 10°C or less prompts a warmth question. This is a demo threshold, not an official weather warning.
- A rule-based follow-up asks for detail after recording a concern. Unclear replies may trigger review. SOS bypasses the question. The preview sends no messages and calls nobody.
- Open alerts remain until acknowledged and resolved. The seven-day view shows the most serious event each day, including resolved events. Days roll over at midnight IST. Run missed check-in sweeps manually.
- Use fictional data. There is no login. The server saves plain JSON in dev/family.json, excluded from Git. Reset demo clears the roster and history.
- Run `node --test triage.test.mjs` for the shared classifier. For preview checks run `node dev/browser-test.cjs` with Edge installed. The test starts an isolated server on port 18961 with temporary data and mocked weather.
