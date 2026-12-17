"use client";

import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  Copy,
  HeartHandshake,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  BANK_ACCOUNTS,
  CONFIRM_EMAIL,
  GTBANK_INTERNATIONAL_WIRE,
  INTERNATIONAL_ACCOUNTS,
  LOCAL_ACCOUNTS,
  PARTNER_EMAIL,
} from "./data";
import styles from "./give-dialog.module.css";

/**
 * The "give" popup.
 *
 * - Individuals give by bank transfer (local NGN or international USD/GBP/EUR wire with GTBank SWIFT code).
 * - Organisations can choose between Direct Bank / Wire Transfer (NGN & USD/GBP/EUR) or Pay Online (Paystack).
 * - Buttons that don't say who is giving ("any") get a two-way switch.
 */

type Who = "individual" | "company";

const TITLES = {
  individual: "Give as an individual",
  company: "Give as a company or organization",
  any: "Support the Mikaelson Initiative",
} as const;

export function GiveButton({
  as,
  className,
  children,
}: {
  as: "individual" | "company" | "any";
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState<Who>(as === "company" ? "company" : "individual");
  const [instant, setInstant] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const shown: Who = as === "any" ? who : as;

  const pick = (w: Who, fromKeyboard = false) => {
    setInstant(fromKeyboard);
    setWho(w);
  };

  const onTabKey = (e: KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next: Who =
      e.key === "Home" ? "individual" : e.key === "End" ? "company" : who === "individual" ? "company" : "individual";
    pick(next, true);
    tabs.current[next === "individual" ? 0 : 1]?.focus();
  };

  const tab = (w: Who, i: number, icon: ReactNode, label: string) => (
    <button
      key={w}
      ref={(el) => {
        tabs.current[i] = el;
      }}
      type="button"
      role="tab"
      id={`give-tab-${w}`}
      aria-selected={who === w}
      aria-controls={`give-panel-${w}`}
      tabIndex={who === w ? 0 : -1}
      onClick={() => pick(w)}
      className={`relative z-10 inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0097A7] ${
        who === w ? "text-[#050A0A]" : "text-[#003E45]/70 hover:text-[#003E45] dark:text-white/60 dark:hover:text-white"
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) {
            setInstant(true);
            setWho(as === "company" ? "company" : "individual");
          }
        }}
      >
        <DialogContent
          className={`${styles.dialog} max-h-[calc(100svh-2rem)] max-w-[calc(100%-2rem)] gap-0 overflow-y-auto rounded-3xl border-0 bg-white p-0 shadow-[0_40px_100px_-40px_rgb(0_62_69/0.55)] sm:max-w-[560px] dark:bg-[#0b1414] dark:ring-1 dark:ring-white/10`}
        >
          {/* Header: warm tint, a heart and the title. */}
          <div className="rounded-t-3xl bg-[#EEFCFC] px-6 pt-7 pb-6 sm:px-8 dark:bg-[#5CE1E6]/[0.07]">
            <span className="flex size-12 items-center justify-center rounded-full bg-[#003E45] text-[#5CE1E6] dark:bg-[#5CE1E6] dark:text-[#003E45]">
              <HeartHandshake className="size-6" aria-hidden="true" />
            </span>
            <DialogTitle className="mt-4 pr-8 text-[24px] leading-tight font-bold tracking-[-0.015em] text-[#003E45] dark:text-white">
              {TITLES[as]}
            </DialogTitle>
            <DialogDescription className="mt-2 text-[15px] leading-relaxed text-[#555] dark:text-white/65">
              {shown === "individual"
                ? "Thank you for standing beside young people across Africa. Give by bank transfer in Nigeria, by international wire, or by card online with Paystack."
                : "Thank you for partnering with us to empower young African leaders. Give by bank transfer or pay securely online."}
            </DialogDescription>

            {as === "any" && (
              <div
                role="tablist"
                aria-label="Who is giving?"
                onKeyDown={onTabKey}
                className="relative mt-6 flex rounded-full bg-white p-1 ring-1 ring-[#003E45]/10 dark:bg-white/5 dark:ring-white/10"
              >
                <span
                  aria-hidden="true"
                  className={`${styles.thumb} absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#5CE1E6] shadow-[0_4px_12px_-6px_rgb(0_62_69/0.5)]`}
                  data-at={who === "company" ? "transfer" : "online"}
                  data-instant={instant || undefined}
                />
                {tab("individual", 0, <User className="size-4" aria-hidden="true" />, "Individual")}
                {tab("company", 1, <Building2 className="size-4" aria-hidden="true" />, "Organisation")}
              </div>
            )}
          </div>

          <div
            role={as === "any" ? "tabpanel" : undefined}
            id={`give-panel-${shown}`}
            aria-labelledby={as === "any" ? `give-tab-${shown}` : undefined}
            key={shown}
            className={`${styles.panel} px-6 py-6 sm:px-8 sm:pb-8`}
          >
            {shown === "individual" ? <BankTransfer who="individual" /> : <OrganisationGiving />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
/* ------------------------------------------------------ Bank Transfer (Local & International) */

function BankTransfer({ who = "individual" }: { who?: "individual" | "company" }) {
  const [category, setCategory] = useState<"local" | "international">("local");
  const [showNotice, setShowNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [selectedAccIndex, setSelectedAccIndex] = useState(0);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [payOnline, setPayOnline] = useState(false);

  const currentAccount = BANK_ACCOUNTS[selectedAccIndex] || BANK_ACCOUNTS[0];

  if (payOnline) {
    return (
      <div>
        <OnlinePayment who="individual" />
        <p className="mt-4 border-t border-black/10 pt-4 text-center text-[13px] text-[#555] dark:border-white/10 dark:text-white/60">
          <button
            type="button"
            onClick={() => setPayOnline(false)}
            className="font-semibold text-[#003E45] underline underline-offset-2 dark:text-[#5CE1E6]"
          >
            Pay by bank transfer instead
          </button>
        </p>
      </div>
    );
  }

  const submitNotice = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanAmount = Number(amount.replace(/[^\d.]/g, ""));
    if (!cleanAmount || cleanAmount < 1) {
      setError("Please enter a valid amount.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/sponsor/transfer-notice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: who === "company" && orgName.trim() ? `${orgName.trim()} (Attn: ${name.trim()})` : name.trim(),
          email: email.trim(),
          bank: currentAccount.bank,
          currency: currentAccount.currency,
          amount: cleanAmount,
          reference: reference.trim() || undefined,
          note: who === "company" && orgName.trim() ? `Organisation: ${orgName.trim()}` : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setSuccess(email);
      } else {
        setError(data.error || "Unable to send your notice right now.");
      }
    } catch {
      setError("Network error. Please try again or email us directly.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Currency Category Toggle: Local (NGN) vs International (USD, GBP, EUR) */}
      <div className="flex rounded-full bg-[#EEFCFC] p-1 dark:bg-white/5">
        <button
          type="button"
          onClick={() => setCategory("local")}
          className={`flex-1 rounded-full py-2 text-center text-xs font-bold transition-colors ${
            category === "local"
              ? "bg-[#003E45] text-white shadow-sm dark:bg-[#5CE1E6] dark:text-[#050A0A]"
              : "text-[#003E45]/70 hover:text-[#003E45] dark:text-white/60 dark:hover:text-white"
          }`}
        >
          🇳🇬 Local Transfer (NGN ₦)
        </button>
        <button
          type="button"
          onClick={() => setCategory("international")}
          className={`flex-1 rounded-full py-2 text-center text-xs font-bold transition-colors ${
            category === "international"
              ? "bg-[#003E45] text-white shadow-sm dark:bg-[#5CE1E6] dark:text-[#050A0A]"
              : "text-[#003E45]/70 hover:text-[#003E45] dark:text-white/60 dark:hover:text-white"
          }`}
        >
          🌐 International Wire (USD, GBP, EUR)
        </button>
      </div>

      {category === "local" ? (
        /* Local NGN Accounts */
        <div className="mt-4 flex flex-col gap-3">
          {LOCAL_ACCOUNTS.map((a) => (
            <div key={a.accountNumber} className="relative overflow-hidden rounded-2xl bg-[#003E45] p-5 text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-[radial-gradient(closest-side,rgb(92_225_230/0.3),transparent)]"
              />
              <div className="relative flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#5CE1E6]">{a.bank}</p>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase text-white/90">
                  {a.currency} ({a.currencySymbol})
                </span>
              </div>
              <div className="relative mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[24px] font-bold tracking-[0.08em] tabular-nums">{a.accountNumber}</span>
                <CopyButton value={a.accountNumber} label={`${a.bank} account number`} />
              </div>
              <p className="relative mt-2 text-[14px] leading-snug text-white/80">{a.accountName}</p>
            </div>
          ))}
        </div>
      ) : (
        /* International Domiciliary Accounts (USD, GBP, EUR) */
        <div className="mt-4 flex flex-col gap-3">
          {/* GTBank SWIFT / BIC Code Box */}
          <div className="relative overflow-hidden rounded-2xl border border-[#5CE1E6]/40 bg-[#003E45]/[0.05] p-4.5 sm:p-5 dark:border-[#5CE1E6]/30 dark:bg-white/[0.04]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold tracking-wider uppercase text-[#0b6b75] dark:text-[#5CE1E6]">
                  GTBank SWIFT / BIC Code
                </span>
                <p className="mt-0.5 font-mono text-[22px] font-bold tracking-[0.1em] text-[#003E45] dark:text-white">
                  {GTBANK_INTERNATIONAL_WIRE.swiftCode}
                </p>
              </div>
              <CopyButton value={GTBANK_INTERNATIONAL_WIRE.swiftCode} label="GTBank SWIFT code" />
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#555] dark:text-white/70">
              Required by international banks worldwide to route wires directly into our Guaranty Trust Bank domiciliary accounts.
            </p>
          </div>

          {/* Domiciliary Currency Cards */}
          {INTERNATIONAL_ACCOUNTS.map((a) => (
            <div key={a.accountNumber} className="relative overflow-hidden rounded-2xl bg-[#003E45] p-5 text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-[radial-gradient(closest-side,rgb(92_225_230/0.3),transparent)]"
              />
              <div className="relative flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#5CE1E6]">{a.bank}</p>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase text-white/90">
                  {a.currency} ({a.currencySymbol})
                </span>
              </div>
              <div className="relative mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[24px] font-bold tracking-[0.08em] tabular-nums">{a.accountNumber}</span>
                <CopyButton value={a.accountNumber} label={`${a.bank} account number`} />
              </div>
              <p className="relative mt-2 text-[14px] leading-snug text-white/80">{a.accountName}</p>
            </div>
          ))}

          {/* Expandable Wire Routing / Correspondent Banks Details */}
          <details className="group rounded-2xl border border-[#003E45]/15 bg-[#FAFDFD] p-4 text-[13px] dark:border-white/10 dark:bg-white/5">
            <summary className="flex cursor-pointer items-center justify-between font-semibold text-[#003E45] dark:text-[#5CE1E6]">
              <span>Correspondent banking & wire routing details</span>
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 space-y-3 border-t border-black/5 pt-3 dark:border-white/5">
              <div>
                <strong className="block font-semibold text-[#222] dark:text-white">Beneficiary Bank:</strong>
                <span className="text-[#555] dark:text-white/70">
                  {GTBANK_INTERNATIONAL_WIRE.bankName} &bull; {GTBANK_INTERNATIONAL_WIRE.bankAddress}
                </span>
              </div>
              <div>
                <strong className="block font-semibold text-[#222] dark:text-white">USD ($) Transfers via Citibank NY:</strong>
                <span className="text-[#555] dark:text-white/70">
                  Correspondent: Citibank, New York &bull; SWIFT: <code className="font-mono font-bold">CITIUS33</code> &bull; Fedwire/ABA: <code className="font-mono">021000089</code>
                </span>
              </div>
              <div>
                <strong className="block font-semibold text-[#222] dark:text-white">GBP (£) Transfers via Standard Chartered London:</strong>
                <span className="text-[#555] dark:text-white/70">
                  Correspondent: Standard Chartered Bank, London &bull; SWIFT: <code className="font-mono font-bold">SCBLGB2L</code> &bull; Sort Code: <code className="font-mono">60-91-04</code>
                </span>
              </div>
              <div>
                <strong className="block font-semibold text-[#222] dark:text-white">EUR (€) Transfers via Citibank London:</strong>
                <span className="text-[#555] dark:text-white/70">
                  Correspondent: Citibank, London &bull; SWIFT: <code className="font-mono font-bold">CITIGB2L</code> &bull; Sort Code: <code className="font-mono">18-50-08</code> (or Deutsche Bank Frankfurt, SWIFT: <code className="font-mono">DEUTDEFF</code>)
                </span>
              </div>
              <div className="rounded-lg bg-[#003E45]/5 p-2.5 text-[12px] leading-relaxed text-[#444] dark:bg-white/5 dark:text-white/75">
                <strong>Remittance Instruction:</strong> Please instruct your sending bank to include the Beneficiary Account Name and the specific account number in SWIFT Field 59/70 (Details of Payment).
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Confirmation Notice Form or Actions */}
      {success ? (
        <div className="mt-5 rounded-2xl bg-[#EEFCFC] p-5 text-[#003E45] dark:bg-[#003E45]/40 dark:text-[#5CE1E6]">
          <div className="flex items-center gap-2 font-bold text-[16px]">
            <Check className="size-5" />
            Transfer notice received!
          </div>
          <p className="mt-2 text-[14px] leading-relaxed text-[#333] dark:text-white/80">
            Thank you! A confirmation receipt has been sent to <strong>{success}</strong>. Our finance team will
            reconcile the transfer shortly.
          </p>
          <button
            type="button"
            onClick={() => {
              setSuccess(null);
              setShowNotice(false);
            }}
            className="mt-4 text-xs font-semibold text-[#003E45] underline dark:text-[#5CE1E6]"
          >
            Submit another notice
          </button>
        </div>
      ) : showNotice ? (
        <form
          onSubmit={submitNotice}
          className="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-[#FAFDFD] p-5 dark:border-white/10 dark:bg-white/5"
        >
          <p className="text-[14px] font-bold text-[#003E45] dark:text-[#5CE1E6]">
            Confirm your bank transfer
          </p>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[#444] dark:text-white/70">
              {who === "company" ? "Contact person name" : "Your name"}
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="Full Name"
            />
          </div>
          {who === "company" && (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#444] dark:text-white/70">Organisation / Company name</label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className={inputClass}
                placeholder="Company Ltd / Foundation"
              />
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[#444] dark:text-white/70">
              Your email (for confirmation receipt)
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="your.email@example.com"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#444] dark:text-white/70">Account transferred to</label>
              <select
                value={selectedAccIndex}
                onChange={(e) => setSelectedAccIndex(Number(e.target.value))}
                className={`${inputClass} cursor-pointer`}
              >
                {BANK_ACCOUNTS.map((b, idx) => (
                  <option key={b.accountNumber} value={idx}>
                    {b.bank} ({b.currency} - {b.accountNumber})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#444] dark:text-white/70">
                Amount ({currentAccount.currencySymbol})
              </label>
              <input
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={inputClass}
                placeholder={`e.g. ${currentAccount.currency === "NGN" ? "25,000" : "500"}`}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[#444] dark:text-white/70">
              Transfer reference or teller note (optional)
            </label>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className={inputClass}
              placeholder="Reference number or narration"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="mt-2 flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#003E45] px-5 text-sm font-bold text-white transition-opacity hover:bg-[#002B30] disabled:opacity-50 dark:bg-[#5CE1E6] dark:text-[#050A0A]"
            >
              {busy ? "Sending confirmation…" : "Send transfer notice"}
            </button>
            <button
              type="button"
              onClick={() => setShowNotice(false)}
              className="inline-flex min-h-11 items-center rounded-full border border-black/10 px-4 text-xs font-semibold text-[#666] hover:bg-black/5 dark:border-white/15 dark:text-white/70"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="mt-5 text-[15px] leading-relaxed text-[#555] dark:text-white/65">
            When you&rsquo;ve completed your transfer, notify us so our finance team can verify and send your official receipt.
          </p>
          <div className="mt-4 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowNotice(true)}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#003E45] px-6 text-base font-semibold text-white shadow-[0_4px_0_-1px_#002B30] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#002B30] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0097A7] dark:bg-[#5CE1E6] dark:text-[#050A0A]"
            >
              <Check className="size-4" aria-hidden="true" />
              Notify us of your transfer
            </button>
            <a
              href={`mailto:${who === "company" ? PARTNER_EMAIL : CONFIRM_EMAIL}?subject=${encodeURIComponent(
                who === "company"
                  ? "Corporate Transfer confirmation: gift to the Mikaelson Initiative"
                  : "Transfer confirmation: my gift to the Mikaelson Initiative"
              )}`}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#003E45]/25 px-6 text-sm font-semibold text-[#003E45] transition-[transform,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-[#003E45] active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0097A7] dark:border-white/25 dark:text-white dark:hover:border-white"
            >
              <Mail className="size-4" aria-hidden="true" />
              Or email confirmation manually
            </a>
          </div>
          <p className="mt-3 text-center text-[13px] break-all text-[#555] dark:text-white/55">
            {who === "company" ? PARTNER_EMAIL : CONFIRM_EMAIL}
          </p>

          {who === "individual" ? (
            <p className="mt-4 border-t border-black/10 pt-4 text-center text-[13px] text-[#555] dark:border-white/10 dark:text-white/60">
              Prefer to pay with card online?{" "}
              <button
                type="button"
                onClick={() => setPayOnline(true)}
                className="font-semibold text-[#003E45] underline underline-offset-2 dark:text-[#5CE1E6]"
              >
                Pay with Paystack
              </button>
              .
            </p>
          ) : (
            <p className="mt-4 border-t border-black/10 pt-4 text-center text-[13px] text-[#555] dark:border-white/10 dark:text-white/60">
              Need a formal invoice, custom partnership, or MOU? Write to{" "}
              <a
                href={`mailto:${PARTNER_EMAIL}`}
                className="font-semibold text-[#003E45] underline underline-offset-2 dark:text-[#5CE1E6]"
              >
                {PARTNER_EMAIL}
              </a>
              .
            </p>
          )}
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------- Organisations */

function OrganisationGiving() {
  const [method, setMethod] = useState<"transfer" | "online">("transfer");

  return (
    <div>
      <div className="mb-6 flex rounded-full bg-[#EEFCFC] p-1 dark:bg-white/5">
        <button
          type="button"
          onClick={() => setMethod("transfer")}
          className={`flex-1 rounded-full py-2 text-center text-xs sm:text-sm font-semibold transition-colors ${
            method === "transfer"
              ? "bg-[#003E45] text-white shadow-sm dark:bg-[#5CE1E6] dark:text-[#050A0A]"
              : "text-[#003E45]/70 hover:text-[#003E45] dark:text-white/60 dark:hover:text-white"
          }`}
        >
          Bank / Wire Transfer
        </button>
        <button
          type="button"
          onClick={() => setMethod("online")}
          className={`flex-1 rounded-full py-2 text-center text-xs sm:text-sm font-semibold transition-colors ${
            method === "online"
              ? "bg-[#003E45] text-white shadow-sm dark:bg-[#5CE1E6] dark:text-[#050A0A]"
              : "text-[#003E45]/70 hover:text-[#003E45] dark:text-white/60 dark:hover:text-white"
          }`}
        >
          Pay Online (Paystack)
        </button>
      </div>

      {method === "transfer" ? <BankTransfer who="company" /> : <OnlinePayment who="company" />}
    </div>
  );
}

/* ---------------------------------------------------- Organisations */

const SUGGESTED = {
  company: [50_000, 100_000, 250_000, 500_000],
  individual: [5_000, 10_000, 25_000, 50_000],
};

const inputClass =
  "h-12 w-full rounded-xl border border-black/15 bg-white px-4 text-base text-[#111] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[#777] focus:border-[#0097A7] focus:ring-2 focus:ring-[#0097A7]/25 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45";

/** Paystack checkout started by the site (like Eyeline's): the server
 * creates the payment and Paystack's own checkout page takes the card.
 * Individuals skip the organisation field. */
function OnlinePayment({ who }: { who: "company" | "individual" }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const naira = Number(amount.replace(/[^\d]/g, ""));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (!naira || naira < 1000) {
      setError("Please enter an amount of at least ₦1,000.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization: who === "company" ? String(form.get("organization") ?? "") : undefined,
          name: String(form.get("name") ?? ""),
          email: String(form.get("email") ?? ""),
          amount: naira,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(
        res.status === 503
          ? "Card payment isn't available right now. Please pay by bank transfer instead."
          : (data.error ?? "Something went wrong. Please try again."),
      );
    } catch {
      setError("We couldn't reach the payment service. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {who === "company" && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-org`} className="text-[14px] font-semibold text-[#111] dark:text-white">
            Organisation name
          </label>
          <input id={`${id}-org`} name="organization" required minLength={2} autoComplete="organization" className={inputClass} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-[14px] font-semibold text-[#111] dark:text-white">
            Your name
          </label>
          <input id={`${id}-name`} name="name" required minLength={2} autoComplete="name" className={inputClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-email`} className="text-[14px] font-semibold text-[#111] dark:text-white">
            Email for the receipt
          </label>
          <input id={`${id}-email`} name="email" type="email" required autoComplete="email" className={inputClass} />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-[14px] font-semibold text-[#111] dark:text-white">Amount (₦)</legend>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED[who].map((n) => {
            const on = naira === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={on}
                onClick={() => setAmount(String(n))}
                className={`min-h-11 rounded-full px-4 text-[14px] font-semibold tabular-nums transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0097A7] ${
                  on
                    ? "bg-[#003E45] text-white dark:bg-[#5CE1E6] dark:text-[#050A0A]"
                    : "bg-[#EEFCFC] text-[#003E45] hover:bg-[#E0F7F8] dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                }`}
              >
                ₦{n.toLocaleString("en-NG")}
              </button>
            );
          })}
        </div>
        <label htmlFor={`${id}-amount`} className="sr-only">
          Or enter another amount in naira
        </label>
        <input
          id={`${id}-amount`}
          inputMode="numeric"
          placeholder="Or enter another amount"
          value={naira ? naira.toLocaleString("en-NG") : amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`${inputClass} tabular-nums`}
        />
      </fieldset>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#FEF3F2] px-4 py-3 text-[14px] leading-relaxed text-[#912018] dark:border-[#FDA29B]/30 dark:bg-[#FDA29B]/10 dark:text-[#FECDCA]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#5CE1E6] px-6 text-base font-bold text-[#050A0A] shadow-[0_8px_0_-2px_#003E45] transition-[translate,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:translate-y-[2px] hover:shadow-[0_5px_0_-2px_#003E45] active:translate-y-[6px] active:shadow-[0_1px_0_-2px_#003E45] disabled:cursor-default disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0097A7]"
      >
        {busy ? "Opening secure checkout…" : naira >= 1000 ? `Pay ₦${naira.toLocaleString("en-NG")} with Paystack` : "Continue to Paystack"}
        {!busy && <ArrowUpRight className="size-4" aria-hidden="true" />}
      </button>
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-[#555] dark:text-white/55">
        <Lock className="size-3.5" aria-hidden="true" />
        Secured by Paystack. Your receipt comes by email.
      </p>
      <p className="border-t border-black/10 pt-4 text-[14px] leading-relaxed text-[#555] dark:border-white/10 dark:text-white/60">
        Thinking of a longer partnership? Write to{" "}
        <a
          href={`mailto:${PARTNER_EMAIL}`}
          className="font-semibold break-all text-[#003E45] underline underline-offset-2 dark:text-[#5CE1E6]"
        >
          {PARTNER_EMAIL}
        </a>
        .
      </p>
    </form>
  );
}

/** "Copy" → "Copied": both labels share one grid cell, so the pill never resizes. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  const face =
    "col-start-1 row-start-1 flex items-center gap-1.5 transition-[opacity,filter] duration-200 ease-[ease] motion-reduce:[filter:none]";

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="inline-grid min-h-11 items-center rounded-full bg-white/10 px-4 text-sm font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-white/15 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5CE1E6]"
    >
      <span className={`${face} ${copied ? "opacity-0 blur-[2px]" : "opacity-100"}`} aria-hidden="true">
        <Copy className="size-3.5" />
        Copy
      </span>
      <span className={`${face} text-[#5CE1E6] ${copied ? "opacity-100" : "opacity-0 blur-[2px]"}`} aria-hidden="true">
        <Check className="size-3.5" />
        Copied
      </span>
      <span className="sr-only" aria-live="polite">
        {copied ? `${label} copied` : ""}
      </span>
    </button>
  );
}
