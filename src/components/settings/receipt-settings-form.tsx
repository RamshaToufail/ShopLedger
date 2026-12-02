"use client";

import { useActionState, useState } from "react";
import { Printer } from "lucide-react";
import {
  updateReceiptSettings,
  type SettingsFormState,
} from "@/lib/actions/settings";
import { Receipt } from "@/components/receipt/receipt";
import {
  FormMessage,
  SubmitButton,
  inputClass,
  labelClass,
} from "./form-bits";

// Fixed sample timestamp → SSR and hydration render identical markup.
const SAMPLE_DATE = new Date("2026-12-02T05:30:00.000Z");

export function ReceiptSettingsForm({
  shopName,
  address,
  phone,
  priceLow,
  priceHigh,
  receiptFooter,
  paperWidthMm,
  showAddressOnReceipt,
}: {
  shopName: string;
  address: string | null;
  phone: string | null;
  priceLow: number;
  priceHigh: number;
  receiptFooter: string;
  paperWidthMm: number;
  showAddressOnReceipt: boolean;
}) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    updateReceiptSettings,
    undefined,
  );

  // Controlled so the live preview reacts as you type.
  const [footer, setFooter] = useState(receiptFooter);
  const [width, setWidth] = useState(paperWidthMm === 58 ? 58 : 80);
  const [showAddress, setShowAddress] = useState(showAddressOnReceipt);

  const sampleItems = [
    { description: `Rs. ${priceLow} Item`, quantity: 2, subtotal: 2 * priceLow },
    { description: `Rs. ${priceHigh} Item`, quantity: 1, subtotal: priceHigh },
    { description: "Other Price", quantity: 1, subtotal: 150 },
  ];
  const total = sampleItems.reduce((sum, item) => sum + item.subtotal, 0);
  const received = total - 60; // sample an udhaar bill so the Remaining line shows

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {/* ------- Form ------- */}
      <form action={formAction} className="space-y-4">
        <FormMessage state={state} />

        <div>
          <label htmlFor="receiptFooter" className={labelClass}>
            Receipt Footer
          </label>
          <input
            id="receiptFooter"
            name="receiptFooter"
            type="text"
            required
            minLength={1}
            maxLength={60}
            value={footer}
            onChange={(event) => setFooter(event.target.value)}
            placeholder="Thank You!"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="paperWidthMm" className={labelClass}>
            Paper Width
          </label>
          <select
            id="paperWidthMm"
            name="paperWidthMm"
            value={width}
            onChange={(event) => setWidth(Number(event.target.value) === 58 ? 58 : 80)}
            className={inputClass}
          >
            <option value={80}>80 mm</option>
            <option value={58}>58 mm</option>
          </select>
        </div>

        {/* Toggle */}
        <label
          htmlFor="showAddressOnReceipt"
          className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
        >
          <span>
            <span className="block text-sm font-extrabold text-navy-900">
              Show address and phone on receipt
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
              Address / phone are printed under the shop name (from General Settings).
            </span>
          </span>
          <input
            id="showAddressOnReceipt"
            name="showAddressOnReceipt"
            type="checkbox"
            role="switch"
            checked={showAddress}
            onChange={(event) => setShowAddress(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600/40 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
          />
        </label>

        <SubmitButton pending={pending} label="Save Receipt Settings" icon={Printer} />
      </form>

      {/* ------- Live preview (same <Receipt /> as the real thing) ------- */}
      <div>
        <p className={labelClass}>Live Preview</p>
        <div className="flex justify-center overflow-x-auto rounded-2xl border border-dashed border-slate-300 bg-slate-100 p-4">
          <div className="shadow-md">
            <Receipt
              shopName={shopName}
              address={address}
              phone={phone}
              showAddressInfo={showAddress}
              footer={footer.trim() === "" ? "Thank You!" : footer}
              paperWidthMm={width}
              billNo={1234}
              createdAt={SAMPLE_DATE}
              items={sampleItems}
              total={total}
              received={received}
              remaining={total - received}
              customerName="Ahmed Khan"
              customerPhone="0300-1234567"
            />
          </div>
        </div>
        <p className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Sample bill — not a real receipt
        </p>
      </div>
    </div>
  );
}
