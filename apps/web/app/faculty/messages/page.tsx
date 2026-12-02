'use client';

import { MessagingInbox } from '@/features/messaging/messaging-inbox';

export default function FacultyMessagesPage() {
  return (
    <div className="mx-auto h-[calc(100dvh-5.5rem)] min-h-0 max-w-[1400px] overflow-hidden sm:h-[calc(100dvh-6.5rem)] lg:h-[calc(100dvh-7.5rem)]">
      <MessagingInbox role="FACULTY" />
    </div>
  );
}
