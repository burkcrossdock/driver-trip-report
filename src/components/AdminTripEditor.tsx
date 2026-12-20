"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RECEIPT_CATEGORIES } from "@/lib/constants";
import { formatMiles, formatOdometer, monthDayYear, prettyDate, prettyWhen, todayInput } from "@/lib/dates";
import { odometerInput, readOdometer } from "@/lib/odometer";
import { CLOSE_BEFORE_PAID } from "@/lib/paid-mark";
import { calculateStopPay, formatMoney, settleClosedTrip, stopPayClass, stopPayText, stopTypeLabel, type StopResult } from "@/lib/pay";
import type { DriverRow, TripView, TruckRow } from "@/lib/types";
import { buildPayouts } from "@/lib/team";
import { OfficeTripTools } from "./OfficeTripTools";
import { TeamFields } from "./TeamFields";
import { PhotoView } from "./PhotoView";

const labels = Object.fromEntries(RECEIPT_CATEGORIES.map((item) => [item.id, item.label]));

function StopPayEditor({ tripId, stopId, result }: { tripId: string; stopId: string; result: StopResult | undefined }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(payOverride: string | null) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trips/${tripId}/change`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "set-stop-pay", stopId, payOverride }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That did not save.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className={`pay-pill ${stopPayClass(result)}`}
        title="Change stop pay"
        onClick={() => {
          setDraft(String(result?.pay ?? 0));
          setError("");
          setOpen(true);
        }}
      >
        {stopPayText(result)}
      </button>
    );
  }

  return (
    <div className="pay-edit">
      <label className="field">
        <span className="label">Custom pay ($)</span>
        <input className="input" inputMode="decimal" value={draft} aria-label="Custom stop pay" onChange={(event) => setDraft(event.target.value)} />
      </label>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(draft)}>Save</button>
      {result?.isPayOverride ? (
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void save(null)}>Reset</button>
      ) : null}
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>Cancel</button>
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
    </div>
  );
}

function blankNumber(value: string): number | null | "bad" {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return "bad";
  return parsed;
}

export function AdminTripEditor({
  trip,
  drivers,
  trucks,
}: {
  trip: TripView;
  drivers: DriverRow[];
  trucks: TruckRow[];
}) {
  const router = useRouter();
  const rule = useMemo(() => calculateStopPay(trip.stops), [trip.stops]);
  const [driverId, setDriverId] = useState(trip.driverId);
  const [isTeam, setIsTeam] = useState(trip.isTeam);
  const [coDriverId, setCoDriverId] = useState(trip.coDriverId ?? "");
  const [teamPayMode, setTeamPayMode] = useState<"split" | "single">(trip.teamPayMode ?? "split");
  const [recipientId, setRecipientId] = useState(trip.teamPayRecipientId ?? trip.driverId);
  const [truckId, setTruckId] = useState(trip.truckId);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate ?? "");
  const [startOdometer, setStartOdometer] = useState(String(trip.startOdometer));
  const [endOdometer, setEndOdometer] = useState(trip.endOdometer == null ? "" : String(trip.endOdometer));
  const [confirmPaid, setConfirmPaid] = useState(false);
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const savedPay = useMemo(() => settleClosedTrip(trip), [trip]);
  const who = trip.isTeam && trip.coDriverName ? `${trip.driverName} + ${trip.coDriverName}` : trip.driverName;

  useEffect(() => {
    const dialog = deleteDialog.current;
    if (!dialog) return;
    if (confirmDelete && !dialog.open) dialog.showModal();
    if (!confirmDelete && dialog.open) dialog.close();
  }, [confirmDelete]);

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
    const startMiles = readOdometer(startOdometer);
    const endBlank = endOdometer.trim() === "";
    const endMiles = endBlank ? null : readOdometer(endOdometer);
    if (startMiles == null || (!endBlank && endMiles == null)) return null;
    if (endMiles != null && endMiles < startMiles) return null;
    return settleClosedTrip({
      ...trip,
      startDate,
      endDate: endDate || null,
      startOdometer: startMiles,
      endOdometer: endMiles,
      payRate: rate,
      tips: tipValue ?? 0,
      paidStopCountOverride: countValue,
      stopPayOverride: stopValue,
      reimburseOverride: reimburseValue,
    });
  }, [endDate, endOdometer, payRate, reimburse, startDate, startOdometer, stopCount, stopPay, tips, trip]);

  async function save() {
    const startMiles = readOdometer(startOdometer);
    const endBlank = endOdometer.trim() === "";
    const endMiles = endBlank ? null : readOdometer(endOdometer);
    if (startMiles == null || (!endBlank && endMiles == null)) {
      setError("Enter whole miles.");
      return;
    }
    if (endDate && endMiles != null && !preview) {
      setError("Check the dates and miles. Ending miles can't be less than the start.");
      return;
    }
    if ((paidOn === "") !== (paidVia === "")) {
      setError("Enter the paid date and choose ACH or Zelle.");
      return;
    }
    if (trip.paidOn && !confirmPaid) {
      setError("This trip is marked paid. Check the box to change it, or clear the paid mark.");
      return;
    }
    const samePaidMark = Boolean(trip.paidOn) && paidOn === trip.paidOn && paidVia === (trip.paidVia ?? "");
    if (trip.status === "open" && (paidOn !== "" || paidVia !== "") && !samePaidMark) {
      setError(CLOSE_BEFORE_PAID);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          confirmPaid: trip.paidOn ? confirmPaid : true,
          driverId,
          truckId,
          isTeam,
          coDriverId: isTeam ? coDriverId : null,
          teamPayMode: isTeam ? teamPayMode : null,
          teamPayRecipientId: isTeam && teamPayMode === "single" ? recipientId : null,
          startDate,
          endDate: endDate || null,
          startOdometer: startMiles,
          endOdometer: endMiles,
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

  async function deleteTrip() {
    setBusy(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/admin/trips/${trip.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setDeleteError(data.error || "That trip was not deleted.");
        return;
      }
      router.push("/admin?deleted=1");
      router.refresh();
    } catch {
      setDeleteError("Couldn't delete. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="split">
          <h2 className="card-title">{trip.driverName}</h2>
          <span className={trip.paidOn ? "badge badge-paid-trip" : trip.status === "open" ? "badge badge-open" : "badge badge-closed"}>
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
                <StopPayEditor tripId={trip.id} stopId={stop.id} result={result} />
              </div>
              <p className="muted">{stopTypeLabel(stop.stopType)} · {prettyWhen(stop.occurredLocal)}</p>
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

      <section className="card">
          <h2 className="card-title">Trip and pay</h2>
          <dl className="money">
            <div><dt>Start miles</dt><dd>{formatOdometer(readOdometer(startOdometer))}</dd></div>
            <div><dt>End miles</dt><dd>{formatOdometer(endOdometer.trim() === "" ? null : readOdometer(endOdometer))}</dd></div>
          {preview ? <>
            <div><dt>Total miles</dt><dd>{formatMiles(preview.totalMiles)}</dd></div>
            <div><dt>Days, start through end</dt><dd>{preview.days}</dd></div>
            <div><dt>Per mile pay</dt><dd>{formatMoney(preview.perMile)}</dd></div>
            <div><dt>Stop pay</dt><dd>{formatMoney(preview.stopPay)}</dd></div>
            <div><dt>Tips</dt><dd>{formatMoney(preview.tips)}</dd></div>
            <div><dt>Taxable income</dt><dd>{formatMoney(preview.taxableIncome)}</dd></div>
            <div><dt>Reimbursements</dt><dd>{formatMoney(preview.reimburse)}</dd></div>
            <div><dt>Adjustments</dt><dd>{formatMoney(preview.adjustmentTotal)}</dd></div>
            {trip.adjustments.map((item) => {
              const when = monthDayYear(item.adjustmentDate ?? item.createdOn);
              return (
                <div key={item.id}><dt>{when ? `${when} ${item.description}` : item.description}</dt><dd>{formatMoney(item.amount)}</dd></div>
              );
            })}
            <div className="total-line"><dt>Total pay</dt><dd>{formatMoney(preview.totalPay)}</dd></div>
            {trip.isTeam ? buildPayouts({
              driverId: trip.driverId,
              driverName: trip.driverName,
              coDriverId: trip.coDriverId,
              coDriverName: trip.coDriverName,
              isTeam: trip.isTeam,
              teamPayMode: trip.teamPayMode,
              teamPayRecipientId: trip.teamPayRecipientId,
              miles: preview.totalMiles,
              mileagePay: preview.perMile,
              stopPay: preview.stopPay,
              tips: preview.tips,
              reimburse: preview.reimburse,
              adjustments: trip.adjustments.map((item) => ({ amount: item.amount, driverId: item.driverId })),
            }).map((payout) => (
              <div key={payout.driverId}><dt>{trip.teamPayMode === "single" ? `All pay to ${payout.driverName}` : payout.driverName}</dt><dd>{formatMoney(payout.totalPay)}</dd></div>
            )) : null}
          </> : null}
          </dl>
          {preview ? null : <p className="muted">Miles and total pay show after an end date and ending miles are saved.</p>}
          {preview?.lines.filter((line) => line.startsWith("Office override") || line.startsWith("Adjustment:")).map((line) => <p key={line}>{line}</p>)}
          <p className="muted">This driver's current rate is {formatMoney(trip.driverCurrentRate)} per mile. The rate below is the one saved on this trip.</p>
          <label className="field">
            <span className="label">Driver</span>
            <select className="select" value={driverId} onChange={(event) => setDriverId(event.target.value)}>
              {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Truck</span>
            <select className="select" value={truckId} onChange={(event) => setTruckId(event.target.value)}>
              {trucks.map((truck) => <option key={truck.id} value={truck.id}>{truck.number}</option>)}
            </select>
          </label>
          <TeamFields
            isTeam={isTeam}
            onTeam={setIsTeam}
            coDriverId={coDriverId}
            onCoDriver={setCoDriverId}
            teammates={drivers.filter((driver) => driver.id !== driverId).map((driver) => ({ id: driver.id, name: driver.name }))}
            showPay
            teamPayMode={teamPayMode}
            onPayMode={setTeamPayMode}
            recipientId={recipientId}
            onRecipient={setRecipientId}
            driverId={driverId}
            driverName={drivers.find((driver) => driver.id === driverId)?.name ?? trip.driverName}
          />
          <label className="field">
            <span className="label">Start date</span>
            <input className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">End date</span>
            <input className="input" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">Starting miles</span>
            <input className="input" type="text" inputMode="numeric" value={startOdometer} onChange={(event) => setStartOdometer(odometerInput(event.target.value))} />
          </label>
          <label className="field">
            <span className="label">Ending miles</span>
            <input className="input" type="text" inputMode="numeric" value={endOdometer} onChange={(event) => setEndOdometer(odometerInput(event.target.value))} placeholder="Blank while the trip is open" />
          </label>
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
            <input className="input" inputMode="decimal" value={stopPay} onChange={(event) => setStopPay(event.target.value)} placeholder="Blank uses calculated stop pay" />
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
            {trip.status === "open" ? (
              <p className="muted">
                {trip.paidOn
                  ? "Close the trip before changing the paid mark. You can clear it, then close the trip."
                  : "Close the trip before marking it paid."}
              </p>
            ) : null}
            <input className="input" type="date" value={paidOn} disabled={trip.status === "open"} onChange={(event) => setPaidOn(event.target.value)} />
            <div className="type-grid">
              {(["ACH", "Zelle"] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  className={paidVia === method ? "choice choice-on" : "choice"}
                  disabled={trip.status === "open"}
                  onClick={() => {
                    setPaidVia(method);
                    setPaidOn((current) => current || todayInput());
                  }}
                >
                  {method}
                </button>
              ))}
            </div>
            {trip.paidOn ? (
              <button type="button" className="btn btn-ghost btn-block" onClick={() => { setPaidOn(""); setPaidVia(""); setConfirmPaid(true); }}>
                Clear paid
              </button>
            ) : null}
            {trip.paidOn ? (
              <label className="check">
                <input type="checkbox" checked={confirmPaid} onChange={(event) => setConfirmPaid(event.target.checked)} />
                I need to change this paid trip
              </label>
            ) : null}
          </div>
          {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
          <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save trip"}
          </button>
        </section>
      <OfficeTripTools trip={trip} />
      <section className="card">
        <button type="button" className="btn btn-danger btn-block" disabled={busy} onClick={() => { setDeleteError(""); setConfirmDelete(true); }}>
          Delete trip
        </button>
      </section>
      <dialog
        ref={deleteDialog}
        className="confirm-dialog"
        onClose={() => setConfirmDelete(false)}
        aria-labelledby="delete-trip-title"
      >
        <div className="stack">
          <h2 id="delete-trip-title" className="card-title">Delete this trip?</h2>
          <p><strong>{who}</strong></p>
          <p>Truck {trip.truckNumber}</p>
          <p>
            {prettyDate(trip.startDate)}
            {trip.endDate ? ` – ${prettyDate(trip.endDate)}` : ""}
          </p>
          <p>
            {savedPay ? `${formatMiles(savedPay.totalMiles)} miles · ${formatMoney(savedPay.totalPay)}` : "Still open · no total yet"}
          </p>
          <p>This permanently deletes the trip and can't be undone.</p>
          {trip.paidOn ? (
            <p className="banner banner-error">This trip is marked paid and may already be in the DRIVER PAY sheet. Deleting it here won't remove the sheet row.</p>
          ) : null}
          {deleteError ? <p className="banner banner-error" role="alert">{deleteError}</p> : null}
          <button type="button" className="btn btn-danger btn-block" disabled={busy} onClick={() => void deleteTrip()}>
            {busy ? "Deleting…" : "Delete permanently"}
          </button>
          <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </div>
      </dialog>
    </div>
  );
}
