"use client";

// Settings screen shell — left section menu (like the reference image),
// panel on the right. Change Password navigates to /account/password
// (separate route so cashiers can open it too).

import { useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  KeyRound,
  Printer,
  Store,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import { GeneralSettingsForm } from "./general-settings-form";
import { PriceSettingsForm } from "./price-settings-form";
import { ReceiptSettingsForm } from "./receipt-settings-form";
import { UsersSection, type UserRow } from "./users-section";
import { Panel } from "./form-bits";

type Section = "general" | "price" | "receipt" | "users";

const SECTIONS: { key: Section; label: string; icon: LucideIcon }[] = [
  { key: "general", label: "General Settings", icon: Store },
  { key: "price", label: "Price Settings", icon: Tags },
  { key: "receipt", label: "Receipt Settings", icon: Printer },
  { key: "users", label: "Users", icon: Users },
];

export type SettingsClientProps = {
  setting: {
    shopName: string;
    address: string | null;
    phone: string | null;
    priceLow: number;
    priceHigh: number;
    receiptFooter: string;
    paperWidthMm: number;
    showAddressOnReceipt: boolean;
  };
  users: UserRow[];
  /** Date.now() at request time — avoids impure Date.now() in render. */
  serverNowMs: number;
};

export function SettingsClient({ setting, users, serverNowMs }: SettingsClientProps) {
  const [section, setSection] = useState<Section>("general");

  const menuButton = (key: Section, label: string, Icon: LucideIcon) => {
    const active = section === key;
    return (
      <button
        key={key}
        type="button"
        role="tab"
        aria-selected={active}
        aria-controls={`settings-panel-${key}`}
        id={`settings-tab-${key}`}
        onClick={() => setSection(key)}
        className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-left text-sm font-bold transition ${
          active
            ? "bg-brand-600 text-white shadow-sm"
            : "text-navy-900 hover:bg-slate-100"
        }`}
      >
        <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />
        <span className="truncate">{label}</span>
        {active && <ChevronRight className="ml-auto h-4 w-4" />}
      </button>
    );
  };

  const changePasswordLink = (
    <Link
      key="change-password"
      href="/account/password"
      className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-left text-sm font-bold text-navy-900 transition hover:bg-slate-100"
    >
      <KeyRound className="h-5 w-5 shrink-0" strokeWidth={2} />
      <span className="truncate">Change Password</span>
      <ChevronRight className="ml-auto h-4 w-4 text-slate-400" />
    </Link>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ------- Section menu (left) ------- */}
      <div
        role="tablist"
        aria-label="Settings sections"
        aria-orientation="vertical"
        className="flex gap-2 overflow-x-auto rounded-3xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-col lg:gap-1 lg:overflow-visible"
      >
        {SECTIONS.map(({ key, label, icon }) => menuButton(key, label, icon))}
        {changePasswordLink}
      </div>

      {/* ------- Active panel (right) ------- */}
      <div
        role="tabpanel"
        id={`settings-panel-${section}`}
        aria-labelledby={`settings-tab-${section}`}
      >
        {section === "general" && (
          <Panel
            title="General Settings"
            description="Shop ka naam aur contact details — receipts, sidebar aur login screen par use hoti hain."
          >
            <GeneralSettingsForm
              shopName={setting.shopName}
              address={setting.address}
              phone={setting.phone}
            />
          </Panel>
        )}

        {section === "price" && (
          <Panel
            title="Price Settings"
            description="Do fixed prices jo New Bill ke bade buttons par dikhte hain."
          >
            <PriceSettingsForm
              priceLow={setting.priceLow}
              priceHigh={setting.priceHigh}
            />
          </Panel>
        )}

        {section === "receipt" && (
          <Panel
            title="Receipt Settings"
            description="Footer text, paper width — aur live preview isi receipt component ka."
          >
            <ReceiptSettingsForm
              shopName={setting.shopName}
              address={setting.address}
              phone={setting.phone}
              priceLow={setting.priceLow}
              priceHigh={setting.priceHigh}
              receiptFooter={setting.receiptFooter}
              paperWidthMm={setting.paperWidthMm}
              showAddressOnReceipt={setting.showAddressOnReceipt}
            />
          </Panel>
        )}

        {section === "users" && (
          <Panel
            title="Users"
            description="Kaun-kaun si ID hai, cashier passwords reset karein, naya cashier banayein."
          >
            <UsersSection users={users} serverNowMs={serverNowMs} />
          </Panel>
        )}
      </div>
    </div>
  );
}
