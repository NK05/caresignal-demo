import type { PatientLanguage } from "../../../lib/patient-i18n";

export const chatCopy = {
  en: { help: "Help and demo details", latest: "Go to latest messages", sending: "Sending…", failed: "Send not confirmed", retry: "Retry message", received: "Received by CareSignal", sent: "Sent", delivered: "Delivered", syncError: "Updates paused. Reconnecting…", draft: "Unsent text stays in this tab for up to 24 hours. Clear it on shared devices.", clear: "Clear draft", deliveryNote: "Simulator delivery is not clinician review." },
  sn: { help: "Rubatsiro nemashoko ekuedza", latest: "Enda kumeseji dzazvino", sending: "Iri kutumirwa…", failed: "Kutumirwa hakuna kusimbiswa", retry: "Edza kutumira zvakare", received: "Yagamuchirwa neCareSignal", sent: "Yatumirwa", delivered: "Yasvitswa", syncError: "Meseji itsva dzambomira. Tiri kubatanidzazve…", draft: "Mashoko asati atumirwa anogara mutab iyi kwemaawa anosvika 24. Adzime pamudziyo unogoverwa.", clear: "Dzima zvisati zvatumirwa", deliveryNote: "Kusvitswa kwekuedza hakurevi kuti mushandi weutano aongorora." },
  nd: { help: "Uncedo lemininingwane yokuzama", latest: "Yana emilayezweni yakamuva", sending: "Iyathunyelwa…", failed: "Ukuthunyelwa akuqinisekiswanga", retry: "Zama ukuthumela futhi", received: "Yamukelwe yiCareSignal", sent: "Ithunyelwe", delivered: "Ifikile", syncError: "Imilayezo emitsha imisiwe. Siyaxhuma futhi…", draft: "Okungakathunyelwa kuhlala kule thebhu okwamahora afika ku-24. Kusule kumshini owabelwana ngawo.", clear: "Sula okungakathunyelwa", deliveryNote: "Ukufika kokuzama akutsho ukuthi umsebenzi wezempilakahle usehlolile." },
} satisfies Record<PatientLanguage, Record<string, string>>;

export interface OutgoingMessage { id: string; content: string; createdAt: string; status: "sending" | "failed" }
const prefix = "caresignal-chat-v1:";
const ttl = 24 * 60 * 60 * 1000;
export function saveChatDraft(scope: string | undefined, draft: string, outbox: OutgoingMessage | null) {
  if (!scope) return;
  try {
    if (!draft && !outbox) sessionStorage.removeItem(prefix + scope);
    else sessionStorage.setItem(prefix + scope, JSON.stringify({ draft, outbox, updatedAt: Date.now() }));
  } catch { /* Storage restrictions must not block a conversation. */ }
}
export function loadChatDraft(scope: string | undefined): { draft: string; outbox: OutgoingMessage | null } {
  const empty = { draft: "", outbox: null };
  if (!scope) return empty;
  try {
    const raw = sessionStorage.getItem(prefix + scope);
    if (!raw) return empty;
    const data = JSON.parse(raw);
    if (typeof data.updatedAt !== "number" || Date.now() - data.updatedAt > ttl || data.updatedAt > Date.now() || typeof data.draft !== "string" || data.draft.length > 1000) {
      sessionStorage.removeItem(prefix + scope); return empty;
    }
    const box = data.outbox;
    const valid = box && typeof box.id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(box.id) && typeof box.content === "string" && box.content.length > 0 && box.content.length <= 1000 && typeof box.createdAt === "string" && Number.isFinite(Date.parse(box.createdAt));
    return { draft: data.draft, outbox: valid ? { ...box, status: "failed" } : null };
  } catch { return empty; }
}

export function messageTime(value: string, date = false): string {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "";
  return date ? parsed.toLocaleDateString("en-GB") : parsed.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
