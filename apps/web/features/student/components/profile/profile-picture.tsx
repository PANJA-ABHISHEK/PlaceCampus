"use client";

import * as React from "react";
import { Camera, LoaderCircle, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/components/layout/user-menu";
import {
  useRemoveStudentProfilePicture,
  useUploadStudentProfilePicture,
} from "@/features/student/hooks/use-student-profile";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export function ProfilePicture({
  name,
  photoSrc,
  hasPhoto,
}: {
  name: string;
  photoSrc: string | null;
  hasPhoto: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = React.useState<string | null>(null);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const upload = useUploadStudentProfilePicture();
  const remove = useRemoveStudentProfilePicture();
  const isBusy = upload.isPending || remove.isPending;

  React.useEffect(() => {
    if (!selectedFile) return;
    const preview = URL.createObjectURL(selectedFile);
    const timer = window.setTimeout(() => setPreviewSrc(preview), 0);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(preview);
    };
  }, [selectedFile]);

  const chooseFile = (file?: File) => {
    if (!file) return;
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_TYPES[extension] || ALLOWED_TYPES[extension] !== file.type) {
      setValidationError("Choose a JPG, PNG, or WebP image.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setValidationError("Choose an image that is 5 MB or smaller.");
      setSelectedFile(null);
      return;
    }
    setValidationError(null);
    setSelectedFile(file);
  };

  const cancelSelection = () => {
    setSelectedFile(null);
    setValidationError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const savePhoto = async () => {
    if (!selectedFile) return;
    setValidationError(null);
    try {
      await upload.mutateAsync(selectedFile);
      cancelSelection();
      toast.success("Profile picture saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Try uploading the image again.";
      setValidationError(message);
      toast.error("Couldn't save your picture", { description: message });
    }
  };

  const removePhoto = async () => {
    setValidationError(null);
    try {
      await remove.mutateAsync();
      cancelSelection();
      toast.success("Profile picture removed");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Try removing the image again.";
      setValidationError(message);
      toast.error("Couldn't remove your picture", { description: message });
    }
  };

  const imageSrc = (selectedFile ? previewSrc : null) ?? photoSrc;

  return (
    <section aria-labelledby="profile-picture-heading" className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="relative h-[120px] w-[120px] shrink-0 self-center sm:self-auto">
          <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-orange-50 text-2xl font-bold text-[#E25A00] ring-4 ring-white shadow-sm">
            {imageSrc ? (
              <img src={imageSrc} alt={`${name}'s profile picture`} className="h-full w-full object-cover" />
            ) : (
              getInitials(name)
            )}
          </div>
          <button
            type="button"
            aria-label="Choose a profile picture"
            onClick={() => inputRef.current?.click()}
            disabled={isBusy}
            className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#FF6500] text-white shadow transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Select profile picture file"
            onChange={(event) => chooseFile(event.currentTarget.files?.[0])}
          />
        </div>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h3 id="profile-picture-heading" className="text-sm font-bold text-[#10264A]">Profile Picture</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">Use a clear photo so your account is easy to recognize. JPG, PNG, or WebP · up to 5 MB.</p>

          {selectedFile ? (
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button type="button" onClick={() => void savePhoto()} disabled={isBusy} className="h-9 rounded-xl bg-[#FF6500] px-3 text-xs font-semibold text-white hover:bg-orange-700">
                {upload.isPending ? <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
                Save Photo
              </Button>
              <Button type="button" variant="outline" onClick={cancelSelection} disabled={isBusy} className="h-9 rounded-xl px-3 text-xs">
                <X className="mr-1.5 h-4 w-4" />Cancel
              </Button>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={isBusy} className="h-9 rounded-xl border-orange-200 bg-white px-3 text-xs font-semibold text-orange-800 hover:bg-orange-50">
                <Upload className="mr-1.5 h-4 w-4" />{hasPhoto ? "Change Picture" : "Upload Picture"}
              </Button>
              {hasPhoto && (
                <Button type="button" variant="ghost" onClick={() => void removePhoto()} disabled={isBusy} className="h-9 rounded-xl px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                  {remove.isPending ? <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />}
                  Remove Photo
                </Button>
              )}
            </div>
          )}
          {selectedFile && <p className="mt-2 truncate text-[11px] text-slate-500">Previewing: {selectedFile.name}</p>}
          {validationError && <p role="alert" className="mt-2 text-xs font-medium text-rose-700">{validationError}</p>}
        </div>
      </div>
    </section>
  );
}
