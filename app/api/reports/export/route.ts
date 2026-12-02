// CSV export of the bills in a report period.
//   GET /api/reports/export?tab=monthly[&from=yyyy-mm-dd&to=yyyy-mm-dd]
// OWNER only. UTF-8 BOM so Urdu customer names open correctly in Excel.
// Includes VOIDED bills with their status shown — totals/cards elsewhere
// always exclude them, but an export should show what actually happened.

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { resolveReportPeriod } from "@/lib/report-period";
import { buildBillsCsv, type CsvBillRow } from "@/lib/report-utils";
import { formatKarachiDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const MAX_ROWS = 10_000;

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (session.role !== "OWNER") {
    return NextResponse.json({ error: "Owner only" }, { status: 403 });
  }

  const sp: Record<string, string | string[] | undefined> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    sp[key] = value;
  });
  const period = resolveReportPeriod(sp);

  try {
    const bills = await prisma.bill.findMany({
      where: { createdAt: { gte: period.start, lt: period.end } },
      orderBy: [{ createdAt: "asc" }, { billNo: "asc" }],
      take: MAX_ROWS,
      select: {
        id: true,
        billNo: true,
        createdAt: true,
        total: true,
        received: true,
        remaining: true,
        status: true,
        customerName: true,
        customerPhone: true,
      },
    });

    // Paid-so-far rule (same as Sales History): a bill's received = its
    // initial received + ALL payments ever made on it.
    const payments = bills.length
      ? await prisma.payment.groupBy({
          by: ["billId"],
          where: { billId: { in: bills.map((bill) => bill.id) } },
          _sum: { amount: true },
        })
      : [];
    const paymentsByBill = new Map(
      payments.map((row) => [row.billId, row._sum.amount ?? 0]),
    );

    const rows: CsvBillRow[] = bills.map((bill) => ({
      billNo: bill.billNo,
      dateTime: formatKarachiDateTime(bill.createdAt),
      total: bill.total,
      received: bill.received + (paymentsByBill.get(bill.id) ?? 0),
      remaining: bill.remaining,
      status: bill.status,
      customerName: bill.customerName,
      customerPhone: bill.customerPhone,
    }));

    const csv = buildBillsCsv(rows);
    const filename = `shopledger-${period.tab}-${period.fromYmd}-to-${period.toYmd}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[reports/export] failed to build CSV:", error);
    return NextResponse.json(
      { error: "Could not export the report from the database." },
      { status: 500 },
    );
  }
}
