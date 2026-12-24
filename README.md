# CareSignal

When someone shares a blood pressure reading from home, what happens next? Who follows up, and how does the patient know their message has been seen?

I built CareSignal for OpenAI Build Week 2026 to explore how patients and care teams can stay connected between appointments. It’s a hypertension follow-up prototype with patient screens in English, chiShona and isiNdebele.

[Watch the one-minute demo](docs/caresignal.mp4) · [Take the two-minute tour](docs/PORTFOLIO_DEMO.md) · [Run locally](#run-locally) · [Technical guide](TECHNICAL.md)

> CareSignal uses fictional people and readings. The rules are illustrative and have no clinical validation. The demo provides no medical advice or emergency care.

## Following Tariro’s reading

Tariro Moyo checks her blood pressure at home. Before she saves the reading, she can check the numbers, correct a mistake or start again. While the screen says **Not yet recorded**, the reading stays out of her history.

![Tariro checks the reading before saving it](docs/images/pending.png)

Once Tariro confirms, a rule flags this reading for review. Dr Chipo Moyo can see exactly why it appeared in the queue, take responsibility for the case and write a reply.

![The rule that flagged Tariro’s confirmed reading](docs/images/evidence.png)

Approving the reply and sending it are separate steps. When Dr Moyo sends it in the simulator, Tariro can read it alongside the reading she submitted.

![Tariro sees the care team’s reply and her confirmed reading](docs/images/reply.png)

## Decisions behind the design

**What if the system misunderstood a message?** I use AI as an optional aid. It can help interpret a message or draft a reply. The patient checks the details before anything enters their reading history. A set of versioned rules determines priority, and the clinician decides what to send. The [case timeline](docs/images/review.png) shows who did what.

**What if the connection dropped halfway through?** Losing a draft is frustrating. Sending the same message twice can also leave the care team with a confusing history. I designed the retry flow to handle both situations. CareSignal keeps unfinished text in the current tab for up to 24 hours. When someone retries an interrupted send, the app reuses the original message ID so the server can recognise a message it already accepted.

## Languages and messaging

Try a prepared conversation in [chiShona](docs/images/sn-conversation.png) or [isiNdebele](docs/images/nd-conversation.png). You can correct the details and confirm the reading in the same language. The translations still need review by fluent speakers.

The prepared examples work without an AI service. Interpreting new free text requires a configured provider. A receipt in the simulator means CareSignal accepted the message. It doesn’t tell you whether a clinician has read it.

## How it works

Next.js and TypeScript power the two workspaces. FastAPI checks permissions, records confirmed readings and manages each review. The local demo stores its data in SQLite.

The [API tests](apps/api/tests) cover confirmation, permissions and case history. [Frontend tests](apps/web/src/app) exercise the forms and conversation screens. The [browser tests](tests/e2e) follow a complete case, check that drafts stay private and simulate interruptions on mobile.

[Follow the case in code](tests/e2e/closed-loop.spec.ts) · [Explore the review rules](docs/CARESIGNAL_DEMO_RULES.md) · [Read the original specification](CARESIGNAL_MVP_SPEC.md)

## Run locally

Use Node.js 24+, npm 11+ and Python 3.12+. From the repository root, run the commands for your system.

**Windows PowerShell**

```powershell
npm ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c requirements.txt -e 'apps/api[dev]'
npm run demo
```

**macOS or Linux**

```bash
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -c requirements.txt -e 'apps/api[dev]'
npm run demo
```

Open [CareSignal](http://127.0.0.1:3000) and follow the [walkthrough](docs/PORTFOLIO_DEMO.md). The launcher starts both services locally with external AI and WhatsApp calls disabled. You don’t need API keys. Press Ctrl+C to stop.

The demo lets anyone switch fictional accounts and reset sample data. Keep it local and use fictional entries only.
