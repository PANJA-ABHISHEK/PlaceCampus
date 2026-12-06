"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Send } from 'lucide-react';
import { usePlacementDrives } from "@/features/drives/hooks/use-drives";
import { useDriveApplications } from "@/features/applications/hooks/use-applications";
import { ApplicationStatus, DriveStatus } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { PlacementPageHeader, PlacementStatusBadge, placementCard } from "@/features/placement-operations/components/placement-ui";

export default function PlacementApplicationsPage() {
  const { data: drives, isLoading: isDrivesLoading, isError: isDrivesError, refetch } = usePlacementDrives();

  const placementDrives = drives ?? [];
  const publishedDrives = placementDrives.filter((d) => d.status === DriveStatus.PUBLISHED);
  const [selectedDriveId, setSelectedDriveId] = useState("");
  const activeDriveId = placementDrives.some(
    (drive) => drive.id === selectedDriveId,
  )
    ? selectedDriveId
    : (publishedDrives[0]?.id ?? placementDrives[0]?.id ?? "");

  const { data: applications, isLoading: isAppsLoading, isError: isAppsError, refetch: refetchApplications } =
    useDriveApplications(activeDriveId);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const filteredApps =
    applications?.filter((app) => {
      if (statusFilter !== "ALL" && app.status !== statusFilter) return false;
      return true;
    }) || [];

  return (
    <div className="space-y-6">
      <PlacementPageHeader section="Recruitment" context="Candidate Applications" title="Applications" description="Review and manage student applications across your placement drives." icon={Send} />

      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex gap-4 items-center w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <select
              className="w-full pl-3 pr-8 py-2 border rounded-xl text-sm appearance-none bg-gray-50 font-medium"
              value={activeDriveId}
              onChange={(e) => setSelectedDriveId(e.target.value)}
            >
              <option value="" disabled>
                Select a Drive
              </option>
              {placementDrives.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.companyName} - {d.roleTitle} ({d.status.toLowerCase().replaceAll("_", " ")})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <Button
            variant={statusFilter === "ALL" ? "default" : "outline"}
            className={statusFilter === "ALL" ? "bg-[#F15A24] text-white hover:bg-[#D94712]" : "rounded-xl"}
            onClick={() => setStatusFilter("ALL")}
          >
            All
          </Button>
          <Button
            variant={
              statusFilter === ApplicationStatus.APPLIED ? "default" : "outline"
            }
            className={
              statusFilter === ApplicationStatus.APPLIED
                ? "bg-[#F15A24] text-white hover:bg-[#D94712]"
                : ""
            }
            onClick={() => setStatusFilter(ApplicationStatus.APPLIED)}
          >
            Applied
          </Button>
          <Button
            variant={
              statusFilter === ApplicationStatus.UNDER_REVIEW
                ? "default"
                : "outline"
            }
            className={
              statusFilter === ApplicationStatus.UNDER_REVIEW
                ? "bg-[#F15A24] text-white hover:bg-[#D94712]"
                : ""
            }
            onClick={() => setStatusFilter(ApplicationStatus.UNDER_REVIEW)}
          >
            Reviewing
          </Button>
          <Button
            variant={
              statusFilter === ApplicationStatus.SHORTLISTED
                ? "default"
                : "outline"
            }
            className={
              statusFilter === ApplicationStatus.SHORTLISTED
                ? "bg-[#F15A24] text-white hover:bg-[#D94712]"
                : ""
            }
            onClick={() => setStatusFilter(ApplicationStatus.SHORTLISTED)}
          >
            Shortlisted
          </Button>
        </div>
      </div>

      {isDrivesLoading || isAppsLoading ? (
        <div className="p-12 text-center text-muted-foreground animate-pulse bg-white rounded-xl border">
          Loading applications...
        </div>
      ) : isDrivesError || isAppsError ? (
        <div role="alert" className="p-12 text-center text-red-700 bg-red-50 rounded-xl border border-red-200">
          {isDrivesError ? "Placement drives could not be loaded." : "Applications could not be loaded."}{' '}
          <button type="button" onClick={() => { if (isDrivesError) void refetch(); if (isAppsError) void refetchApplications(); }} className="font-semibold underline underline-offset-2">Try again</button>
        </div>
      ) : !activeDriveId ? (
        <div className="p-12 text-center text-muted-foreground bg-gray-50 rounded-xl border-2 border-dashed">
          No placement drives are available yet. Create a drive before reviewing applications.
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground bg-gray-50 rounded-xl border-2 border-dashed">
          No applications found for this filter.
        </div>
      ) : (
        <div className={`${placementCard} overflow-hidden`}>
          <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Student ID
                </th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Status
                </th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Match
                </th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Readiness
                </th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Applied Date
                </th>
                <th className="p-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredApps.map((app) => (
                <tr key={app.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-navy-100 text-navy-700 flex items-center justify-center font-bold text-xs">
                        {app.studentId.slice(-2).toUpperCase()}
                      </div>
                      <span className="font-medium text-heading font-mono text-sm">
                        {app.studentId}
                      </span>
                    </div>
                  </td>
                  <td className="p-4">
                    <PlacementStatusBadge status={app.status} />
                  </td>
                  <td className="p-4 text-sm font-medium">
                    {typeof app.matchSnapshot?.requiredSkillCoverage === "number"
                      ? `${app.matchSnapshot.requiredSkillCoverage}%`
                      : "Not recorded"}
                  </td>
                  <td className="p-4 text-sm font-medium">
                    {typeof app.readinessSnapshot?.overallScore === "number"
                      ? `${Math.round(app.readinessSnapshot.overallScore)}/100`
                      : "Not recorded"}
                  </td>
                  <td className="p-4 text-sm text-muted-foreground">
                    {new Date(app.appliedAt).toLocaleDateString()}
                  </td>
                  <td className="p-4 text-right">
                    <Link href={`/placement/applications/${app.id}`}>
                      <Button variant="outline" size="sm">
                        Review
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}
