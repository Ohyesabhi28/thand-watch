# Thand Watch — developer handoff

[Repository](https://github.com/Ohyesabhi28/thand-watch) · [Hosted integration PR](https://github.com/Ohyesabhi28/thand-watch/pull/1)

Thand Watch is a winter hackathon project for elders living alone. An elder answers a short Hindi check-in. A caregiver reviews replies, follows up on missed check-ins and resolves alerts.

**Start in `dev/`.** The local preview and hosted bundle now share the React interface. The hosted integration has passed offline tests using simulated services. The invite-only AWS release is live. See [deployment and family administration](README.md#build-and-deploy-the-hosted-react-app). Local work needs no cloud credentials.

## Run the current app

Use Node.js 22 and npm. From a fresh checkout, run the following.

```sh
git clone https://github.com/Ohyesabhi28/thand-watch.git
cd thand-watch
npm ci --prefix dev
npm start --prefix dev
```

Open [Daily check-in](http://127.0.0.1:8787/) or [Family dashboard](http://127.0.0.1:8787/#dashboard). The local server bundles React with esbuild at startup. Restart it after JSX changes. Use fictional data. There is no login or family isolation.

### Five-minute walkthrough

1. On a fresh start, try the welcome page’s sample replies. They save nothing. **Try a demo family** creates three local profiles. If profiles already exist, use **Add elder** on the dashboard to reveal the demo controls.
2. Use **Edit** beside an elder to add a photo, age, location and emergency contacts. Select a supported weather city on Daily check-in. The last city chosen in this browser takes priority over the profile location.
3. In Chrome or Edge, allow microphone access and choose **Start hands-free**. Try “आज बहुत ठंड है, चक्कर आ रहा है”. Expect a follow-up about dizziness. A completed spoken reply saves automatically. Say “रुको” or “stop” during listening to stop without saving that command. The microphone button alone lets you review before sending. Typing works without speech support.
4. Try **SOS** on a fictional profile. Check that the dashboard shows an emergency. Acknowledge it, then resolve it. A later OK reply should leave earlier alerts open until resolved. Local SOS sends no email, call or text. Contact links open a dialer.
5. Leave another profile unanswered and run **Run daily sweep now**. Verify the missed check-in. Select a profile to filter the charts, switch weeks and tap a day or category to see records. **Explore sample week** is illustrative and separate from saved history.

**Local data** lives in `dev/family.json` by default, including photos, contacts and replies. It is plain JSON and Git-ignored. Never share it or commit it. `FAMILY_FILE` selects another file and `PORT` overrides 8787. Reset demo deletes the entire local roster and history. Leave shared or hosted data alone.

## What is already implemented

| Area | Current behavior | Main files |
| --- | --- | --- |
| React UI | Welcome preview, compact mobile views, sticky shrinking navbar, original branding, snow, chimney smoke and cabin glow | [app.jsx](dev/app.jsx), [care.css](dev/care.css), [index.html](dev/index.html) |
| Voice | Browser Hindi speech recognition and synthesis, live transcript, hands-free and manual modes, one silence retry, one contextual follow-up, typing fallback | [Voice.jsx](dev/Voice.jsx), [app.jsx](dev/app.jsx) |
| Artwork | Animated grandma, tea steam, microphone states and winter village | [Tea.jsx](dev/Tea.jsx), [Landscape.jsx](dev/Landscape.jsx) |
| Weather | Open-Meteo refreshes every 15 minutes for 12 cities. Current, apparent or daily low at or below 10°C triggers a warmth prompt. Offline weather fallback keeps check-in usable. This threshold is a demo heuristic. | [Forecast.jsx](dev/Forecast.jsx), [care.js](dev/care.js), [app.jsx](dev/app.jsx) |
| Profiles | Editable name, age, location, resized photo, multiple emergency contacts and phone links | [Profile.jsx](dev/Profile.jsx) |
| Dashboard | Today’s participation, open alerts, acknowledgment and resolution, daily history, interactive stacked bars and doughnut chart, elder and week filters | [Trends.jsx](dev/Trends.jsx), [weekly.mjs](dev/weekly.mjs) |
| Local API | JSON persistence, manual sweep, daily rollover in IST and profile validation | [server.mjs](dev/server.mjs) |
| Triage | Hindi, Hinglish and English phrase rules plus local overrides. No generative AI or medical diagnosis. | [triage.mjs](src/triage.mjs), [server.mjs](dev/server.mjs) |

Charts count individual records, including follow-ups and missed check-ins. The daily participation count measures people. These totals can legitimately differ.

## Remaining work, in priority order

### 1. AWS verification

- [x] Restored CloudFormation deployments using a scoped service role and packaged SAM templates.
- [x] Tested Cognito sign-in, sign-out, family boundaries and profile changes against AWS. The local preview intentionally runs without sign-in.
- [x] Tested a one-time EventBridge schedule with the deployed sweep and a single overdue fixture. SNS reported one delivery. The regular 9 AM IST trigger remains enabled.
- [x] Configured four CloudWatch alarms and a USD 1 monthly actual-spend notification.

### 2. Before real-world use

- [ ] Verify a regular morning run in CloudWatch. Exercise alarm delivery and billing notifications in a controlled test. Review retries for failed SNS publications.
- [ ] Review role separation within families, data retention, backups and privacy. Keep testing with fictional data.

### 3. Test and prepare the submission

From the repository root, run these in a second terminal.

```sh
npm run build --prefix dev
npm run test:all --prefix dev
```

The browser suite uses Playwright Core and installed Edge by default. Set `TEST_BROWSER=chrome` for installed Chrome. It starts an isolated server on port 18961 with temporary data. Unit and browser suites passed during local development. Browser tests simulate speech and weather. A separate live Open-Meteo request succeeded.

- [ ] Test on actual phones with Hindi speech installed. Check permission denial, backgrounding, silence, interrupted speech, stop commands and noisy rooms. Verify no duplicate saves or unintended alerts.
- [ ] Test the integrated version from two devices, including persistence after refresh, chart accuracy, contact edits and acknowledgment. Verify the scheduled sweep independently of the manual button.
- [ ] Update README screenshots, architecture diagram and [demo script](DEMO_SCRIPT.md). The current script predates hands-free mode and assumes working email delivery. Demonstrate only verified behavior.
- [ ] Confirm competition requirements, record the demo, verify the video link while signed out and complete submission. The existing script targets 2:40 with a three-minute limit. Recording and submission status are unverified.

**Optional backlog** · Hindi/English interface toggle, elder archiving, individual schedules and reminders, offline sync, installable PWA and richer conversation logic. These are ideas for later work.
