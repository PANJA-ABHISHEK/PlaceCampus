# PlaceCampus Presentation Guide

This guide is a concise, truthful walkthrough for demonstrating PlaceCampus and explaining its technical decisions.

## One-minute overview

PlaceCampus is an evidence-based placement and student-readiness platform. Students build a verified profile from evidence, assessments and mock interviews. Faculty review evidence and conduct interviews. Placement teams manage drives and applications, while recruiters receive only the candidate data approved for a drive.

The system is a pnpm monorepo with a Next.js web application, a NestJS API, MongoDB for persistent data, Redis/Bull for background work, and shared TypeScript types.

## Recommended demonstration order

1. Open the landing page and explain the problem: placement information is usually scattered across spreadsheets, documents and separate communication channels.
2. Sign in as the demo student and show the dashboard, profile, evidence, skills, assessments, readiness, drives, applications, preparation plan and notifications.
3. Show the student workflow: upload evidence, track verification, complete an assessment, view readiness, inspect drive eligibility and submit an application.
4. Sign in as faculty and show the review queue and mock-interview workflow.
5. Show the placement officer workflow: create or publish a drive, define eligibility and skills, review applications and request recruiter access.
6. Show the placement-head workflow: review approvals, analytics and recruiter-access decisions.
7. Sign in through the separate recruiter portal and explain that recruiter visibility is grant-scoped.
8. Finish with the administrator dashboard, analytics, notifications and audit-oriented controls.

## Role responsibilities

| Role              | Main responsibility                                      | Typical workflow                                                                            |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Student           | Build readiness and apply for opportunities              | Evidence -> verification -> skills/readiness -> eligibility -> application -> preparation   |
| Faculty           | Verify student evidence and assess interview performance | Review queue -> approve/reject/resubmit -> interview -> evaluation                          |
| Placement Officer | Operate placement drives                                 | Create drive -> publish -> review applications -> manage stages -> request recruiter access |
| Placement Head    | Govern placement operations                              | Review analytics, approvals and recruiter-access decisions                                  |
| Recruiter         | Review approved candidates                               | Recruiter login -> approved drive -> released candidate fields -> candidate review          |
| Administrator     | Operate and monitor the platform                         | Dashboard analytics, notifications and platform administration                              |

## Important technical explanations

### Frontend and backend

The frontend uses Next.js App Router, React, TypeScript, Tailwind CSS, Radix-based components and TanStack Query. Feature folders keep UI components, hooks and domain logic close together. The backend uses NestJS modules with controllers, services, DTOs, schemas and guards. Controllers stay thin and delegate business logic to services.

### Database

MongoDB stores users, role profiles, skills, evidence, assessments, interviews, drives, applications, preparation plans, notifications and audit information. Mongoose schemas define document structure and indexes. The API is the only layer that applies authorization and business rules before data is changed.

### Authentication and authorization

Campus users and recruiters have separate login flows. The API issues a short-lived JWT access token and rotates the refresh token in an HTTP-only cookie. Role guards protect endpoints, and the server determines the user role instead of trusting a role sent by the browser. Users with multiple campus roles select an active role, which is written to the session and audit trail.

### Evidence verification

Students submit certificates, projects or internship evidence. The API stores metadata and the uploaded document, performs extraction/OCR and automated checks, and sends uncertain cases to the faculty review queue. Faculty approval is required before evidence contributes to verified skills.

### File storage

Cloudinary is used for authenticated document and profile-image storage when configured. Development can use the local `uploads/` directory when Cloudinary is not configured. This keeps local testing convenient while allowing production storage to be external and durable.

### AI and OCR

AI-assisted analysis is used for resume analysis and evidence-supporting analysis; OCR extracts text from documents. AI output is treated as an estimate or recommendation, not as final authority. Human faculty review remains part of the evidence-verification workflow.

### Interviews and realtime communication

The interview workflow uses browser media capabilities/WebRTC for live audio/video communication. Faculty publish slots, students book them, and the completed evaluation is stored against the interview. WebRTC carries the media connection; the API manages identity, scheduling, authorization and evaluation records.

### Notifications and background work

Domain events such as evidence verification, application submission, interview booking and evaluation trigger notifications and readiness recalculation. Redis-backed Bull queues keep longer-running work away from the request path and make it possible to retry jobs.

### Matching and readiness

Drive eligibility applies explicit rules such as academic and profile requirements. Skill matching compares student skills with drive requirements and reports the match and gaps. Readiness combines the available verified profile signals, assessments, evidence and interview feedback into an explainable breakdown rather than presenting an unexplained number.

## Optimization and quality techniques

- **Modular architecture:** domain modules reduce coupling and make features independently testable.
- **Shared types:** frontend and backend reuse TypeScript enums and contracts to reduce mismatched values.
- **TanStack Query caching:** server data is cached, deduplicated and invalidated after mutations instead of refetching every screen manually.
- **Database indexes and scoped queries:** frequently accessed records are indexed and queries are scoped to the authenticated user or authorized drive.
- **Pagination and filtering:** review queues, applications, notifications and candidate lists avoid loading unbounded data at once.
- **Asynchronous queues:** OCR, evidence analysis, notification work and readiness recalculation can run through Redis/Bull without blocking the API request.
- **Validation at boundaries:** DTO validation, Zod form validation and file-size/type checks reject malformed input early.
- **Role-based access control:** authorization is enforced server-side on every protected endpoint.
- **Rate limits and analysis limits:** expensive resume-analysis requests are limited per student and per time window.
- **Production checks:** typecheck, lint, unit tests, API tests and production builds run through workspace scripts and CI.

## External services and APIs

| Service/API                 | Purpose                                               |
| --------------------------- | ----------------------------------------------------- |
| MongoDB / MongoDB Atlas     | Persistent application data                           |
| Redis                       | Queue and background-job infrastructure               |
| Cloudinary                  | Document and profile-image storage when configured    |
| Groq-compatible AI provider | Resume/evidence analysis when an AI key is configured |
| Tesseract.js                | OCR/document text extraction                          |
| WebRTC browser APIs         | Live interview media transport                        |
| Swagger/OpenAPI             | Interactive API documentation at `/api/docs`          |

The repository also contains configuration placeholders for SMTP, search and coding/certification integrations. A placeholder variable is not the same as an active integration; explain that distinction if asked.

## Security points to mention

- Secrets belong in `.env` and are not committed.
- Refresh tokens use HTTP-only cookies and rotation.
- Access tokens are short-lived.
- Recruiter access is approved and drive-scoped.
- Candidate fields are released according to the granted access.
- DTOs validate input before services process it.
- File uploads are restricted by type and size.
- Audit-oriented events help trace role changes and important workflow actions.

## Useful local URLs

| Resource        | URL                                     |
| --------------- | --------------------------------------- |
| Web application | `http://localhost:3000`                 |
| API base        | `http://localhost:4000/api/v1`          |
| API health      | `http://localhost:4000/api/v1/health`   |
| Swagger         | `http://localhost:4000/api/docs`        |
| Recruiter login | `http://localhost:3000/recruiter/login` |

Use the demo accounts and password configured locally in `.env`; never put real passwords or API keys in presentation slides or committed documentation.

## Honest limitations to acknowledge

The platform is an academic project. Some integrations are configured as extension points, email delivery is not fully implemented, and local storage is suitable for development but not a replacement for durable production object storage. Explain what is implemented, what is mocked or optional, and what is planned rather than claiming an unconfigured service is live.
