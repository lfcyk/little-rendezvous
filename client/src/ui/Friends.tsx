import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_NAME } from '@lr/shared';
import { useStore } from '../state/store.ts';

export function FriendsButton() {
  const friends = useStore((s) => s.friends);
  const [open, setOpen] = useState(false);
  const online = friends.filter((f) => f.online).length;
  return (
    <>
      <button onClick={() => setOpen(true)} className="soft-btn flex items-center gap-2 rounded-full px-4 py-2 text-[13px] text-ink">
        <span>friends</span>
        {friends.length > 0 && (
          <span className="flex items-center gap-1 text-ink-soft">
            {online > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[#7cc59a]" />}
            {friends.length}
          </span>
        )}
      </button>
      {open && createPortal(<FriendsDrawer onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function FriendsDrawer({ onClose }: { onClose: () => void }) {
  const { me, friends, outgoing, rename, inviteFriend, cancelInvite, removeFriend } = useStore();
  const [name, setName] = useState(me?.name ?? '');
  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  useEffect(() => setName(me?.name ?? ''), [me?.name]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusText: Record<string, string> = {
    sent: 'waiting for them…',
    declined: 'not this time.',
    expired: 'they didn’t see it in time.',
    busy: 'they’re in a little world right now.',
    offline: 'they’re away.',
    cancelled: '',
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-label="Friends">
      <button aria-label="Close" className="fade-in absolute inset-0 bg-ink/15" onClick={onClose} />
      <aside className="glass fade-in relative m-3 !bg-[#fdf8f2]/95 flex w-full max-w-sm flex-col rounded-[28px] p-6 text-left">
        <div className="flex items-start justify-between">
          <h2 className="font-display text-2xl font-light italic">friends</h2>
          <button onClick={onClose} className="text-ink-soft hover:text-ink" aria-label="Close">✕</button>
        </div>

        <div className="mt-5 rounded-2xl bg-white/50 p-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-ink-soft">friends know you as</p>
          {editing ? (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) rename(name);
                setEditing(false);
              }}
            >
              <input
                autoFocus
                value={name}
                maxLength={MAX_NAME}
                onChange={(e) => setName(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white/80 px-3 py-1.5 font-display text-lg outline-none focus:border-lavender"
              />
              <button className="soft-btn rounded-xl px-3 text-[13px]">save</button>
            </form>
          ) : (
            <button onClick={() => setEditing(true)} className="mt-1 font-display text-xl hover:underline">
              {me?.name ?? '…'} <span className="ml-1 text-[12px] text-ink-soft">edit</span>
            </button>
          )}
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">Strangers never see this. Only people you become friends with.</p>
        </div>

        <div className="mt-5 flex-1 overflow-y-auto">
          {friends.length === 0 ? (
            <p className="mt-6 text-center font-display text-[15px] italic leading-relaxed text-ink-soft">
              No friends yet.
              <br />
              Every friendship here starts with a stranger.
            </p>
          ) : (
            <ul className="space-y-2">
              {friends.map((f) => {
                const pending = outgoing?.friendId === f.id;
                return (
                  <li key={f.id} className="rounded-2xl bg-white/45 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className={`h-2 w-2 rounded-full ${f.online ? (f.busy ? 'bg-gold' : 'bg-[#7cc59a]') : 'bg-ink/15'}`} />
                      <span className="flex-1 truncate font-display text-[17px]">{f.name}</span>
                      {pending && outgoing?.status === 'sent' ? (
                        <button onClick={cancelInvite} className="text-[12px] text-ink-soft underline">cancel</button>
                      ) : (
                        <button
                          disabled={!f.online || f.busy}
                          onClick={() => inviteFriend(f.id)}
                          className="soft-btn rounded-full px-3 py-1 text-[12px] disabled:opacity-40"
                        >
                          {f.busy ? 'adventuring' : f.online ? 'invite' : 'away'}
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmRemove(confirmRemove === f.id ? null : f.id)}
                        className="text-[13px] text-ink-soft/60 hover:text-ink"
                        aria-label={`Remove ${f.name}`}
                      >
                        ⋯
                      </button>
                    </div>
                    {pending && outgoing && statusText[outgoing.status] && (
                      <p className="mt-1 pl-5 text-[12px] italic text-ink-soft">{statusText[outgoing.status]}</p>
                    )}
                    {confirmRemove === f.id && (
                      <div className="mt-2 flex items-center gap-2 pl-5 text-[12px] text-ink-soft">
                        let go of this friendship?
                        <button onClick={() => removeFriend(f.id)} className="underline">yes</button>
                        <button onClick={() => setConfirmRemove(null)} className="underline">no</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Invitations from friends, shown wherever you are (except mid-adventure). */
export function InviteToasts() {
  const invites = useStore((s) => s.invites);
  const respond = useStore((s) => s.respondInvite);
  if (!invites.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4">
      {invites.map((inv) => (
        <div key={inv.inviteId} className="glass fade-up pointer-events-auto flex w-full max-w-md items-center gap-4 rounded-3xl px-5 py-4">
          <span className="text-xl">✿</span>
          <p className="flex-1 text-[14px] leading-snug">
            <span className="font-display text-[16px] italic">{inv.from.name}</span>
            <br />
            <span className="text-ink-soft">would like to meet again.</span>
          </p>
          <button onClick={() => respond(inv.inviteId, false)} className="text-[12px] text-ink-soft underline">not now</button>
          <button onClick={() => respond(inv.inviteId, true)} className="cta rounded-full px-4 py-2 text-[13px]">go</button>
        </div>
      ))}
    </div>
  );
}
