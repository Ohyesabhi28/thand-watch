# Demo video script (target 2:40, hard limit 3:00)

The judges score only what the video shows, and it must show AWS. Record in Chrome. Keep the app and the AWS console in separate tabs.

Before recording: add two elders ("Dadi", "Nana") and confirm the SNS email subscription so alert emails arrive.

| Time | Show | Say |
|---|---|---|
| 0:00-0:20 | Title card, then the app | "Every winter, elders who live alone face cold waves with no heating and no one nearby. Families find out hours late. This is Thand Watch." |
| 0:20-0:50 | Elder view: the Hindi question is read aloud. Tap mic, say "आज बहुत ठंड है, चक्कर आ रहा है" | "Each morning the elder is asked one question in Hindi. They just talk. No app to learn, no typing." |
| 0:50-1:20 | Family dashboard turns amber: Needs help, reason "dizziness, very cold". Open the alert email | "Within a second the family dashboard shows what was said and why it was flagged, and an email arrives through Amazon SNS." |
| 1:20-1:50 | Check in as Nana with "main gir gaya aur saans nahi aa rahi". Card turns red: EMERGENCY | "A fall or trouble breathing is an emergency, straight away." |
| 1:50-2:15 | Add a third elder who never answers. Click "Run daily sweep now". Card turns red: No response | "The most dangerous case is the elder who cannot answer. Every morning at 9 IST, EventBridge Scheduler runs a sweep. Silence is an alert." |
| 2:15-2:45 | AWS console, quickly: Lambda functions, DynamoDB items, the Scheduler schedule, the SNS topic | "Fully serverless on AWS: API Gateway, Lambda, DynamoDB, SNS and EventBridge Scheduler, deployed with SAM. It costs almost nothing when idle." |
| 2:45-3:00 | Dashboard with all states | "Thand Watch: nobody should face winter alone." |

Tips: say the Hindi lines slowly so recognition works; have the typed fallback ready; upload to YouTube as public or unlisted and check the link in a signed-out window.
