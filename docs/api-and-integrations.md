# API and Integrations Reference

## API conventions

The API is served by NestJS under `/api/v1`. Protected requests use an access token in the `Authorization: Bearer <token>` header. Refresh is handled through the HTTP-only refresh cookie. Request DTOs validate input before the service layer runs.

## Main endpoint groups

| Group | Responsibility | Example endpoints |
|---|---|---|
| Authentication | Campus and recruiter sessions | `POST /auth/login`, `POST /auth/refresh`, `POST /recruiter/auth/login` |
| Student profile | Academic and profile data | `GET/PATCH /students/me/profile` |
| Evidence | Upload, inspect and manage evidence | `POST /evidence`, `GET /evidence/me`, `POST /evidence/:id/document` |
| Faculty review | Human verification decisions | `GET /faculty/reviews`, `PATCH /faculty/reviews/:id/approve` |
| Skills and assessments | Taxonomy, attempts and results | `GET /skills/taxonomy`, `POST /assessments/:id/start` |
| Interviews | Slots, booking and evaluations | `POST /student/interview-slots/:id/book`, `POST /faculty/interviews/:id/evaluate` |
| Readiness | Explainable readiness data | `GET /student/readiness`, `GET /student/readiness/history` |
| Drives and matching | Eligibility, matching and applications | `GET /student/drives/:id/eligibility`, `POST /drives/:driveId/applications` |
| Preparation | Skill-gap tasks and progress | `POST /preparation/plans/drive/:driveId`, `PATCH /preparation/plans/:id/items/:itemId/status` |
| Recruiter access | Grant-scoped candidate access | `/placement/recruiter-access`, `GET /recruiter/drives/:driveId/candidates` |
| Notifications | User notifications and read state | `GET /notifications/me`, `PATCH /notifications/me/read-all` |
| Analytics | Operational dashboards | `/analytics/overview`, `/analytics/readiness`, `/analytics/placements` |
| Health | Service availability | `GET /health` |

## Integration responsibilities

| Integration | What it does | Failure/optional behavior |
|---|---|---|
| MongoDB | Stores application and workflow records | API cannot provide persistent data if the database is unavailable |
| Redis/Bull | Runs retryable background work | Queue-dependent work should be retried or reported instead of blocking ordinary requests |
| Cloudinary | Stores authenticated uploads and profile images | Development can use local uploads when Cloudinary is not configured |
| AI provider | Produces resume and evidence analysis | AI output is an estimate; evidence still needs the defined verification workflow |
| Tesseract.js | Extracts text from supported documents | Extraction quality depends on document quality and language |
| WebRTC | Transports live interview audio/video between browsers | The API still owns scheduling, identity and evaluation records |
| Swagger/OpenAPI | Describes and exercises API endpoints | Available locally at `/api/docs` |

## Explaining a request end to end

For example, when a student applies to a drive:

1. The web app loads the drive and asks the API for eligibility and skill-match information.
2. The student submits the application through the API.
3. The backend validates the student, drive window and eligibility rules.
4. The application is stored with its current workflow status.
5. Domain events can create a notification and update relevant readiness or analytics data.
6. Placement users see the application through role-scoped endpoints, while recruiters see it only after an approved access grant.

This separation keeps the browser responsible for presentation while the API remains the source of truth for authorization and workflow state.

