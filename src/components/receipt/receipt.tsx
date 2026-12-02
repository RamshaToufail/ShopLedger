import { formatKarachiDateTime } from "@/lib/format";

export type ReceiptItem = {
  description: string;
  quantity: number;
  subtotal: number;
};

export type ReceiptProps = {
  shopName: string;
  address?: string | null;
  phone?: string | null;
  /** "Show address and phone on receipt" toggle — defaults to true. */
  showAddressInfo?: boolean;
  footer: string;
  /** 58 or 80 */
  paperWidthMm: number;
  billNo: number;
  createdAt: Date;
  items: ReceiptItem[];
  total: number;
  received: number;
  remaining: number;
  customerName?: string | null;
  customerPhone?: string | null;
};

const rs = (n: number) => Math.trunc(n).toLocaleString("en-PK");

/**
 * Thermal-style receipt. Pure presentational — used for the on-screen preview
 * on Bill Details and for the hidden print-only copy everywhere else.
 * Keep it free of <header>/<aside> so print CSS can rely on structure.
 */
export function Receipt({
  shopName,
  address,
  phone,
  showAddressInfo = true,
  footer,
  paperWidthMm,
  billNo,
  createdAt,
  items,
  total,
  received,
  remaining,
  customerName,
  customerPhone,
}: ReceiptProps) {
  const narrow = paperWidthMm <= 58;
  const textSize = narrow ? "text-[10px]" : "text-[11.5px]";

  return (
    <div
      className={`bg-white font-mono leading-snug text-neutral-900 ${textSize}`}
      style={{ width: `${paperWidthMm}mm`, maxWidth: "100%" }}
    >
      <div className="px-3 py-4">
        {/* Shop header */}
        <p className="text-center text-base font-extrabold uppercase tracking-wide">
          {shopName}
        </p>
        {showAddressInfo && address && (
          <p className="mt-0.5 text-center">{address}</p>
        )}
        {showAddressInfo && phone && <p className="text-center">Tel: {phone}</p>}

        <div className="my-2 border-t border-dashed border-neutral-400" />

        {/* Bill meta */}
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-bold">Bill #{billNo}</span>
          <span className="text-right">{formatKarachiDateTime(createdAt)}</span>
        </div>

        <div className="my-2 border-t border-dashed border-neutral-400" />

        {/* Items */}
        <div className="grid grid-cols-[minmax(0,1fr)_2.25rem_4.25rem] gap-x-1 font-bold">
          <span>Item</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Amount</span>
        </div>
        <div className="my-1 border-t border-neutral-300" />
        <div className="space-y-1">
          {items.map((item, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_2.25rem_4.25rem] gap-x-1"
            >
              <span className="break-words">{item.description}</span>
              <span className="text-right tabular-nums">{item.quantity}</span>
              <span className="text-right tabular-nums">
                {rs(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="my-2 border-t border-dashed border-neutral-400" />

        {/* Totals */}
        <div className="space-y-0.5">
          <div className="flex items-baseline justify-between">
            <span className="font-extrabold">Grand Total</span>
            <span className="font-extrabold tabular-nums">
              Rs. {rs(total)}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span>Received</span>
            <span className="tabular-nums">Rs. {rs(received)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span>Remaining</span>
            <span className="tabular-nums">Rs. {rs(remaining)}</span>
          </div>
        </div>

        {(customerName || customerPhone) && (
          <>
            <div className="my-2 border-t border-dashed border-neutral-400" />
            {customerName && (
              <div className="flex items-baseline justify-between gap-2">
                <span>Customer</span>
                <span className="text-right">{customerName}</span>
              </div>
            )}
            {customerPhone && (
              <div className="flex items-baseline justify-between gap-2">
                <span>Phone</span>
                <span className="text-right">{customerPhone}</span>
              </div>
            )}
          </>
        )}

        <div className="my-2 border-t border-dashed border-neutral-400" />

        {/* Footer */}
        <p className="text-center font-bold">{footer}</p>
      </div>
    </div>
  );
}
