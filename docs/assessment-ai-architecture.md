# AI assessment generation architecture

## Existing lifecycle

- Faculty create and edit assessments at `apps/web/app/faculty/assessments/new/page.tsx`; the faculty list and reporting view is `apps/web/app/faculty/assessments/page.tsx`, with per-assessment review and assignment at `apps/web/app/faculty/assessments/[id]/page.tsx`.
- `apps/api/src/assessments/assessments.controller.ts` exposes role-guarded faculty draft, publish, assignment, submission, evaluation, student listing, attempt and submission endpoints. `assessments.service.ts` implements ownership scoping, draft saving, target student resolution, publish validation/notifications, autosave, automatic objective scoring, and faculty review of subjective answers.
- `Assessment` in `apps/api/src/assessments/schemas/assessment.schema.ts` stores the assessment and embedded questions. `AssessmentAttempt` stores student answers and evaluation state in a separate document. These correspond to the shared types in `packages/shared-types/src/index.ts`.
- Drafts move from `DRAFT` to `PUBLISHED` or `SCHEDULED`. Publishing checks content and the faculty's active student assignment scope. Student attempts are created/resumed, autosaved, submitted, automatically evaluated for objective questions, and held for faculty review when subjective questions are present. Results are hidden until faculty releases them.
- Supported faculty question types are `MCQ`, `MULTI_SELECT`, `TRUE_FALSE`, and `SUBJECTIVE`. `CODING` exists in a shared enum and stored schema but no code runner or secure code evaluation workflow exists, so AI generation must not emit coding questions.

## Reuse and extension points

- Extend `Assessment` and its question subdocument for AI provenance and optional expected-answer/rubric metadata. Keep the existing embedded question model and `AssessmentAttempt` model.
- Add a faculty-only generation endpoint to the existing assessments controller/module. Use the existing `resolveAiProvider` and `StructuredCompletionClient` in `apps/api/src/common/ai`; validate inputs and generated output on the server before returning an unpersisted draft.
- Integrate the new generation entry point and question review into the existing faculty editor. Saving and publishing continue through the existing draft and publish endpoints.
- Continue using the existing assessment retrieval sanitization and student attempt endpoints. Never return correctness, explanation, expected answers, rubrics, or AI metadata from student assessment reads.
- `DocumentExtractorService` supports existing PDF/DOCX/image extraction, but it currently requires a persisted file path. Study-material generation is intentionally not enabled in this implementation: a safe upload needs a bounded temporary-file lifecycle and a durable or verifiable source association with the draft.

## Security notes

- The API uses global DTO validation with whitelist and rejection of unknown fields, plus JWT and role guards. Faculty ownership is scoped in service queries.
- Student assessment reads select out answer keys and explanations. Maintain that behavior for any new answer/rubric fields and return a minimized student question projection.
- Generation is a review draft only. Existing `DRAFT` status represents persistence state; there is no need for a parallel publication lifecycle. Persist concise AI provenance on the assessment when it is saved, without retaining prompts or credentials.

## Files to extend

- Backend: `apps/api/src/assessments/{assessments.controller.ts,assessments.service.ts,assessments.module.ts}`, `apps/api/src/assessments/dto/faculty-assessment.dto.ts`, assessment schema and shared types; add a focused generation service/prompt/schema under `apps/api/src/assessments/`.
- Frontend: `apps/web/app/faculty/assessments/new/page.tsx` and `apps/web/features/assessments/hooks/use-faculty-assessments.ts`; student screens remain on the existing assessment API and attempt UI.
- No student page, attempt model, or second assessment API is required.
