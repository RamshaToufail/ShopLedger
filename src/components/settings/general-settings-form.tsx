"use client";

import { useActionState } from "react";
import { Store } from "lucide-react";
import {
  updateGeneralSettings,
  type SettingsFormState,
} from "@/lib/actions/settings";
import {
  FormMessage,
  SubmitButton,
  inputClass,
  labelClass,
} from "./form-bits";

export function GeneralSettingsForm({
  shopName,
  address,
  phone,
}: {
  shopName: string;
  address: string | null;
  phone: string | null;
}) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    updateGeneralSettings,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormMessage state={state} />

      <div>
        <label htmlFor="shopName" className={labelClass}>
          Shop Name
        </label>
        <input
          id="shopName"
          name="shopName"
          type="text"
          required
          minLength={2}
          maxLength={80}
          defaultValue={shopName}
          autoComplete="organization"
          className={inputClass}
        />
        <p className="mt-1 text-[11px] font-medium text-slate-400">
          Shown on the sidebar, the login screen and every printed receipt.
        </p>
      </div>

      <div>
        <label htmlFor="address" className={labelClass}>
          Address
        </label>
        <input
          id="address"
          name="address"
          type="text"
          maxLength={200}
          defaultValue={address ?? ""}
          placeholder="e.g. Main Bazar, Bat Khela"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="phone" className={labelClass}>
          Phone Number
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          maxLength={40}
          defaultValue={phone ?? ""}
          placeholder="e.g. 0300-1234567"
          inputMode="tel"
          className={inputClass}
        />
        <p className="mt-1 text-[11px] font-medium text-slate-400">
          Digits, +, spaces, dashes and brackets only. Printed on receipts when the toggle is on (Receipt Settings).
        </p>
      </div>

      <SubmitButton pending={pending} label="Save Changes" icon={Store} />
    </form>
  );
}
