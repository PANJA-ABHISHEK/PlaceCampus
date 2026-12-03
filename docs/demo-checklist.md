# Presentation Demo Checklist

## Before the presentation

- Confirm the web application opens at `http://localhost:3000`.
- Confirm the API health endpoint responds at `http://localhost:4000/api/v1/health`.
- Confirm the demo database name is isolated and contains `demo`.
- Confirm `DEMO_ACCOUNT_PASSWORD` is set locally; do not display it on screen.
- Keep the API docs available at `http://localhost:4000/api/docs` for technical questions.
- Open the repository `main` branch and the presentation guide in separate tabs.
- Avoid displaying `.env`, API keys, database credentials or personal accounts.

## Student walkthrough

- Login at `/login` as the seeded student.
- Explain the dashboard cards and readiness breakdown.
- Open the profile and show academic/profile completion.
- Open evidence and explain upload, extraction, automated checks and faculty verification.
- Show skills and explain that verified evidence contributes to the profile.
- Open an assessment and explain attempt/result storage.
- Open interviews and explain slot booking and the evaluation lifecycle.
- Open a drive, show eligibility and skill matching, then show the application flow.
- Open preparation and explain skill-gap tasks and progress.
- Finish with notifications and application status.

## Faculty walkthrough

- Login as the seeded faculty account.
- Open the review queue and explain approve, reject and resubmission decisions.
- Show how a verified skill level is associated with accepted evidence.
- Open interview availability and explain slot publication.
- Show the interview evaluation path and how feedback contributes to readiness.

## Placement walkthrough

- Show drive creation, eligibility rules, required skills and publication.
- Show application stages and the placement officer review workflow.
- Explain that placement-head decisions provide governance for approvals and recruiter access.
- Show analytics as an operational view, not as a replacement for source records.

## Recruiter and administrator walkthrough

- Use `/recruiter/login` for the recruiter account; do not use the campus login.
- Explain that the recruiter sees only approved, unexpired drive grants.
- Show candidate information as released fields, not unrestricted student data.
- Open the administrator dashboard and explain platform-level analytics and notifications.

## If a live integration fails

Describe the configured behavior accurately. For example, a missing optional AI key is an unavailable integration, not a successful AI result; local file storage is a development fallback, not durable production storage. Use the seeded records to continue demonstrating the workflow and mention the limitation clearly.

