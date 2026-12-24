"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { type PatientLanguage, patientText } from "../../../lib/patient-i18n";

import { workspaceText } from "../../../lib/patient-workspace-text";
import { chatCopy, loadChatDraft, saveChatDraft, messageTime, type OutgoingMessage } from "./chat-support";
import LanguageControl from "../language-control";
import ReadingDetails, { type ReadingCandidate } from "../reading-details";
import ReadingCorrection from "./reading-correction";

interface ConversationMessage {
  message_id: string;
  client_message_id?: string | null;
  language?: string;
  direction: "inbound" | "outbound";
  content: string;
  message_type: "patient" | "system" | "care_team";
  delivery_status: string;
  created_at: string;
}

interface PendingSubmission {
  id: string;
  candidate_payload: {
    systolic: number;
    diastolic: number;
    measured_at: string;
    medication_taken: string;
    missed_medication_reason_code?: string | null;
    context_codes: string[];
    note?: string | null;
  };
}

interface ConversationState {
  draft_scope?: string;
  correction_requested?: boolean;
  pending_source?: "ai" | "demo_script" | "structured" | null;
  channel_label: string;
  preferred_language: PatientLanguage;
  real_whatsapp_configured: boolean;
  messages: ConversationMessage[];
  pending_submission: PendingSubmission | null;
}

export default function ConversationPage() {
  const [conversation, setConversation] = useState<ConversationState | null>(null);
  const [error, setError] = useState<"conversationLoadError" | "sendError" | "actionError" | "saveError" | null>(null);
  const [busy, setBusy] = useState(false);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingSubmissionId, setEditingSubmissionId] = useState<string | null>(null);
  const operationVersion = useRef(0);
  const historyRef = useRef<HTMLElement>(null);
  const nearBottom = useRef(true);
  const lastPanel = useRef("");
  const [atBottom, setAtBottom] = useState(true);
  const [syncFailed, setSyncFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const draftRef = useRef("");
  const scopeRef = useRef<string | undefined>(undefined);
  const [outgoing, setOutgoing] = useState<OutgoingMessage | null>(null);
  const outboxRef = useRef<OutgoingMessage | null>(null);

  function changeDraft(value: string) {
    draftRef.current = value; setDraft(value);
    saveChatDraft(scopeRef.current, value, outboxRef.current);
  }
  function changeOutgoing(value: OutgoingMessage | null) {
    outboxRef.current = value; setOutgoing(value);
    saveChatDraft(scopeRef.current, draftRef.current, value);
  }
  function goToLatest() {
    nearBottom.current = true; setAtBottom(true);
    const history = historyRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }

  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let active = true;
    const version = ++operationVersion.current;
    fetch("/api/patient/conversation", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.detail ?? "Unable to load conversation.");
        return body as ConversationState;
      })
      .then((body) => {
        if (active && version === operationVersion.current) {
          setConversation(body);
          const saved = scopeRef.current !== body.draft_scope ? loadChatDraft(body.draft_scope) : { draft: draftRef.current, outbox: outboxRef.current };
          scopeRef.current = body.draft_scope;
          const recovered = saved.outbox && body.messages.some(message => message.client_message_id === saved.outbox?.id);
          const restoredDraft = recovered && saved.draft.trim() === saved.outbox?.content ? "" : saved.draft;
          draftRef.current = restoredDraft; setDraft(restoredDraft);
          outboxRef.current = recovered ? null : saved.outbox; setOutgoing(outboxRef.current);
          saveChatDraft(body.draft_scope, restoredDraft, outboxRef.current);
          if (body.correction_requested && body.pending_submission) setEditingSubmissionId(body.pending_submission.id);
        }
      })
      .catch(() => { if (active && version === operationVersion.current) setError("conversationLoadError"); })
      .finally(() => { if (active && version === operationVersion.current) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  // Refresh only while safe; cleanup and operation version prevent late reads
  // from replacing a newer mutation. Never recreate an editor from background reads.
  useEffect(() => {
    if (loading || busy || languageBusy || editingSubmissionId) return;
    let active = true;
    let inFlight = false;
    let controller: AbortController | null = null;
    async function refresh() {
      if (!active || inFlight || document.visibilityState === "hidden") return;
      const version = operationVersion.current;
      inFlight = true; controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 15000);
      try {
        const response = await fetch("/api/patient/conversation", { cache: "no-store", signal: controller.signal });
        const body = await response.json() as ConversationState;
        if (!response.ok) throw new Error("Refresh unavailable");
        if (active && version === operationVersion.current) {
          setConversation(body); setSyncFailed(false);
          if (body.draft_scope && body.draft_scope !== scopeRef.current) {
            const saved = loadChatDraft(body.draft_scope);
            scopeRef.current = body.draft_scope;
            draftRef.current = saved.draft; setDraft(saved.draft);
            outboxRef.current = saved.outbox; setOutgoing(saved.outbox);
          }
          const box = outboxRef.current;
          if (box && body.messages.some(message => message.client_message_id === box.id)) {
            const remaining = draftRef.current.trim() === box.content ? "" : draftRef.current;
            draftRef.current = remaining; setDraft(remaining);
            outboxRef.current = null; setOutgoing(null);
            saveChatDraft(scopeRef.current, remaining, null);
            setError(current => current === "sendError" ? null : current);
          }
        }
      } catch {
        if (active && version === operationVersion.current) setSyncFailed(true);
      } finally { window.clearTimeout(timeout); inFlight = false; }
    }
    const timer = window.setInterval(() => void refresh(), 5000);
    const focus = () => void refresh();
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => { active = false; window.clearInterval(timer); controller?.abort(); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); };
  }, [loading, busy, languageBusy, editingSubmissionId]);

  useEffect(() => {
    const history = historyRef.current;
    if (!history) return;
    const panelKey = (conversation?.pending_submission?.id ?? "") + ":" + (editingSubmissionId ?? "");
    if (nearBottom.current && conversation?.pending_submission && panelKey !== lastPanel.current) {
      const panel = history.querySelector<HTMLElement>("[data-reading-panel]");
      if (panel) history.scrollTop += panel.getBoundingClientRect().top - history.getBoundingClientRect().top;
    } else if (nearBottom.current) history.scrollTop = history.scrollHeight;
    lastPanel.current = panelKey;
  }, [conversation, outgoing, editingSubmissionId]);

  async function sendMessage(event?: FormEvent<HTMLFormElement>, retry?: OutgoingMessage) {
    event?.preventDefault();
    const message = retry?.content ?? draft.trim();
    if (!message || !conversation || loading || busy || languageBusy || editingSubmissionId) return;
    // A failed send must be retried or explicitly discarded before a new one.
    if (outboxRef.current && !retry) return;
    const box: OutgoingMessage = { id: retry?.id ?? crypto.randomUUID(), content: message, createdAt: retry?.createdAt ?? new Date().toISOString(), status: "sending" };
    ++operationVersion.current;
    nearBottom.current = true; setAtBottom(true);
    changeOutgoing(box);
    setBusy(true); setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/patient/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, client_message_id: box.id, draft_scope: scopeRef.current }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? "Unable to send message.");
      setConversation(body.conversation);
      changeDraft(""); changeOutgoing(null);
      if (body.conversation.correction_requested && body.conversation.pending_submission) {
        setEditingSubmissionId(body.conversation.pending_submission.id);
      }
    } catch {
      changeOutgoing({ ...box, status: "failed" });
      setError("sendError");
    } finally { window.clearTimeout(timeout); setBusy(false); }
  }

  async function act(action: "confirm" | "cancel") {
    const pending = conversation?.pending_submission;
    if (!pending || loading || busy || languageBusy) return;
    ++operationVersion.current;
    nearBottom.current = true;
    setBusy(true); setError(null);
    try {
      const response = await fetch(
        `/api/patient/conversation/${pending.id}/${action}`,
        { method: "POST" },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? "Unable to complete action.");
      setConversation(body.conversation);
    } catch {
      setError("actionError");
    } finally {
      setBusy(false);
    }
  }

  async function startExample() {
    if (!conversation || loading || busy || languageBusy) return;
    ++operationVersion.current;
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/patient/conversation/example", { method: "POST" });
      if (!response.ok) throw new Error("Example unavailable");
      setConversation(await response.json());
    } catch { setError("actionError"); }
    finally { setBusy(false); }
  }

  async function correctReading(candidate: ReadingCandidate) {
    const original = conversation?.pending_submission;
    if (!original || loading || busy || languageBusy) return;
    ++operationVersion.current;
    setBusy(true); setError(null);
    try {
      const response = await fetch(
        "/api/patient/submissions/" + original.id + "/correct",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(candidate) },
      );
      const body = await response.json();
      if (!response.ok || !body.revised_submission?.id) throw new Error("Correction unavailable");
      setConversation(current => current ? { ...current, pending_submission: body.revised_submission, pending_source: "structured", correction_requested: false } : current);
      setEditingSubmissionId(null);
    } catch {
      // Recover a correction committed before a lost response. Keep unsent editor
      // fields when the original candidate is still the pending server record.
      try {
        const response = await fetch("/api/patient/conversation", { cache: "no-store" });
        const body = await response.json() as ConversationState;
        if (!response.ok) throw new Error("Recovery unavailable");
        setConversation(body);
        if (body.pending_submission?.id !== original.id) setEditingSubmissionId(null);
        else setError("saveError");
      } catch { setError("saveError"); }
    } finally { setBusy(false); }
  }

  const pending = conversation?.pending_submission;
  const editing = Boolean(pending && editingSubmissionId === pending.id);
  const chat = chatCopy[conversation?.preferred_language ?? "en"];
  const ui = workspaceText(conversation?.preferred_language);
  const text = patientText(conversation?.preferred_language);
  return (
    <div lang={conversation?.preferred_language ?? "en"} className="flex h-dvh flex-col overflow-hidden bg-[#e7edea] text-slate-950">
      <header className="shrink-0 bg-[#075e54] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div>
            <Link className="text-sm font-semibold no-underline" href="/patient">← {text.back}</Link>
            <h1 className="mb-0 mt-1 text-lg font-semibold">{text.title}</h1>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
            {conversation?.real_whatsapp_configured ? ui.connected : ui.simulator}
          </span>
        </div>
      </header>
      <main className="relative mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col bg-[#f6f1e8] shadow-sm">
        <div className="max-h-[40dvh] shrink-0 overflow-y-auto border-b border-slate-200 bg-white px-4 py-2">
          <LanguageControl onBusyChange={setLanguageBusy} language={conversation?.preferred_language ?? "en"} disabled={!conversation || loading || busy || Boolean(pending)} onChanged={(language) => { ++operationVersion.current; setConversation(current => current ? { ...current, preferred_language: language } : current); }} />
          <p className="mb-1 mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs leading-4 text-amber-950">{text.safety}</p>
          <details className="mt-2 text-xs leading-5">
            <summary className="cursor-pointer font-semibold text-[#075e54]">{chat.help}</summary>
            <p>{ui.serviceHelp}</p><Link className="font-semibold underline" href="/patient">{ui.structured}</Link><p>{ui.sampleHelp}</p><p>{ui.historyLanguageNote}</p><p>{chat.draft}</p><p>{chat.deliveryNote}</p>
          </details>
          <button type="button" className="mt-2 min-h-10 rounded-lg border border-emerald-800 px-3 text-sm font-semibold text-emerald-900 disabled:opacity-50" disabled={!conversation || loading || busy || languageBusy || Boolean(pending)} onClick={() => void startExample()}>{ui.sampleButton}</button>
        </div>
        {error ? <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{ui[error]}<button type="button" className="ml-3 min-h-12 font-semibold underline" disabled={loading || busy || languageBusy} onClick={() => { setError(null); setLoading(true); setReloadKey(key => key + 1); }}>{ui.retry}</button></div> : null}
        {syncFailed ? <p role="status" className="m-0 shrink-0 bg-amber-50 px-4 py-1 text-xs text-amber-950">{chat.syncError}</p> : null}
        <section ref={historyRef} tabIndex={0} aria-label={ui.historyLabel} onScroll={() => { const node = historyRef.current; if (node) { const near = node.scrollHeight - node.scrollTop - node.clientHeight < 64; nearBottom.current = near; setAtBottom(near); } }} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4 [overflow-anchor:none] sm:p-6">
          {conversation?.messages.length ? conversation.messages.map((message, index) => (
            <article
              className={`shrink-0 max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
                message.message_type === "patient"
                  ? "ml-auto rounded-br-sm bg-[#d9fdd3]"
                  : message.message_type === "care_team"
                    ? "mr-auto rounded-bl-sm border border-emerald-200 bg-emerald-50"
                    : "mr-auto rounded-bl-sm bg-white"
              }`}
              key={message.message_id}
              lang={message.language && ["en", "sn", "nd"].includes(message.language) ? message.language : undefined}
            >
              {index === 0 || messageTime(message.created_at, true) !== messageTime(conversation.messages[index - 1].created_at, true) ? <p className="mb-2 mt-0 text-xs text-slate-500">{messageTime(message.created_at, true)}</p> : null}
              <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {message.message_type === "patient" ? text.you : message.message_type === "care_team" ? text.careTeam : text.template}
              </p>
              <p className="mb-0 mt-1 whitespace-pre-wrap break-words">{message.content}</p>
              <p className="mb-0 mt-2 flex flex-wrap justify-end gap-2 text-[11px] text-slate-500"><time dateTime={message.created_at}>{messageTime(message.created_at)}</time>{message.message_type === "patient" ? <span>{message.delivery_status === "delivered" ? chat.received : message.delivery_status === "sent" ? chat.sent : chat.failed}</span> : null}</p>
            </article>
          )) : <div className="m-auto max-w-md rounded-2xl bg-white p-5 text-center shadow-sm"><h2 className="m-0 text-lg font-semibold">{text.emptyTitle}</h2><p className="mb-0 mt-2 text-sm leading-6 text-slate-600">{text.emptyHelp}</p></div>}
          {outgoing ? <article className="ml-auto max-w-[86%] shrink-0 rounded-2xl bg-[#d9fdd3] px-4 py-3 text-sm"><p className="m-0 whitespace-pre-wrap break-words">{outgoing.content}</p><p role="status" className="mb-0 mt-2 text-xs text-slate-600"><time dateTime={outgoing.createdAt}>{messageTime(outgoing.createdAt)}</time> · {outgoing.status === "sending" ? chat.sending : chat.failed}</p>{outgoing.status === "failed" ? <button className="min-h-11 font-semibold underline" disabled={busy || loading || languageBusy || editing} type="button" onClick={() => void sendMessage(undefined, outgoing)}>{chat.retry}</button> : null}</article> : null}
          {pending && editing ? <div data-reading-panel className="shrink-0"><ReadingCorrection key={pending.id} candidate={pending.candidate_payload} language={conversation?.preferred_language ?? "en"} busy={loading || busy} onReview={correctReading} onCancel={() => setEditingSubmissionId(null)} /></div> : pending ? <section data-reading-panel aria-labelledby="extraction-heading" className="shrink-0 rounded-2xl border-2 border-[#25d366] bg-white p-5 shadow-sm"><p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#08766b]">{conversation?.pending_source === "demo_script" ? ui.sampleDraft : conversation?.pending_source === "ai" ? text.draft : ui.pending}</p><h2 className="mb-0 mt-2 text-lg font-semibold" id="extraction-heading">{text.check}</h2><ReadingDetails candidate={pending.candidate_payload} language={conversation?.preferred_language} /><div className="mt-5 flex flex-wrap gap-2"><button className="rounded-lg bg-[#075e54] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={loading || busy || languageBusy} onClick={() => void act("confirm")} type="button">{text.confirm}</button><button className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50" disabled={loading || busy || languageBusy} onClick={() => { nearBottom.current = true; setEditingSubmissionId(pending.id); }} type="button">{text.correct}</button><button className="px-3 py-2.5 text-sm font-semibold text-slate-600 disabled:opacity-50" disabled={loading || busy || languageBusy} onClick={() => void act("cancel")} type="button">{text.cancel}</button></div></section> : null}
        </section>
        {!atBottom ? <button type="button" onClick={goToLatest} className="absolute bottom-32 right-4 min-h-11 rounded-full border border-emerald-700 bg-white px-4 text-sm font-semibold text-emerald-900 shadow-lg">{chat.latest}</button> : null}
        <p className="m-0 shrink-0 px-4 py-1 text-[10px] leading-4 text-slate-500">{ui.channelSimulator} · {ui.translationNote}</p>
        <form className="flex shrink-0 gap-2 border-t border-slate-200 bg-white p-3 sm:p-4" onSubmit={event => void sendMessage(event)}>
          <label className="sr-only" htmlFor="conversation-message">{text.message}</label>
          <input className="min-h-12 min-w-0 flex-1 rounded-full border border-slate-300 px-4 text-base" disabled={!conversation || loading || busy || languageBusy || editing} id="conversation-message" name="message" maxLength={1000} value={draft} onChange={event => changeDraft(event.target.value)} placeholder={pending ? text.pendingPlaceholder : text.placeholder} required />
          <button className="min-h-12 rounded-full bg-[#25d366] px-5 text-sm font-semibold text-[#063f3a] disabled:opacity-50" disabled={!conversation || loading || busy || languageBusy || editing || Boolean(outgoing)} type="submit">{text.send}</button>
        </form>
        {draft || outgoing ? <button type="button" className="shrink-0 bg-white px-4 pb-2 text-left text-xs font-semibold underline disabled:opacity-50" disabled={busy} onClick={() => { changeDraft(""); changeOutgoing(null); setError(current => current === "sendError" ? null : current); }}>{chat.clear}</button> : null}
      </main>
    </div>
  );
}
