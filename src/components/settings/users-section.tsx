"use client";

// Users section (OWNER): list everyone, reset any CASHIER's password,
// create a new CASHIER account. The OWNER's own account/role is never
// editable here — use Change Password for the owner account.

import { useActionState, useState } from "react";
import {
  ChevronDown,
  KeyRound,
  ShieldCheck,
  UserRound,
  UserPlus,
  Lock,
} from "lucide-react";
import {
  createCashier,
  resetCashierPassword,
  type SettingsFormState,
} from "@/lib/actions/settings";
import { lockedMinutesRemaining } from "@/lib/lockout";
import {
  FormMessage,
  SubmitButton,
  inputClass,
  labelClass,
} from "./form-bits";

export type UserRow = {
  id: string;
  name: string;
  username: string;
  role: "OWNER" | "CASHIER";
  /** ISO string or null */
  lockedUntil: string | null;
};

export function UsersSection({
  users,
  serverNowMs,
}: {
  users: UserRow[];
  /** Milliseconds since epoch, captured on the server per request. */
  serverNowMs: number;
}) {
  return (
    <div className="space-y-6">
      {/* ----- User list ----- */}
      <div className="overflow-hidden rounded-2xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Username</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Reset</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => {
              const lockedUntil = user.lockedUntil ? new Date(user.lockedUntil) : null;
              const locked =
                lockedUntil !== null && lockedUntil.getTime() > serverNowMs;
              const isCashier = user.role === "CASHIER";
              return (
                <tr key={user.id} className="align-middle">
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-bold text-navy-900">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <UserRound className="h-4 w-4" />
                      </span>
                      {user.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                    {user.username}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ring-1 ${
                        user.role === "OWNER"
                          ? "bg-blue-50 text-brand-700 ring-blue-200"
                          : "bg-slate-100 text-slate-600 ring-slate-200"
                      }`}
                    >
                      {user.role === "OWNER" && <ShieldCheck className="h-3 w-3" />}
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {locked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-200">
                        <Lock className="h-3 w-3" />
                        Locked ({lockedMinutesRemaining(lockedUntil, new Date(serverNowMs))}m)
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isCashier ? (
                      <ResetCashierPasswordButton
                        userId={user.id}
                        username={user.username}
                      />
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">
                        Change Password se
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] font-medium text-slate-400">
        Owner account ka role ya username yahan se change nahi hota — aur na
        koi account delete hota hai. Owner apna password Change Password page se
        badalta hai.
      </p>

      {/* ----- Create cashier ----- */}
      <CreateCashierForm />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ResetCashierPasswordButton({
  userId,
  username,
}: {
  userId: string;
  username: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    resetCashierPassword,
    undefined,
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-extrabold uppercase tracking-wide text-navy-900 transition hover:border-brand-600 hover:text-brand-700"
      >
        <KeyRound className="h-3.5 w-3.5" />
        Reset
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <form
          action={formAction}
          className="mt-2 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left"
        >
          <input type="hidden" name="userId" value={userId} />
          <p className="text-xs font-extrabold text-navy-900">
            Naya password for <span className="font-mono">{username}</span>
          </p>
          <FormMessage state={state} />
          <input
            name="newPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="Min 8 characters (not a common password)"
            aria-label={`New password for ${username}`}
            className={`${inputClass} h-11 text-sm`}
          />
          <SubmitButton
            pending={pending}
            label="Set Password"
            pendingLabel="Setting…"
          />
        </form>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */

function CreateCashierForm() {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    createCashier,
    undefined,
  );

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
    >
      <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">
        <UserPlus className="h-4 w-4" />
        New Cashier Account
      </p>
      <FormMessage state={state} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="new-cashier-name" className={labelClass}>
            Name
          </label>
          <input
            id="new-cashier-name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            autoComplete="off"
            placeholder="e.g. Saleem Raza"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="new-cashier-username" className={labelClass}>
            Username
          </label>
          <input
            id="new-cashier-username"
            name="username"
            type="text"
            required
            minLength={3}
            maxLength={32}
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            placeholder="lowercase, e.g. saleem"
            className={`${inputClass} font-mono lowercase`}
          />
        </div>
      </div>

      <div>
        <label htmlFor="new-cashier-password" className={labelClass}>
          Password
        </label>
        <input
          id="new-cashier-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Min 8 characters — not a common password"
          className={inputClass}
        />
        <p className="mt-1 text-[11px] font-medium text-slate-400">
          Role is always CASHIER. Password hand over privately — never shared
          in chats, never stored anywhere in plain text.
        </p>
      </div>

      <SubmitButton pending={pending} label="Create Cashier" icon={UserPlus} />
    </form>
  );
}
