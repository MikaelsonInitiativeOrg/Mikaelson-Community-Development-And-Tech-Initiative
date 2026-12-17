import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { processSponsorshipEmail } from "@/lib/sponsorship-notification";
import { INITIATIVE_SPONSOR_REFERENCE } from "@/lib/paystack-reference";

/**
 * The one Paystack webhook for every Mikaelson project that takes payments.
 *
 * Paystack allows a single webhook URL per account, so this is the URL set
 * in the dashboard (Settings → API Keys & Webhooks):
 *
 *   https://www.mikaelsoninitiative.org/api/paystack/webhook
 *
 * Each project starts its payments with its own reference prefix, and this
 * route sends each event to the project it belongs to:
 *
 *   MCDTI-SP-…              Initiative sponsorship (this site, handled here)
 *   MIRC27-T-…              Research Conference 2027 tickets
 *   msc_…                   School Club sponsorships
 *   mias-library-…          Institute library (book) contributions
 *   mias-cohort-donation-…  Institute cohort donations
 *
 * Forwarded events keep their exact body and Paystack's signature, so each
 * project still checks the signature itself with the same secret key. If a
 * project fails, this returns an error so Paystack retries later; every
 * project's handler is safe to run twice for the same payment.
 */

const FORWARD: { prefix: string; project: string; url: string }[] = [
  {
    prefix: "MIRC27-T-",
    project: "Research Conference 2027",
    url: "https://conference.mikaelsongroup.com/api/paystack/webhook",
  },
  {
    prefix: "msc_",
    project: "School Club",
    url: "https://mikaelson-school-club-backend-y7od.vercel.app/api/webhooks/paystack",
  },
  {
    prefix: "mias-library-",
    project: "Institute library",
    url: "https://institute.mikaelsoninitiative.org/api/webhooks/paystack",
  },
  {
    prefix: "mias-cohort-donation-",
    project: "Institute cohort donations",
    url: "https://institute.mikaelsoninitiative.org/api/webhooks/paystack",
  },
];

type PaystackEvent = {
  event?: string;
  data?: {
    reference?: string;
    status?: string;
    amount?: number | string;
    customer?: { email?: string };
    metadata?: { project?: string; giving_as?: string; organization?: string; contact_name?: string } | string | null;
  };
};

function validSignature(raw: string, signature: string, secret: string) {
  const expected = Buffer.from(createHmac("sha512", secret).update(raw).digest("hex"), "hex");
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(req: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ error: "Paystack secret is not configured" }, { status: 503 });
  }

  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature") ?? "";
  if (!signature || !validSignature(raw, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const reference = typeof event.data?.reference === "string" ? event.data.reference : "";

  // Another project's payment: pass it on untouched.
  const target = FORWARD.find((f) => reference.startsWith(f.prefix));
  if (target) {
    const res = await fetch(target.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-paystack-signature": signature },
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }).catch((err: unknown) => {
      console.error(`Paystack webhook: forwarding ${reference} to ${target.project} failed`, err);
      return null;
    });
    if (!res?.ok) {
      console.error(`Paystack webhook: ${target.project} answered ${res?.status ?? "nothing"} for ${reference}`);
      return NextResponse.json({ error: `${target.project} did not accept the event` }, { status: 502 });
    }
    return NextResponse.json({ received: true, project: target.project });
  }

  // This site's own sponsorships. Older ones (before the MCDTI-SP- prefix)
  // are recognised by the organisation details the sponsor popup sends.
  const meta = typeof event.data?.metadata === "object" && event.data.metadata ? event.data.metadata : {};
  const isInitiativeSponsorship =
    INITIATIVE_SPONSOR_REFERENCE.test(reference) ||
    meta.project === "initiative-sponsorship" ||
    (meta.giving_as === "organization" && !!meta.organization);

  if (event.event === "charge.success" && event.data?.status === "success" && isInitiativeSponsorship) {
    const result = await processSponsorshipEmail({
      reference,
      amount: Number(event.data.amount) / 100,
      email: event.data.customer?.email ?? "",
      organization: meta.organization,
      contactName: meta.contact_name,
    });
    // Failed, or the thank-you page is sending them right now: answer with
    // an error so Paystack retries later. Nothing is ever sent twice.
    if (!result.ok) {
      return NextResponse.json(
        { error: result.busy ? "Sponsorship emails are being sent" : "Could not send the sponsorship emails" },
        { status: result.busy ? 503 : 500 },
      );
    }
    return NextResponse.json({ received: true, project: "Initiative sponsorship" });
  }

  // Anything else (other event types, payment links or a product that
  // isn't wired up yet) is acknowledged so Paystack stops retrying.
  if (event.event === "charge.success") {
    console.warn(`Paystack webhook: no project claims reference ${reference || "(none)"}`);
  }
  return NextResponse.json({ received: true });
}
