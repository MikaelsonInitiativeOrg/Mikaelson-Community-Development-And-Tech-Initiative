import { getDb } from "@/lib/db";
import {
  sendEmail,
  buildSponsorshipNotificationEmail,
  buildSponsorshipReceiptEmail,
  TEAM_EMAILS,
} from "@/lib/email";

/**
 * Sends the donor's receipt and the team's alert for one Paystack payment,
 * once.
 *
 * Both the thank-you page and the Paystack webhook call this for the same
 * payment, often at the same moment and on different server instances, so
 * "already sent" is kept in Postgres (sponsorship_emails), not in memory:
 *
 * - A caller first claims the reference. While one caller holds the claim,
 *   the other gets `busy` (the webhook answers with an error so Paystack
 *   retries later; the thank-you page just shows its page).
 * - The receipt and the alert are marked sent one by one, so a retry after
 *   a partial failure only sends what is still missing.
 * - A failed attempt releases its claim at once; a claim left by a crashed
 *   instance expires after two minutes.
 *
 * Without a database (local development) it falls back to an in-memory
 * record for this process.
 */

interface ProcessSponsorshipParams {
  reference: string;
  amount: number;
  email: string;
  organization?: string;
  contactName?: string;
}

type Result =
  | { ok: true; alreadyProcessed: boolean }
  | { ok: false; busy?: boolean; error: string };

type Sent = { receipt: boolean; team: boolean };

let tableReady = false;

async function claim(reference: string): Promise<Sent | "busy" | "done"> {
  const sql = getDb();
  if (!sql) return claimInMemory(reference);

  if (!tableReady) {
    await sql`CREATE TABLE IF NOT EXISTS sponsorship_emails (
      reference TEXT PRIMARY KEY,
      claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      receipt_sent_at TIMESTAMPTZ,
      team_sent_at TIMESTAMPTZ,
      done_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
    tableReady = true;
  }

  // Takes a new reference, or one whose earlier attempt failed or expired.
  const rows = await sql`
    INSERT INTO sponsorship_emails (reference) VALUES (${reference})
    ON CONFLICT (reference) DO UPDATE SET claimed_at = NOW()
      WHERE sponsorship_emails.done_at IS NULL
        AND sponsorship_emails.claimed_at < NOW() - INTERVAL '2 minutes'
    RETURNING receipt_sent_at, team_sent_at`;
  if (rows.length) {
    return { receipt: !!rows[0].receipt_sent_at, team: !!rows[0].team_sent_at };
  }

  const [row] = await sql`SELECT done_at FROM sponsorship_emails WHERE reference = ${reference}`;
  return row?.done_at ? "done" : "busy";
}

async function mark(reference: string, part: "receipt" | "team" | "done") {
  const sql = getDb();
  if (!sql) return markInMemory(reference, part);
  if (part === "receipt") {
    await sql`UPDATE sponsorship_emails SET receipt_sent_at = NOW() WHERE reference = ${reference}`;
  } else if (part === "team") {
    await sql`UPDATE sponsorship_emails SET team_sent_at = NOW() WHERE reference = ${reference}`;
  } else {
    await sql`UPDATE sponsorship_emails SET done_at = NOW() WHERE reference = ${reference}`;
  }
}

async function release(reference: string) {
  const sql = getDb();
  if (!sql) return releaseInMemory(reference);
  await sql`UPDATE sponsorship_emails SET claimed_at = 'epoch' WHERE reference = ${reference}`;
}

export async function processSponsorshipEmail({
  reference,
  amount,
  email,
  organization,
  contactName,
}: ProcessSponsorshipParams): Promise<Result> {
  if (!reference) return { ok: true, alreadyProcessed: true };

  let sent: Sent;
  try {
    const claimed = await claim(reference);
    if (claimed === "done") return { ok: true, alreadyProcessed: true };
    if (claimed === "busy") return { ok: false, busy: true, error: "Another request is sending these emails" };
    sent = claimed;
  } catch (err) {
    console.error(`Sponsorship emails: could not record ${reference}`, err);
    return { ok: false, error: "Could not record the sponsorship" };
  }

  const name = contactName || organization || "Generous Supporter";

  try {
    // 1. The donor's receipt and thank-you.
    if (email && !sent.receipt) {
      const res = await sendEmail({
        to: email,
        subject: `Thank you for your sponsorship of ₦${amount.toLocaleString("en-NG")} | Mikaelson Initiative`,
        html: buildSponsorshipReceiptEmail({ organization, name, amount, reference }),
      });
      if (!res.ok) throw new Error(`Receipt to donor failed: ${res.error ?? "unknown error"}`);
      await mark(reference, "receipt");
    }

    // 2. The alert to the Mikaelson team.
    if (!sent.team) {
      const res = await sendEmail({
        to: TEAM_EMAILS.donations,
        subject: `[Sponsorship Received] ₦${amount.toLocaleString("en-NG")} from ${organization || name}`,
        replyTo: email || undefined,
        html: buildSponsorshipNotificationEmail({ organization, name, email, amount, reference }),
      });
      if (!res.ok) throw new Error(`Team alert failed: ${res.error ?? "unknown error"}`);
      await mark(reference, "team");
    }

    await mark(reference, "done");
    return { ok: true, alreadyProcessed: false };
  } catch (err) {
    console.error(`Sponsorship emails for ${reference} failed:`, err);
    await release(reference).catch(() => {});
    return { ok: false, error: err instanceof Error ? err.message : "Email error" };
  }
}

/* ------------------------------------ In-memory fallback (no database) */

const memory = new Map<string, { claimed: boolean; receipt: boolean; team: boolean; done: boolean }>();

function claimInMemory(reference: string): Sent | "busy" | "done" {
  const entry = memory.get(reference);
  if (entry?.done) return "done";
  if (entry?.claimed) return "busy";
  const next = entry ?? { claimed: false, receipt: false, team: false, done: false };
  next.claimed = true;
  memory.set(reference, next);
  if (memory.size > 2000) memory.delete(memory.keys().next().value!);
  return { receipt: next.receipt, team: next.team };
}

function markInMemory(reference: string, part: "receipt" | "team" | "done") {
  const entry = memory.get(reference);
  if (entry) entry[part] = true;
}

function releaseInMemory(reference: string) {
  const entry = memory.get(reference);
  if (entry) entry.claimed = false;
}
