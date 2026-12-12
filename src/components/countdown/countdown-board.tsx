"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, ChevronDown, ChevronUp, Copy, Loader2, MessageCircle, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addStandardCountdown, deleteCountdownMessage, saveCountdownMessage, setCountdownSent, type CountdownData } from "@/app/actions/countdown";
import {
  AUDIENCES,
  LINKS,
  LINK_KEYS,
  buildParties,
  formatDay,
  messageState,
  pickRecipients,
  renderCountdownMessage,
  sendDateOf,
  type CountdownDraft,
  type CountdownMessage,
  type MessageState,
  type Party,
} from "@/lib/countdown";
import { WEDDING_SITE_URL } from "@/lib/site";
import { formatPhone, whatsappLink } from "@/lib/whatsapp";
import { partyFirstNames } from "@/lib/party";

const blank: CountdownDraft = { title: "", days_before: null, send_on: "", body: "Dear {first_name},\n\n", links: [], audience: "not_declined", enabled: true };
const toDraft = (m: CountdownMessage): CountdownDraft => ({
  title: m.title,
  days_before: m.days_before,
  send_on: m.send_on,
  body: m.body,
  links: m.links,
  audience: m.audience,
  enabled: m.enabled,
});

const STATE: Record<MessageState, { label: string; cls: string }> = {
  sent: { label: "All sent", cls: "bg-green-100 text-green-800" },
  off: { label: "Switched off", cls: "bg-muted text-muted-foreground" },
  due: { label: "Ready to send", cls: "bg-amber-100 text-amber-900" },
  upcoming: { label: "Scheduled", cls: "bg-secondary text-foreground" },
};

// Used for the preview when there are no guests yet.
const SAMPLE_HOST = { id: "", title: null, first_name: "Alex", last_name: null, phone: null, plus_one_of: null, rsvp_token: "preview", rsvp_responded_at: null };
const SAMPLE_PARTY: Party = { host: SAMPLE_HOST, members: [SAMPLE_HOST], phone: null };

const selectCls ="h-9 rounded-md border bg-background px-2 text-sm";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

// A message as WhatsApp will show it, written for the first guest in the list (or a made-up one).
function Bubble({ text }: { text: string }) {
  return <pre className="max-h-96 overflow-auto rounded-lg rounded-tl-none bg-[#e7ffdb] p-3 font-sans text-sm leading-relaxed whitespace-pre-wrap text-[#111]">{text}</pre>;
}

function MessageForm({ id, initial, onDone, sample, data }: { id: string | null; initial: CountdownDraft; onDone: () => void; sample: Party; data: CountdownData }) {
  const router = useRouter();
  const [d, setD] = useState<CountdownDraft>(initial);
  const [timing, setTiming] = useState<"days" | "date">(initial.send_on ? "date" : "days");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof CountdownDraft>(k: K, v: CountdownDraft[K]) => setD((cur) => ({ ...cur, [k]: v }));
  const draft: CountdownDraft = timing === "days" ? { ...d, send_on: null } : { ...d, days_before: null, send_on: d.send_on || null };
  const preview = renderCountdownMessage(draft, sample, { origin: WEDDING_SITE_URL, today: data.today, deadline: data.deadline });

  async function save() {
    setSaving(true);
    const r = await saveCountdownMessage(id, draft);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(id ? "Saved." : "Message added.");
    router.refresh();
    onDone();
  }

  return (
    <div className="grid gap-3">
      <Field label="Name (only you see this)">
        <Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="One month to go" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="When to send it">
          <div className="flex flex-wrap items-center gap-2">
            <select value={timing} onChange={(e) => setTiming(e.target.value as "days" | "date")} className={selectCls}>
              <option value="days">Days before the wedding</option>
              <option value="date">On a date</option>
            </select>
            {timing === "days" ? (
              <Input type="number" min={0} max={730} className="w-24" value={d.days_before ?? ""} onChange={(e) => set("days_before", e.target.value === "" ? null : Number(e.target.value))} />
            ) : (
              <Input type="date" className="w-44" value={d.send_on ?? ""} onChange={(e) => set("send_on", e.target.value)} />
            )}
          </div>
        </Field>
        <Field label="Who gets it">
          <select value={d.audience} onChange={(e) => set("audience", e.target.value as CountdownDraft["audience"])} className={selectCls}>
            {AUDIENCES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Message" hint="Leave a blank line between paragraphs. *Stars* make text bold in WhatsApp. {first_name}, {days}, {date} and {deadline} are filled in for each guest; a line with {deadline} is left out when no RSVP deadline is set.">
        <Textarea rows={10} value={d.body} onChange={(e) => set("body", e.target.value)} />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm text-muted-foreground">Links to add at the end</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {LINK_KEYS.map((k) => (
            <label key={k} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={d.links.includes(k)} onChange={(e) => set("links", e.target.checked ? [...d.links, k] : d.links.filter((x) => x !== k))} />
              <span>
                {LINKS[k].label} <span className="text-xs text-muted-foreground">· {LINKS[k].blurb}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={d.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Show it as ready to send when its date comes
      </label>
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground">How it looks for {partyFirstNames(sample.members)}:</p>
        <Bubble text={preview} />
      </div>
      <div className="flex gap-2">
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="size-4 animate-spin" />} {id ? "Save changes" : "Add message"}
        </Button>
        {id && (
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

export function CountdownBoard({ data }: { data: CountdownData }) {
  const router = useRouter();
  const { messages, sends, rsvps, deadline, today } = data;
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const parties = useMemo(() => buildParties(data.guests), [data.guests]);
  const sample: Party = parties[0] ?? SAMPLE_PARTY;
  const sentSet = useMemo(() => new Set(sends.map((s) => `${s.message_id}:${s.guest_id}`)), [sends]);
  const ctx = { origin: WEDDING_SITE_URL, today, deadline };

  const rows = messages.map((m) => {
    const rec = pickRecipients(parties, rsvps, m.audience);
    const sent = rec.send.filter((p) => sentSet.has(`${m.id}:${p.host.id}`)).length;
    return { m, rec, sent, state: messageState(m, today, { total: rec.send.length, sent }) };
  });
  const dueNow = rows.filter((r) => r.state === "due");

  function textFor(m: CountdownMessage, p: Party) {
    return renderCountdownMessage(m, p, ctx);
  }

  // window.open has to run synchronously inside the click, or the browser blocks it as a pop-up.
  function send(m: CountdownMessage, p: Party) {
    if (!p.phone) return;
    window.open(whatsappLink(p.phone, textFor(m, p)), "_blank", "noopener,noreferrer");
    setCountdownSent(m.id, p.host.id, true).then((r) => (r.ok ? router.refresh() : toast.error("Opened WhatsApp, but couldn't record it as sent.")));
  }

  async function undo(m: CountdownMessage, p: Party) {
    const r = await setCountdownSent(m.id, p.host.id, false);
    if (!r.ok) return toast.error(r.error);
    router.refresh();
  }

  async function copy(m: CountdownMessage, p: Party) {
    try {
      await navigator.clipboard.writeText(textFor(m, p));
      toast.success("Message copied");
    } catch {
      toast.error("Couldn't copy the message");
    }
  }

  async function remove(m: CountdownMessage) {
    if (!confirm(`Delete "${m.title}"? Its record of who has had it goes too.`)) return;
    const r = await deleteCountdownMessage(m.id);
    if (!r.ok) toast.error(r.error);
    router.refresh();
  }

  async function standard() {
    setAdding(true);
    const r = await addStandardCountdown();
    setAdding(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.added ? `Added ${r.added} message${r.added === 1 ? "" : "s"}.` : "Nothing to add: those dates have passed or the messages are already there.");
    router.refresh();
  }

  return (
    <div className="grid gap-5">
      {dueNow.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Ready to send: {dueNow.map((r) => `${r.m.title} (${r.rec.send.length - r.sent} to go)`).join(", ")}.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New message
        </Button>
        <Button variant="outline" onClick={standard} disabled={adding}>
          {adding && <Loader2 className="size-4 animate-spin" />} Add the standard countdown
        </Button>
      </div>

      {editing === "new" && (
        <section className="rounded-md border bg-card p-4">
          <h2 className="mb-3 text-lg font-medium">New message</h2>
          <MessageForm id={null} initial={blank} onDone={() => setEditing(null)} sample={sample} data={data} />
        </section>
      )}

      {rows.length === 0 && editing !== "new" && (
        <p className="text-sm text-muted-foreground">Nothing yet. &ldquo;Add the standard countdown&rdquo; creates a run of messages (3 months, 2 months, 1 month, 2 weeks, 1 week and 2 days to go) that you can edit.</p>
      )}

      {rows.map(({ m, rec, sent, state }) => {
        const isOpen = open === m.id;
        const late = state === "due" && sendDateOf(m) < today;
        return (
          <article key={m.id} className="rounded-md border bg-card p-4">
            {editing === m.id ? (
              <MessageForm id={m.id} initial={toDraft(m)} onDone={() => setEditing(null)} sample={rec.send[0] ?? sample} data={data} />
            ) : (
              <>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="font-medium">{m.title}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${STATE[state].cls}`}>{STATE[state].label}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {late ? "Was due " : ""}
                      {formatDay(sendDateOf(m))}
                      {m.days_before !== null && ` · ${m.days_before} day${m.days_before === 1 ? "" : "s"} before`} · {AUDIENCES.find((a) => a.value === m.audience)?.label}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {sent} of {rec.send.length} sent
                      {rec.noPhone > 0 && ` · ${rec.noPhone} with no phone number`}
                      {rec.duplicates > 0 && ` · ${rec.duplicates} share a number with someone else and get one message`}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant={state === "due" ? "default" : "outline"} onClick={() => setOpen(isOpen ? null : m.id)}>
                      <MessageCircle className="size-4" /> Send {isOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={`Edit ${m.title}`} onClick={() => setEditing(m.id)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={`Delete ${m.title}`} onClick={() => remove(m)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 grid gap-3 border-t pt-4">
                    {rec.send.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nobody in this group has a phone number yet.</p>
                    ) : (
                      <>
                        <p className="text-xs text-muted-foreground">Tap WhatsApp to open the message, ready to send, then press Send in WhatsApp. It is marked as sent when you tap.</p>
                        <ul className="grid divide-y rounded-md border">
                          {rec.send.map((p) => {
                            const done = sentSet.has(`${m.id}:${p.host.id}`);
                            return (
                              <li key={p.host.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium">{partyFirstNames(p.members)}</div>
                                  <div className="text-xs text-muted-foreground tabular-nums">{formatPhone(p.phone!)}</div>
                                </div>
                                {done && <Check className="size-4 text-green-600" aria-label="sent" />}
                                <Button size="sm" variant={done ? "outline" : "default"} onClick={() => send(m, p)}>
                                  <MessageCircle className="size-4" /> {done ? "Send again" : "WhatsApp"}
                                </Button>
                                <Button size="icon" variant="ghost" aria-label="Copy message" onClick={() => copy(m, p)}>
                                  <Copy className="size-4" />
                                </Button>
                                {done && (
                                  <Button size="icon" variant="ghost" aria-label="Mark as not sent" onClick={() => undo(m, p)}>
                                    <Undo2 className="size-4" />
                                  </Button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        <div className="grid gap-1">
                          <p className="text-xs text-muted-foreground">The message for {partyFirstNames(rec.send[0].members)}:</p>
                          <Bubble text={textFor(m, rec.send[0])} />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
