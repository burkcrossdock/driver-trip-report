"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RECEIPT_CATEGORIES } from "@/lib/constants";
import { formatMiles, prettyDate, prettyWhen, todayInput } from "@/lib/dates";
import { calculateStopPay, formatMoney, settleClosedTrip } from "@/lib/pay";
import type { TripView } from "@/lib/types";
import { PhotoView } from "./PhotoView";

const labels = Object.fromEntries(RECEIPT_CATEGORIES.map((item) => [item.id, item.label]));

function blankNumber(value: string): number | null | "bad" {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return "bad";
  return parsed;
}

export function AdminTripEditor({ trip }: { trip: TripView }) {
  const router = useRouter();
  const rule = useMemo(() => calculateStopPay(trip.stops), [trip.stops]);
  const [payRate, setPayRate] = useState(String(trip.payRate));
  const [tips, setTips] = useState(trip.tips ? String(trip.tips) : "");
  const [stopCount, setStopCount] = useState(trip.paidStopCountOverride == null ? "" : String(trip.paidStopCountOverride));
  const [stopPay, setStopPay] = useState(trip.stopPayOverride == null ? "" : String(trip.stopPayOverride));
  const [reimburse, setReimburse] = useState(trip.reimburseOverride == null ? "" : String(trip.reimburseOverride));
  const [notes, setNotes] = useState(trip.notes);
  const [paidOn, setPaidOn] = useState(trip.paidOn ?? "");
  const [paidVia, setPaidVia] = useState<"" | "ACH" | "Zelle">(trip.paidVia ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => {
    const rate = Number(payRate);
    const tipValue = blankNumber(tips);
    const countValue = blankNumber(stopCount);
    const stopValue = blankNumber(stopPay);
    const reimburseValue = blankNumber(reimburse);
    if (!Number.isFinite(rate) || tipValue === "bad" || countValue === "bad" || stopValue === "bad" || reimburseValue === "bad") {
      return null;
    }
    if (countValue != null && !Number.isInteger(countValue)) return null;
    return settleClosedTrip({
      ...trip,
      payRate: rate,
      tips: tipValue ?? 0,
      paidStopCountOverride: countValue,
      stopPayOverride: stopValue,
      reimburseOverride: reimburseValue,
    });
  }, [payRate, reimburse, stopCount, stopPay, tips, trip]);

  async function save() {
    if (!preview) {
      setError("Check the amounts. Use blank fields to keep the calculated numbers.");
      return;
    }
    if ((paidOn === "") !== (paidVia === "")) {
      setError("Enter the paid date and choose ACH or Zelle.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          payRate: Number(payRate),
          tips: tips.trim() === "" ? 0 : Number(tips),
          paidStopCountOverride: stopCount.trim() === "" ? null : Number(stopCount),
          stopPayOverride: stopPay.trim() === "" ? null : Number(stopPay),
          reimburseOverride: reimburse.trim() === "" ? null : Number(reimburse),
          notes,
          paidOn: paidOn || null,
          paidVia: paidVia || null,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That did not save.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const closed = trip.status === "closed" && trip.endOdometer != null;

  return (
    <div className="stack">
      <section className="card">
        <div className="split">
          <h2 className="card-title">{trip.driverName}</h2>
          <span className={trip.status === "open" ? "badge badge-open" : "badge badge-closed"}>
            {trip.paidOn ? "Paid" : trip.status === "open" ? "Open" : "Closed"}
          </span>
        </div>
        <p>Truck {trip.truckNumber}</p>
        <p>
          {prettyDate(trip.startDate)}
          {trip.endDate ? ` – ${prettyDate(trip.endDate)}` : ""}
        </p>
        <p>Start miles {formatMiles(trip.startOdometer)}</p>
        {trip.endOdometer != null ? <p>End miles {formatMiles(trip.endOdometer)}</p> : <p>Still open. Ending miles are not in yet.</p>}
        <PhotoView id={trip.startPhotoId} alt="Starting odometer" />
        <PhotoView id={trip.endPhotoId} alt="Ending odometer" />
      </section>

      <section className="card">
        <h2 className="card-title">Stops</h2>
        <p className="muted">{rule.lines[0]}</p>
        {trip.stops.length === 0 ? <p className="muted">No stops.</p> : null}
        {trip.stops.map((stop, index) => {
          const result = rule.stopResults[index];
          return (
            <article key={stop.id} className="stack">
              <div className="split">
                <strong>{stop.position}. {stop.city}, {stop.state}</strong>
                <span className={result?.paid ? "badge badge-paid" : "badge badge-free"}>{result?.paid ? "$25" : "Free"}</span>
              </div>
              <p className="muted">{stop.stopType === "pickup" ? "Pickup" : "Delivery"} · {prettyWhen(stop.occurredLocal)}</p>
              <p className="muted">{result?.reason}</p>
            </article>
          );
        })}
        {rule.lines.slice(1).map((line) => <p key={line}>{line}</p>)}
      </section>

      <section className="card">
        <h2 className="card-title">Receipts</h2>
        {trip.receipts.length === 0 ? <p className="muted">No receipts.</p> : null}
        {trip.receipts.map((receipt) => (
          <div key={receipt.id} className="stack">
            <p>{labels[receipt.category] || receipt.category}{receipt.amount != null ? ` · ${formatMoney(receipt.amount)}` : " · no amount"}</p>
            <PhotoView id={receipt.photoId} alt="Receipt" />
          </div>
        ))}
      </section>

      {closed && preview ? (
        <section className="card">
          <h2 className="card-title">Pay</h2>
          <dl className="money">
            <div><dt>Total miles</dt><dd>{formatMiles(preview.totalMiles)}</dd></div>
            <div><dt>Days, start through end</dt><dd>{preview.days}</dd></div>
            <div><dt>Per mile pay</dt><dd>{formatMoney(preview.perMile)}</dd></div>
            <div><dt>Stop pay</dt><dd>{formatMoney(preview.stopPay)}</dd></div>
            <div><dt>Tips</dt><dd>{formatMoney(preview.tips)}</dd></div>
            <div><dt>Taxable income</dt><dd>{formatMoney(preview.taxableIncome)}</dd></div>
            <div><dt>Reimbursements</dt><dd>{formatMoney(preview.reimburse)}</dd></div>
            <div className="total-line"><dt>Total pay</dt><dd>{formatMoney(preview.totalPay)}</dd></div>
          </dl>
          {preview.lines.filter((line) => line.startsWith("Office override")).map((line) => <p key={line}>{line}</p>)}
          <p className="muted">This driver's current rate is {formatMoney(trip.driverCurrentRate)} per mile. The rate below is the one saved on this trip.</p>
          <label className="field">
            <span className="label">Pay rate</span>
            <input className="input" inputMode="decimal" value={payRate} onChange={(event) => setPayRate(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">Override paid stop count</span>
            <input className="input" inputMode="numeric" value={stopCount} onChange={(event) => setStopCount(event.target.value)} placeholder={`Calculated: ${rule.paidStops}`} />
          </label>
          <label className="field">
            <span className="label">Override stop pay</span>
            <input className="input" inputMode="decimal" value={stopPay} onChange={(event) => setStopPay(event.target.value)} placeholder="Blank uses count × $25" />
          </label>
          <label className="field">
            <span className="label">Override reimbursements</span>
            <input className="input" inputMode="decimal" value={reimburse} onChange={(event) => setReimburse(event.target.value)} placeholder="Blank uses the receipt total" />
          </label>
          <label className="field">
            <span className="label">Tips</span>
            <input className="input" inputMode="decimal" value={tips} onChange={(event) => setTips(event.target.value)} placeholder="0" />
          </label>
          <label className="field">
            <span className="label">Notes</span>
            <textarea className="textarea" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <div className="field">
            <span className="label">Mark paid</span>
            <input className="input" type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
            <div className="type-grid">
              {(["ACH", "Zelle"] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  className={paidVia === method ? "choice choice-on" : "choice"}
                  onClick={() => {
                    setPaidVia(method);
                    setPaidOn((current) => current || todayInput());
                  }}
                >
                  {method}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => { setPaidOn(""); setPaidVia(""); }}>
              Clear paid
            </button>
          </div>
          {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
          <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save pay"}
          </button>
        </section>
      ) : (
        <section className="card">
          <p>Pay calculates when the driver closes the trip.</p>
          {!preview && closed ? <p className="banner banner-error">Check the amounts.</p> : null}
        </section>
      )}
    </div>
  );
}
