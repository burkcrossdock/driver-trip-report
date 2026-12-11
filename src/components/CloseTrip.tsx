"use client";

import { useState } from "react";
import { RECEIPT_CATEGORIES } from "@/lib/constants";
import { compressImage } from "@/lib/compress";
import { formatMiles, prettyDate, prettyWhen, todayInput } from "@/lib/dates";
import { stopTypeLabel } from "@/lib/pay";
import { odometerInput, readOdometer } from "@/lib/odometer";
import type { DriverTrip } from "@/lib/types";
import { TeamFields } from "./TeamFields";

type DraftReceipt = {
  key: string;
  category: string;
  amount: string;
  photo: string;
};

const labels = Object.fromEntries(RECEIPT_CATEGORIES.map((item) => [item.id, item.label]));

export function CloseTrip({
  trip,
  teammates,
  onClose,
  onClosed,
}: {
  trip: DriverTrip;
  teammates: { id: string; name: string }[];
  onClose: () => void;
  onClosed: () => void;
}) {
  const [endDate, setEndDate] = useState(todayInput());
  const [miles, setMiles] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const [notes, setNotes] = useState(trip.notes);
  const [receipts, setReceipts] = useState<DraftReceipt[]>([]);
  const [category, setCategory] = useState<string>(RECEIPT_CATEGORIES[0].id);
  const [amount, setAmount] = useState("");
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [isTeam, setIsTeam] = useState(trip.isTeam);
  const [coDriverId, setCoDriverId] = useState(trip.coDriverId ?? "");
  const [teamPayMode, setTeamPayMode] = useState<"split" | "single">(trip.teamPayMode ?? "split");
  const [recipientId, setRecipientId] = useState(trip.teamPayRecipientId ?? trip.driverId);

  async function readPhoto(file: File | undefined, target: "end" | "receipt") {
    if (!file) return;
    setError("");
    try {
      const compressed = await compressImage(file);
      const note = `Photo ready (${Math.max(1, Math.round(compressed.bytes / 1024))} KB)`;
      if (target === "end") {
        setPhoto(compressed.base64);
        setPhotoNote(note);
      } else {
        setReceiptPhoto(compressed.base64);
        setPhotoNote(note);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't read that photo.");
    }
  }

  function addReceipt() {
    if (!receiptPhoto) {
      setError("Add a photo of the receipt.");
      return;
    }
    if (receipts.length >= 12) {
      setError("You can add up to 12 receipts.");
      return;
    }
    if (amount.trim() && !/^\d+(\.\d{1,2})?$/.test(amount.trim())) {
      setError("Enter the amount like 12.50, or leave it blank.");
      return;
    }
    setReceipts((current) => [
      ...current,
      { key: crypto.randomUUID(), category, amount: amount.trim(), photo: receiptPhoto },
    ]);
    setAmount("");
    setReceiptPhoto(null);
    setPhotoNote("");
    setError("");
  }

  function review() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      setError("Enter the end date.");
      return;
    }
    if (endDate < trip.startDate) {
      setError("End date can't be before the start date.");
      return;
    }
    const endingMiles = readOdometer(miles);
    if (isTeam && !coDriverId) {
      setError("Pick a co-driver.");
      return;
    }
    if (isTeam && teamPayMode === "single" && recipientId !== trip.driverId && recipientId !== coDriverId) {
      setError("Choose who receives the pay.");
      return;
    }
    if (endingMiles == null) {
      setError("Enter the ending miles.");
      return;
    }
    if (endingMiles < trip.startOdometer) {
      setError("Ending miles can't be less than starting miles.");
      return;
    }
    setError("");
    setStep("review");
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/close`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          endDate,
          endOdometer: readOdometer(miles),
          endPhoto: photo,
          notes,
          isTeam,
          coDriverId: isTeam ? coDriverId : null,
          teamPayMode: isTeam ? teamPayMode : null,
          teamPayRecipientId: isTeam && teamPayMode === "single" ? recipientId : null,
          receipts: receipts.map((receipt) => ({
            category: receipt.category,
            amount: receipt.amount === "" ? null : Number(receipt.amount),
            photo: receipt.photo,
          })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "The trip did not close. Try again.");
        setStep("edit");
        return;
      }
      onClosed();
    } catch {
      setError("Couldn't reach the office. Try again.");
      setStep("edit");
    } finally {
      setBusy(false);
    }
  }

  const endingMiles = readOdometer(miles);
  const totalMiles = endingMiles == null ? null : endingMiles - trip.startOdometer;

  return (
    <div className="panel">
      <div className="panel-inner">
        <div className="split">
          <h2 className="card-title">{step === "review" ? "Check the trip" : "Close trip"}</h2>
          <button type="button" className="btn btn-ghost" onClick={step === "review" ? () => setStep("edit") : onClose}>
            Back
          </button>
        </div>
        {step === "review" ? (
          <section className="card">
            <p>Truck {trip.truckNumber}</p>
            <p>{prettyDate(trip.startDate)} – {prettyDate(endDate)}</p>
            <p>Start miles {formatMiles(trip.startOdometer)}</p>
            <p>End miles {formatMiles(endingMiles ?? 0)}</p>
            {totalMiles != null ? <p><strong>{formatMiles(totalMiles)} miles</strong></p> : null}
            <h3>Stops</h3>
            {trip.stops.length === 0 ? <p className="muted">No stops.</p> : null}
            {trip.stops.map((stop) => (
              <p key={stop.id}>{stop.position}. {stop.city}, {stop.state} · {stopTypeLabel(stop.stopType)} · {prettyWhen(stop.occurredLocal)}</p>
            ))}
            <h3>Receipts</h3>
            {receipts.length === 0 ? <p className="muted">No receipts.</p> : null}
            {receipts.map((receipt) => (
              <p key={receipt.key}>{labels[receipt.category] || receipt.category}{receipt.amount ? ` · $${receipt.amount}` : " · no amount"}</p>
            ))}
            {notes ? <p>Notes: {notes}</p> : null}
            <p className="banner banner-error">This sends the trip to Dan. You won't be able to change it.</p>
            {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
            <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void submit()}>
              {busy ? "Sending…" : "Send to Dan"}
            </button>
          </section>
        ) : (
          <section className="stack">
            <TeamFields
              isTeam={isTeam}
              onTeam={setIsTeam}
              coDriverId={coDriverId}
              onCoDriver={setCoDriverId}
              teammates={teammates}
              showPay
              teamPayMode={teamPayMode}
              onPayMode={setTeamPayMode}
              recipientId={recipientId}
              onRecipient={setRecipientId}
              driverId={trip.driverId}
              driverName={trip.driverName}
            />
            <label className="field">
              <span className="label">End date</span>
              <input className="input" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>
            <label className="field">
              <span className="label">Ending miles</span>
              <input className="input" type="text" inputMode="numeric" value={miles} onChange={(event) => setMiles(odometerInput(event.target.value))} placeholder="Odometer" />
            </label>
            <p className="muted">Started at {formatMiles(trip.startOdometer)} miles.</p>
            <div className="field">
              <span className="label">Photo of the ending odometer (optional)</span>
              <label className="btn btn-secondary btn-block file-label">
                Take photo or choose one
                <input className="file-input" type="file" accept="image/*" onChange={(event) => void readPhoto(event.target.files?.[0], "end")} />
              </label>
              {photo ? <div className="preview"><img src={`data:image/jpeg;base64,${photo}`} alt="Ending odometer" /></div> : null}
            </div>
            <div className="card">
              <h3>Receipts</h3>
              <p className="muted">Tolls, lumpers, scales, truck wash, fuel, motel, repairs, or other. Amount is optional.</p>
              {receipts.map((receipt) => (
                <div key={receipt.key} className="split">
                  <span>{labels[receipt.category] || receipt.category}{receipt.amount ? ` · $${receipt.amount}` : ""}</span>
                  <button type="button" className="btn btn-ghost" onClick={() => setReceipts((current) => current.filter((item) => item.key !== receipt.key))}>
                    Remove
                  </button>
                </div>
              ))}
              <label className="field">
                <span className="label">Type</span>
                <select className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
                  {RECEIPT_CATEGORIES.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="label">Amount, if you know it</span>
                <input className="input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" />
              </label>
              <label className="btn btn-secondary btn-block file-label">
                Receipt photo
                <input className="file-input" type="file" accept="image/*" onChange={(event) => void readPhoto(event.target.files?.[0], "receipt")} />
              </label>
              {receiptPhoto ? <p className="muted">Receipt photo ready.</p> : null}
              <button type="button" className="btn btn-secondary btn-block" onClick={addReceipt}>Add receipt</button>
            </div>
            <label className="field">
              <span className="label">Notes</span>
              <textarea className="textarea" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} />
            </label>
            {photoNote ? <p className="muted">{photoNote}</p> : null}
            {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
            <button type="button" className="btn btn-primary btn-block" onClick={review}>Review and close</button>
          </section>
        )}
      </div>
    </div>
  );
}
