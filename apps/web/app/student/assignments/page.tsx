'use client';

import { format } from 'date-fns';
import * as React from 'react';
import { CalendarDays, ClipboardCheck, CircleAlert } from 'lucide-react';
import {
  useCompleteLearningAssignment,
  useStudentLearningAssignments,
} from '@/features/preparation/hooks/use-learning-assignments';
import { toast } from 'sonner';

export default function StudentAssignmentsPage() {
  const { data, isLoading, isError, refetch } = useStudentLearningAssignments();
  const complete = useCompleteLearningAssignment();
  const [submissions, setSubmissions] = React.useState<Record<string, string>>({});
  return (
    <div className="mx-auto max-w-[1050px] space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#FF6500]">
          Faculty guidance
        </p>
        <h1 className="mt-1 text-3xl font-extrabold text-[#0B1F44]">My assignments</h1>
        <p className="mt-2 text-[#64748B]">
          Tasks and practice work your assigned faculty members have set for you.
        </p>
      </div>
      {isLoading ? (
        <div className="rounded-2xl border bg-white p-8 text-sm text-slate-500">
          Loading your assignments…
        </div>
      ) : isError ? (
        <div className="rounded-2xl border bg-white p-8 text-center">
          <CircleAlert className="mx-auto h-7 w-7 text-red-500" />
          <p className="mt-2 font-semibold text-[#0B1F44]">Assignments could not be loaded</p>
          <button onClick={() => refetch()} className="mt-3 text-sm font-semibold text-[#FF6500]">
            Try again
          </button>
        </div>
      ) : !data?.length ? (
        <div className="rounded-2xl border border-dashed bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 font-semibold text-[#0B1F44]">No assignments yet</p>
          <p className="mt-1 text-sm text-[#64748B]">
            When faculty assigns preparation work, it will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {data.map((assignment) => (
            <article
              key={assignment.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1F44]">{assignment.title}</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Assigned {format(new Date(assignment.createdAt), 'd MMM yyyy')}
                  </p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                  {assignment.status}
                </span>
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#334155]">
                {assignment.instructions}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                {assignment.dueDate ? (
                  <p className="inline-flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-800">
                    <CalendarDays className="h-4 w-4" /> Due{' '}
                    {format(new Date(assignment.dueDate), 'd MMM yyyy')}
                  </p>
                ) : (
                  <span />
                )}
                {assignment.status === 'OPEN' && (
                  <form
                    className="w-full space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const submissionText = submissions[assignment.id]?.trim() ?? '';
                      if (submissionText.length < 3) {
                        toast.error('Add a short submission before marking this complete.');
                        return;
                      }
                      complete.mutate(
                        { assignmentId: assignment.id, submissionText },
                        {
                          onSuccess: () =>
                            toast.success('Assignment submitted and marked complete'),
                          onError: () => toast.error('Could not submit this assignment'),
                        },
                      );
                    }}
                  >
                    <label className="block text-xs font-semibold text-[#334155]">
                      Your submission
                      <textarea
                        required
                        minLength={3}
                        maxLength={4000}
                        rows={3}
                        value={submissions[assignment.id] ?? ''}
                        onChange={(event) =>
                          setSubmissions((current) => ({
                            ...current,
                            [assignment.id]: event.target.value,
                          }))
                        }
                        placeholder="Write a response or summarize the work you completed."
                        className="mt-1 w-full rounded-xl border border-[#D9E0E9] px-3 py-2 text-sm outline-none focus:border-orange-400"
                      />
                    </label>
                    <button
                      disabled={complete.isPending}
                      className="rounded-lg border border-emerald-600 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      Submit work
                    </button>
                  </form>
                )}
                {assignment.submissionText && (
                  <div className="w-full rounded-xl bg-emerald-50 p-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                      Submitted work{' '}
                      {assignment.completedAt
                        ? `· ${format(new Date(assignment.completedAt), 'd MMM yyyy')}`
                        : ''}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-emerald-950">
                      {assignment.submissionText}
                    </p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
