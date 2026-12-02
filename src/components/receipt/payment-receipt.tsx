import { formatKarachiDateTime } from "@/lib/format";

export type PaymentReceiptProps = {
  shopName: string;
  address?: string | null;
  phone?: string | null;
  /** "Show address and phone on receipt" toggle — defaults to true. */
  showAddressInfo?: boolean;
  footer: string;
  paperWidthMm: number;
  billNo: number;
  paidAt: Date;
  amount: number;
  previousRemaining: number;
  newRemaining: number;
  paidSoFarAfter: number;
  customerName?: string | null;
  receivedBy?: string | null;
};

const rs = (n: number) => Math.trunc(n).toLocaleString("en-PK");

/** Small thermal-style payment receipt (screen preview + print). */
export function PaymentReceipt({
  shopName,
  address,
  phone,
  showAddressInfo = true,
  footer,
  paperWidthMm,
  billNo,
  paidAt,
  amount,
  previousRemaining,
  newRemaining,
  paidSoFarAfter,
  customerName,
  receivedBy,
}: PaymentReceiptProps) {
  const narrow = paperWidthMm <= 58;
  const textSize = narrow ? "text-[10px]" : "text-[11.5px]";

  return (
    <div
      className={`bg-white font-mono leading-snug text-neutral-900 ${textSize}`}
      style={{ width: `${paperWidthMm}mm`, maxWidth: "100%" }}
    >
      <div className="px-3 py-4">
        <p className="text-center text-base font-extrabold uppercase tracking-wide">
          {shopName}
        </p>
        {showAddressInfo && address && <p className="mt-0.5 text-center">{address}</p>}
        {showAddressInfo && phone && <p className="text-center">Tel: {phone}</p>}

        <div className="my-2 border-t border-dashed border-neutral-400" />

        <p className="text-center font-extrabold uppercase tracking-widest">
          Payment Receipt
        </p>

        <div className="my-2 border-t border-dashed border-neutral-400" />

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-bold">Bill #{billNo}</span>
          <span className="text-right">{formatKarachiDateTime(paidAt)}</span>
        </div>
        {customerName && (
          <div className="flex items-baseline justify-between gap-2">
            <span>Customer</span>
            <span className="text-right">{customerName}</span>
          </div>
        )}

        <div className="my-2 border-t border-dashed border-neutral-400" />

        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <span>Previous Remaining</span>
            <span className="tabular-nums">Rs. {rs(previousRemaining)}</span>
          </div>
          <div className="flex items-baseline justify-between font-extrabold">
            <span>Payment Received</span>
            <span className="tabular-nums">Rs. {rs(amount)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span>Paid So Far</span>
            <span className="tabular-nums">Rs. {rs(paidSoFarAfter)}</span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-neutral-400" />

        <div className="flex items-baseline justify-between">
          <span className="font-extrabold">Remaining Balance</span>
          <span className="font-extrabold tabular-nums">
            Rs. {rs(newRemaining)}
          </span>
        </div>

        {receivedBy && (
          <p className="mt-2 text-center">Received by: {receivedBy}</p>
        )}

        <div className="my-2 border-t border-dashed border-neutral-400" />
        <p className="text-center font-bold">{footer}</p>
      </div>
    </div>
  );
}
