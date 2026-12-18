"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RECEIPT_CATEGORIES } from "@/lib/constants";
import { compressImage } from "@/lib/compress";
import { monthDayYear, nowLocalInput, todayInLosAngeles, todayInput } from "@/lib/dates";
import { formatMoney, stopTypeLabel } from "@/lib/pay";
import { odometerInput, readOdometer } from "@/lib/odometer";
import type { TripView } from "@/lib/types";
import { StopForm, type StopDraft } from "./StopForm";

async function change(tripId: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/admin/trips/${tripId}/change`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error || "That did not save.");
}

export function OfficeTripTools({ trip }: { trip: TripView }) {
  const router = useRouter();
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [error, setError] = useState("");
  const [closeError, setCloseError] = useState("");
  const closeErrorRef = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [endDate, setEndDate] = useState(trip.endDate ?? todayInput());
  const [endMiles, setEndMiles] = useState(trip.endOdometer == null ? "" : String(trip.endOdometer));
  const [adjustDescription, setAdjustDescription] = useState("");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustDate, setAdjustDate] = useState(todayInLosAngeles());
  const [adjustDriverId, setAdjustDriverId] = useState("");
  const [adjustEditId, setAdjustEditId] = useState<string | null>(null);
  const [confirmAdjustId, setConfirmAdjustId] = useState<string | null>(null);
  const editing = trip.stops.find((stop) => stop.id === editingId) ?? null;

  useEffect(() => {
    if (!closeError) return;
    closeErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    closeErrorRef.current?.focus();
  }, [closeError]);

  async function run(body: Record<string, unknown>) {
    const closing = body.action === "close";
    if (trip.paidOn && !confirmPaid && !closing) {
      setError("This trip is marked paid. Check the box to change it, or clear the paid mark and save.");
      return;
    }
    setBusy(true);
    setError("");
    if (closing) setCloseError("");
    try {
      await change(trip.id, { ...body, confirmPaid: closing ? true : confirmPaid });
      setAdding(false);
      setEditingId(null);
      router.refresh();
      return true;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "That did not save.";
      if (closing) setCloseError(message);
      else setError(message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(file: File | undefined, kind: "start_odometer" | "end_odometer") {
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      await run({ action: "photo", kind, photo: compressed.base64 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't read that photo.");
    }
  }

  async function onReceipt(file: File | undefined, category: string, amount: string) {
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      await run({
        action: "add-receipt",
        category,
        amount: amount.trim() === "" ? null : Number(amount),
        photo: compressed.base64,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't read that photo.");
    }
  }

  function move(index: number, direction: -1 | 1) {
    const ids = trip.stops.map((stop) => stop.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    const [item] = ids.splice(index, 1);
    ids.splice(target, 0, item);
    void run({ action: "reorder", orderedIds: ids });
  }

  return (
    <div className="stack">
      {trip.paidOn ? (
        <section className="card">
          <p className="banner banner-error">
            This trip is marked paid{trip.paidVia ? ` via ${trip.paidVia}` : ""} on {trip.paidOn}. Saving a change keeps that mark unless you clear it in the pay section.
          </p>
          <label className="check">
            <input type="checkbox" checked={confirmPaid} onChange={(event) => setConfirmPaid(event.target.checked)} />
            I need to change this paid trip
          </label>
        </section>
      ) : null}
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}

      <section className="card">
        <h2 className="card-title">Stops</h2>
        {trip.stops.map((stop, index) => (
          <div key={stop.id} className="stack">
            <div className="split">
              <strong>{stop.position}. {stop.city}, {stop.state}</strong>
              <span className={stop.stopType === "pickup" || stop.stopType === "delivery" ? "muted" : "badge badge-park"}>{stopTypeLabel(stop.stopType)}</span>
            </div>
            <div className="row-actions">
              <button type="button" className="btn btn-ghost" disabled={busy || index === 0} onClick={() => move(index, -1)}>Up</button>
              <button type="button" className="btn btn-ghost" disabled={busy || index === trip.stops.length - 1} onClick={() => move(index, 1)}>Down</button>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingId(stop.id)}>Edit</button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run({ action: "delete-stop", stopId: stop.id })}>Delete</button>
            </div>
          </div>
        ))}
        {editing ? (
          <StopForm
            key={editing.id}
            allowPayOverride
            initial={{ city: editing.city, state: editing.state, stopType: editing.stopType, occurredLocal: editing.occurredLocal, payOverride: editing.payOverride }}
            submitLabel="Save stop"
            busy={busy}
            error=""
            onSubmit={async (draft: StopDraft) => {
              await run({ action: "update-stop", stopId: editing.id, ...draft });
            }}
          />
        ) : null}
        {adding ? (
          <StopForm
            initial={{ city: "", state: "", stopType: "", occurredLocal: nowLocalInput() }}
            submitLabel="Add stop"
            busy={busy}
            error=""
            onSubmit={async (draft) => {
              await run({ action: "add-stops", stops: [draft] });
            }}
          />
        ) : (
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setAdding(true)}>Add a stop</button>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Odometer photos</h2>
        <label className="btn btn-secondary btn-block file-label">
          Replace starting photo
          <input className="file-input" type="file" accept="image/*" onChange={(event) => void onPhoto(event.target.files?.[0], "start_odometer")} />
        </label>
        <label className="btn btn-secondary btn-block file-label">
          Replace ending photo
          <input className="file-input" type="file" accept="image/*" onChange={(event) => void onPhoto(event.target.files?.[0], "end_odometer")} />
        </label>
      </section>

      <ReceiptAdder busy={busy} onAdd={onReceipt} onDelete={(receiptId) => void run({ action: "delete-receipt", receiptId })} trip={trip} />

      <section className="card">
        <h2 className="card-title">Adjustments</h2>
        <p className="muted">Use a minus for a deduction, such as an advance. These change total pay.</p>
        <label className="field">
          <span className="label">Date</span>
          <input className="input" type="date" value={adjustDate} onChange={(event) => setAdjustDate(event.target.value)} />
        </label>
        <label className="field">
          <span className="label">Description</span>
          <input className="input" value={adjustDescription} onChange={(event) => setAdjustDescription(event.target.value)} placeholder="Forgot stop, detention, advance" />
        </label>
        {trip.isTeam && trip.teamPayMode === "split" ? (
          <label className="field">
            <span className="label">Applies to</span>
            <select className="select" value={adjustDriverId} onChange={(event) => setAdjustDriverId(event.target.value)}>
              <option value="">Split 50/50</option>
              <option value={trip.driverId}>{trip.driverName}</option>
              {trip.coDriverId ? <option value={trip.coDriverId}>{trip.coDriverName}</option> : null}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span className="label">Amount</span>
          <input className="input" inputMode="decimal" value={adjustAmount} onChange={(event) => setAdjustAmount(event.target.value)} placeholder="-$400 or -1,200" />
        </label>
        <button
          type="button"
          className="btn btn-secondary btn-block"
          disabled={busy}
          onClick={() => void run({
            action: adjustEditId ? "update-adjustment" : "add-adjustment",
            adjustmentId: adjustEditId ?? undefined,
            description: adjustDescription,
            amount: adjustAmount,
            adjustmentDate: adjustDate,
            driverId: trip.isTeam && trip.teamPayMode === "split" ? adjustDriverId || null : null,
          }).then((saved) => {
            if (!saved) return;
            setAdjustEditId(null);
            setAdjustDescription("");
            setAdjustAmount("");
          })}
        >
          {adjustEditId ? "Save adjustment" : "Add adjustment"}
        </button>
        {adjustEditId ? (
          <button type="button" className="btn btn-ghost btn-block" onClick={() => { setAdjustEditId(null); setAdjustDescription(""); setAdjustAmount(""); }}>
            Cancel edit
          </button>
        ) : null}
        {trip.adjustments.map((item) => {
          const when = monthDayYear(item.adjustmentDate ?? item.createdOn);
          return (
            <div key={item.id} className="stack">
              <div className="split">
                <span>
                  {when ? `${when} ` : ""}{item.description}
                  {item.driverId === trip.driverId ? ` · ${trip.driverName}` : item.driverId === trip.coDriverId ? ` · ${trip.coDriverName}` : ""}
                  {" · "}{formatMoney(item.amount)}
                </span>
                <span className="row-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => {
                      setAdjustEditId(item.id);
                      setAdjustDescription(item.description);
                      setAdjustAmount(String(item.amount));
                      setAdjustDate(item.adjustmentDate ?? item.createdOn ?? todayInLosAngeles());
                      setAdjustDriverId(item.driverId ?? "");
                      setConfirmAdjustId(null);
                    }}
                  >
                    Edit
                  </button>
                  {confirmAdjustId === item.id ? (
                    <>
                      <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void run({ action: "delete-adjustment", adjustmentId: item.id }).then(() => setConfirmAdjustId(null))}>Delete</button>
                      <button type="button" className="btn btn-ghost" onClick={() => setConfirmAdjustId(null)}>Keep</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirmAdjustId(item.id)}>Delete</button>
                  )}
                </span>
              </div>
            </div>
          );
        })}
        {trip.adjustments.length > 0 ? <p><strong>Adjustments total {formatMoney(trip.adjustments.reduce((sum, item) => sum + item.amount, 0))}</strong></p> : null}
      </section>

      {trip.status === "open" ? (
        <section className="card">
          <h2 className="card-title">Close for the driver</h2>
          <label className="field">
            <span className="label">End date</span>
            <input className="input" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">Ending miles</span>
            <input className="input" type="text" inputMode="numeric" value={endMiles} onChange={(event) => setEndMiles(odometerInput(event.target.value))} />
          </label>
          <p className="muted">Ending odometer photo is optional. Add one above if you have it.</p>
          {closeError ? (
            <p ref={closeErrorRef} className="banner banner-error" role="alert" tabIndex={-1}>{closeError}</p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={busy}
            onClick={() => {
              const endOdometer = readOdometer(endMiles);
              if (endOdometer == null) {
                setCloseError("Enter the ending miles.");
                return;
              }
              if (endOdometer < trip.startOdometer) {
                setCloseError("Ending miles can't be less than starting miles.");
                return;
              }
              void run({ action: "close", endDate, endOdometer, notes: trip.notes });
            }}
          >
            Close trip
          </button>
        </section>
      ) : null}

      <section className="card">
        <h2 className="card-title">History</h2>
        {trip.audit.length === 0 ? <p className="muted">No changes recorded yet.</p> : null}
        {trip.audit.map((entry) => (
          <p key={entry.id}>
            <strong>{entry.actor === "admin" ? "Office" : entry.actorLabel}</strong>
            {" · "}{entry.createdAt.replace("T", " ")} UTC
            <br />
            {entry.summary}
          </p>
        ))}
      </section>
    </div>
  );
}

function ReceiptAdder({
  trip,
  busy,
  onAdd,
  onDelete,
}: {
  trip: TripView;
  busy: boolean;
  onAdd: (file: File | undefined, category: string, amount: string) => Promise<void>;
  onDelete: (receiptId: string) => void;
}) {
  const [category, setCategory] = useState<string>(RECEIPT_CATEGORIES[0].id);
  const [amount, setAmount] = useState("");
  return (
    <section className="card">
      <h2 className="card-title">Receipts</h2>
      {trip.receipts.map((receipt) => (
        <div key={receipt.id} className="split">
          <span>{receipt.category.replaceAll("_", " ")}{receipt.amount != null ? ` · $${receipt.amount.toFixed(2)}` : ""}</span>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onDelete(receipt.id)}>Delete</button>
        </div>
      ))}
      <label className="field">
        <span className="label">Type</span>
        <select className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
          {RECEIPT_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="label">Amount, optional</span>
        <input className="input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <label className="btn btn-secondary btn-block file-label">
        Add receipt photo
        <input className="file-input" type="file" accept="image/*" onChange={(event) => void onAdd(event.target.files?.[0], category, amount)} />
      </label>
    </section>
  );
}
