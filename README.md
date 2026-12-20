# Thand Watch (ठंड वॉच)

**Daily cold-wave check-ins for elderly people who live alone.** Built for WeMakeDevs x AWS Winter Hacks.

Every winter, cold waves hit elders who live alone hardest: no heating, no blanket, a dizzy spell, a fall at night. Their families live in other cities and only find out hours later. Thand Watch asks the elder one spoken question each morning in Hindi, reads the answer, and alerts the family the moment something sounds wrong, or when there is no answer at all.

**Previously deployed app:** https://2sygphz5g6.execute-api.ap-southeast-2.amazonaws.com/ (operational status unverified)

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

The SAM API now serves the React app and implements the UI's profile, check-in, history, alert response and sweep contracts. Build the hosted bundle before SAM:

```
npm ci --prefix dev
node --test triage.test.mjs dev/weekly.test.mjs
sam build
sam deploy --stack-name thand-watch --resolve-s3 --capabilities CAPABILITY_IAM --region <your-region> --profile <profile> --parameter-overrides AlertEmail=you@example.com
```

SAM's Makefile build bundles `dev/app.jsx` with esbuild and packages the React assets with the API. Confirm the SNS subscription email to receive notification submissions. SNS acceptance does not confirm email delivery. The hosted demo still has no sign-in or family isolation and must not be used with real family data. The destructive reset route is available only in the local preview.

## Known limits (honest list)

- Demo has no login. Anyone with the URL can add elders and check in. A production version needs Cognito and per-family access.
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
