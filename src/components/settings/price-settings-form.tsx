"use client";

import { useActionState } from "react";
import { AlertTriangle, Tag } from "lucide-react";
import {
  updatePriceSettings,
  type SettingsFormState,
} from "@/lib/actions/settings";
import {
  FormMessage,
  SubmitButton,
  inputClass,
  labelClass,
} from "./form-bits";

export function PriceSettingsForm({
  priceLow,
  priceHigh,
}: {
  priceLow: number;
  priceHigh: number;
}) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    updatePriceSettings,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormMessage state={state} />

      {/* Always-visible warning — saving applies only from the next bill. */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="text-sm font-bold leading-snug text-amber-900">
          <p>
            Naye prices sirf aage ke bills par lagenge, purane bills nahi
            badlenge.
          </p>
          <p className="mt-1 text-xs font-semibold text-amber-800">
            Receipts and Sales History keep the price that was actually charged.
            Only New Bill buttons change.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="priceLow" className={labelClass}>
            Price Low (Rs.)
          </label>
          <input
            id="priceLow"
            name="priceLow"
            type="number"
            required
            min={1}
            step={1}
            inputMode="numeric"
            defaultValue={priceLow}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="priceHigh" className={labelClass}>
            Price High (Rs.)
          </label>
          <input
            id="priceHigh"
            name="priceHigh"
            type="number"
            required
            min={1}
            step={1}
            inputMode="numeric"
            defaultValue={priceHigh}
            className={inputClass}
          />
        </div>
      </div>

      <p className="text-xs font-semibold text-slate-500">
        Positive whole rupees only, and Price Low must be smaller than Price High.
        Item Breakdown in Reports labels the two fixed categories by these prices.
      </p>

      <SubmitButton pending={pending} label="Save Prices" icon={Tag} />
    </form>
  );
}
