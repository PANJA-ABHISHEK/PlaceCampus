'use client';

import * as React from 'react';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  LoaderCircle,
  MessageCircle,
  Search,
  Send,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/components/auth-provider';
import {
  useConversationMessages,
  useMarkConversationRead,
  useMessageConversations,
  useSendMessage,
} from './use-messaging';

export function MessagingInbox({ role }: { role: 'FACULTY' | 'STUDENT' }) {
  const { user } = useAuth();
  const list = useMessageConversations(Boolean(user));
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [body, setBody] = React.useState('');
  const [mobileChat, setMobileChat] = React.useState(false);
  const messagesPane = React.useRef<HTMLDivElement>(null);
  const visible = (list.data ?? []).filter((item) =>
    `${item.counterpartName} ${item.counterpartEmail} ${item.lastMessagePreview}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const active =
    visible.find((item) => item.id === selectedId) ??
    (selectedId ? list.data?.find((item) => item.id === selectedId) : visible[0]);
  const history = useConversationMessages(active?.id ?? null);
  const send = useSendMessage(active?.id ?? null);
  const markRead = useMarkConversationRead();

  React.useEffect(() => {
    if (!active?.id || selectedId !== active.id) return;
    if (active.unreadCount > 0) markRead.mutate(active.id);
    // Mark each newly selected conversation read once; query polling must not retrigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, selectedId]);

  React.useEffect(() => {
    const pane = messagesPane.current;
    if (pane) pane.scrollTo({ top: pane.scrollHeight, behavior: 'smooth' });
  }, [active?.id, history.data?.length]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = body.trim();
    if (!clean || !active || send.isPending) return;
    try {
      await send.mutateAsync(clean);
      setBody('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Message could not be sent.');
    }
  };

  const conversations = list.data ?? [];
  const unread = conversations.reduce((sum, item) => sum + item.unreadCount, 0);
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
      <div className="hidden shrink-0 gap-3 sm:grid sm:grid-cols-3 [@media(max-height:760px)]:hidden">
        <Summary
          label="Conversations"
          value={conversations.length}
          detail="Assigned campus contacts"
        />
        <Summary label="Unread messages" value={unread} detail="Waiting for your reply" />
        <Summary
          label="Recent activity"
          value={conversations.filter((item) => item.lastMessageAt).length}
          detail="Conversations with messages"
        />
      </div>

      <section className="grid min-h-0 min-w-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[300px_minmax(0,1fr)]">
        <aside
          className={`min-h-0 min-w-0 flex-col border-r border-slate-200 ${mobileChat ? 'hidden md:flex' : 'flex'}`}
        >
          <div className="shrink-0 border-b border-slate-100 p-4">
            <h2 className="font-bold text-[#0B1F44]">
              {role === 'FACULTY' ? 'Student conversations' : 'Faculty conversations'}
            </h2>
            <label className="relative mt-3 block">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                aria-label="Search conversations"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or message"
                className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400"
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
            {list.isLoading ? (
              <div className="p-5 text-sm text-slate-500">Loading conversations…</div>
            ) : null}
            {list.isError ? (
              <div className="p-5 text-sm text-rose-600">
                Could not load conversations.{' '}
                <button className="underline" onClick={() => void list.refetch()}>
                  Try again
                </button>
              </div>
            ) : null}
            {visible.map((conversation) => (
              <button
                key={conversation.id}
                onClick={() => {
                  setSelectedId(conversation.id);
                  setMobileChat(true);
                }}
                className={`w-full p-4 text-left transition hover:bg-orange-50/60 ${active?.id === conversation.id ? 'bg-orange-50' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <Avatar name={conversation.counterpartName} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-[#0B1F44]">
                        {conversation.counterpartName}
                      </p>
                      {conversation.lastMessageAt && (
                        <time className="shrink-0 text-[10px] text-slate-500">
                          {format(new Date(conversation.lastMessageAt), 'd MMM')}
                        </time>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {conversation.lastMessagePreview || 'No messages yet · Start a conversation'}
                    </p>
                  </div>
                  {conversation.unreadCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6500] px-1 text-[10px] font-bold text-white">
                      {conversation.unreadCount}
                    </span>
                  )}
                </div>
              </button>
            ))}
            {!list.isLoading && !list.isError && visible.length === 0 && (
              <div className="p-6 text-center text-sm text-slate-500">
                {search ? 'No matching conversations.' : 'No active assigned contacts yet.'}
              </div>
            )}
          </div>
        </aside>

        <div className={`min-h-0 min-w-0 flex-col ${mobileChat ? 'flex' : 'hidden md:flex'}`}>
          {active ? (
            <>
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 p-3 sm:p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"
                    aria-label="Back to conversations"
                    onClick={() => setMobileChat(false)}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <span className="hidden sm:block">
                    <Avatar name={active.counterpartName} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-bold text-[#0B1F44]">{active.counterpartName}</h2>
                    <p className="truncate text-xs text-slate-500">{active.counterpartEmail}</p>
                  </div>
                </div>
                {active.unreadCount > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                    {active.unreadCount} unread
                  </span>
                )}
              </header>
              <div
                ref={messagesPane}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#F8FAFC] p-3 sm:p-5"
              >
                {history.isLoading && (
                  <div className="flex justify-center p-8">
                    <LoaderCircle className="h-5 w-5 animate-spin text-orange-500" />
                  </div>
                )}
                {history.isError && (
                  <p className="p-4 text-center text-sm text-rose-600">
                    Could not load messages.{' '}
                    <button onClick={() => void history.refetch()} className="underline">
                      Try again
                    </button>
                  </p>
                )}
                {history.data?.map((message) => {
                  const own = message.senderId === user?.id;
                  return (
                    <div
                      key={message.id}
                      className={`flex ${own ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[78%] ${own ? 'rounded-br-sm bg-[#0B1F44] text-white' : 'rounded-bl-sm border border-slate-100 bg-white text-[#0B1F44]'}`}
                      >
                        <p className="whitespace-pre-wrap break-words text-sm leading-6">
                          {message.body}
                        </p>
                        <div
                          className={`mt-1.5 flex items-center justify-end gap-1 text-[10px] ${own ? 'text-white/60' : 'text-slate-400'}`}
                        >
                          <time>{format(new Date(message.createdAt), 'd MMM · h:mm a')}</time>
                          {own &&
                            (message.readAt ? (
                              <CheckCheck className="h-3.5 w-3.5" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!history.isLoading && !history.isError && history.data?.length === 0 && (
                  <div className="grid h-full place-items-center">
                    <div className="text-center">
                      <MessageCircle className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm text-slate-500">
                        Start the conversation with {active.counterpartName}.
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <form
                onSubmit={submit}
                className="flex shrink-0 items-end gap-2 border-t border-slate-200 bg-white p-2.5 sm:p-3"
              >
                <textarea
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  maxLength={2000}
                  rows={1}
                  placeholder={`Message ${active.counterpartName}…`}
                  aria-label="Message"
                  className="max-h-24 min-h-10 min-w-0 flex-1 resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400"
                />
                <button
                  type="submit"
                  disabled={!body.trim() || send.isPending}
                  className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#FF6500] px-3 sm:px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">{send.isPending ? 'Sending' : 'Send'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="hidden min-h-0 flex-1 place-items-center p-8 text-center md:grid">
              <div>
                <MessageCircle className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 font-semibold text-[#0B1F44]">Choose a conversation</p>
                <p className="mt-1 text-sm text-slate-500">
                  Select an assigned contact to read or send messages.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF1E8] text-sm font-bold text-[#C2410C]">
      {name
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || <UserRound className="h-5 w-5" />}
    </span>
  );
}
function Summary({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
      <p className="text-2xl font-extrabold text-[#0B1F44]">{value}</p>
      <p className="truncate text-xs text-slate-500">{detail}</p>
      <p className="sr-only">{label}</p>
    </div>
  );
}
