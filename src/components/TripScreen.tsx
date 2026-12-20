"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMiles, formatOdometer, monthDayYear, prettyDate, prettyWhen } from "@/lib/dates";
import { calculateStopPay, formatMoney, stopPayClass, stopPayText, stopTypeLabel, type StopKind } from "@/lib/pay";
import { nowLocalInput } from "@/lib/dates";
import type { DriverTrip } from "@/lib/types";
import { PhotoView } from "./PhotoView";
import { Shell } from "./Shell";
import { SignOutButton } from "./SignOutButton";
import { StopForm, type StopDraft } from "./StopForm";
import { CloseTrip } from "./CloseTrip";

export function TripScreen({ trip, teammates, viewerId }: { trip: DriverTrip; teammates: { id: string; name: string }[]; viewerId: string }) {
  const router = useRouter();
  const locked = trip.status === "closed";
  const stopPay = useMemo(
    () =>
      calculateStopPay(
        trip.stops.map((stop) => ({
          state: stop.state,
          stopType: stop.stopType,
          position: stop.position,
          payOverride: stop.payOverride,
        })),
      ),
    [trip.stops],
  );
  const [panel, setPanel] = useState<"add" | "edit" | "close" | null>(null);
  const [editing, setEditing] = useState<DriverTrip["stops"][number] | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedNote, setSavedNote] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [lastType, setLastType] = useState<"" | StopKind>("");

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.status === 401) {
        window.location.href = "/";
        return false;
      }
      if (!response.ok) {
        setError(data.error || "That did not save. Try again.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Couldn't reach the office. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveStop(draft: StopDraft) {
    const ok = editing
      ? await send(`/api/trips/${trip.id}/stops/${editing.id}`, "PATCH", draft)
      : await send(`/api/trips/${trip.id}/stops`, "POST", { stops: [draft] });
    if (!ok) return;
    if (editing) {
      setPanel(null);
      setEditing(null);
      return;
    }
    setLastType(draft.stopType);
    setSavedNote("Stop saved. Add another, or go back.");
    setFormKey((value) => value + 1);
  }

  async function move(index: number, direction: -1 | 1) {
    const next = trip.stops.map((stop) => stop.id);
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    await send(`/api/trips/${trip.id}/reorder`, "POST", { orderedIds: next });
  }

  return (
    <Shell
      title={`Truck ${trip.truckNumber}`}
      subtitle={trip.payStatus === "paid" ? "Paid" : trip.payStatus === "submitted" ? "Submitted" : "Open trip"}
      action={<SignOutButton />}
    >
      <a className="btn btn-ghost btn-block" href="/">Home</a>
      {trip.isTeam ? <p className="badge badge-park">Team: {trip.driverName} & {trip.coDriverName}</p> : null}
      {trip.pay ? (
        <section className="card">
          <h2 className="card-title">Pay</h2>
          <p className="banner banner-ok">Paid {prettyDate(trip.pay.paidOn)} via {trip.pay.paidVia}</p>
          <dl className="money">
            <div><dt>Start miles</dt><dd>{formatOdometer(trip.startOdometer)}</dd></div>
            <div><dt>End miles</dt><dd>{formatOdometer(trip.endOdometer)}</dd></div>
            <div><dt>Total miles</dt><dd>{formatMiles(trip.pay.totalMiles)}</dd></div>
            <div><dt>Days, start through end</dt><dd>{trip.pay.days}</dd></div>
            <div><dt>Pay rate</dt><dd>{formatMoney(trip.pay.payRate)}</dd></div>
            <div><dt>Per mile pay</dt><dd>{formatMoney(trip.pay.perMile)}</dd></div>
            <div><dt>Stop pay</dt><dd>{formatMoney(trip.pay.stopPay)}</dd></div>
            <div><dt>Paid stops</dt><dd>{trip.pay.paidStops}</dd></div>
            <div><dt>Free stops</dt><dd>{trip.pay.freeStops}</dd></div>
            <div><dt>Tips</dt><dd>{formatMoney(trip.pay.tips)}</dd></div>
            <div><dt>Taxable income</dt><dd>{formatMoney(trip.pay.taxableIncome)}</dd></div>
            <div><dt>Reimbursements</dt><dd>{formatMoney(trip.pay.reimburse)}</dd></div>
            <div><dt>Adjustments</dt><dd>{formatMoney(trip.pay.adjustmentTotal)}</dd></div>
            {trip.pay.adjustments.map((item) => (
              <div key={`${item.date ?? ""}-${item.description}-${item.amount}`}>
                <dt>{monthDayYear(item.date) ? `${monthDayYear(item.date)} ${item.description}` : item.description}</dt>
                <dd>{formatMoney(item.amount)}</dd>
              </div>
            ))}
            <div className="total-line"><dt>Total pay</dt><dd>{formatMoney(trip.pay.totalPay)}</dd></div>
            {trip.isTeam && trip.teamPayMode === "single" ? <p>Paid 100% to {trip.teamPayRecipientName}.</p> : null}
            {trip.isTeam && trip.teamPayMode === "split" ? trip.pay.payouts.map((payout) => (
              <div key={payout.driverId} className={payout.driverId === viewerId ? "total-line" : undefined}>
                <dt>{payout.driverName} {payout.sharePercent}%</dt>
                <dd>{formatMoney(payout.totalPay)}</dd>
              </div>
            )) : null}
          </dl>
        </section>
      ) : trip.payStatus === "submitted" ? (
        <p className="banner banner-ok">Submitted, waiting on pay</p>
      ) : null}
      {error && panel === null ? <p className="banner banner-error" role="alert">{error}</p> : null}
      <section className="card">
        <p>Started {prettyDate(trip.startDate)} · {formatMiles(trip.startOdometer)} miles</p>
        {trip.endDate ? <p>Ended {prettyDate(trip.endDate)} · {formatMiles(trip.endOdometer ?? 0)} miles</p> : null}
        <PhotoView id={trip.startPhotoId} alt="Starting odometer" />
        {trip.payStatus === "open" ? null : <PhotoView id={trip.endPhotoId} alt="Ending odometer" />}
        {trip.notes ? <p>Notes: {trip.notes}</p> : null}
      </section>
      <section className="stack">
        <h2 className="card-title">Stops</h2>
        {trip.stops.length === 0 ? <p className="muted">No stops yet.</p> : null}
        {trip.stops.map((stop, index) => (
          <article key={stop.id} className="card stop">
            <div className="split">
              <div className="stop-main">
                <strong>{stop.position}. {stop.city}, {stop.state}</strong>
                <span className={stop.stopType === "pickup" ? "badge badge-pu" : stop.stopType === "delivery" ? "badge badge-del" : "badge badge-park"}>
                  {stopTypeLabel(stop.stopType)}
                </span>
                <span className={stopPayClass(stopPay.stopResults[index])}>
                  {stopPayText(stopPay.stopResults[index])}
                </span>
                <span className="muted">{stopPay.stopResults[index]?.reason}</span>
                <span className="muted">{prettyWhen(stop.occurredLocal)}</span>
              </div>
            </div>
            {locked ? null : (
              <div className="row-actions">
                <button type="button" className="btn btn-ghost" disabled={busy || index === 0} onClick={() => void move(index, -1)}>Up</button>
                <button type="button" className="btn btn-ghost" disabled={busy || index === trip.stops.length - 1} onClick={() => void move(index, 1)}>Down</button>
                <button type="button" className="btn btn-secondary" onClick={() => { setEditing(stop); setPanel("edit"); setError(""); }}>Edit</button>
                {confirmId === stop.id ? (
                  <>
                    <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void send(`/api/trips/${trip.id}/stops/${stop.id}`, "DELETE").then((ok) => { if (ok) setConfirmId(null); })}>Delete</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setConfirmId(null)}>Keep</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-ghost" onClick={() => setConfirmId(stop.id)}>Delete</button>
                )}
              </div>
            )}
          </article>
        ))}
      </section>
      {trip.receipts.length > 0 ? (
        <section className="card">
          <h2 className="card-title">Receipts</h2>
          {trip.receipts.map((receipt) => (
            <div key={receipt.id} className="stack">
              <p>{receipt.category.replaceAll("_", " ")}{receipt.amount != null ? ` · $${receipt.amount.toFixed(2)}` : ""}</p>
              <PhotoView id={receipt.photoId} alt="Receipt" />
            </div>
          ))}
        </section>
      ) : null}
      {locked ? null : (
        <div className="stack">
          <button type="button" className="btn btn-secondary btn-block" onClick={() => { setPanel("add"); setEditing(null); setError(""); setSavedNote(""); }}>
            Add a stop
          </button>
          <button type="button" className="btn btn-primary btn-block" onClick={() => setPanel("close")}>
            Close trip
          </button>
        </div>
      )}
      {panel === "add" || panel === "edit" ? (
        <div className="panel">
          <div className="panel-inner">
            <div className="split">
              <h2 className="card-title">{panel === "edit" ? "Edit stop" : "Add a stop"}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => { setPanel(null); setEditing(null); }}>Back</button>
            </div>
            {savedNote && panel === "add" ? <p className="banner banner-ok">{savedNote}</p> : null}
            {panel === "add" ? (
              <div className="card">
                <p className="label">On this trip</p>
                {trip.stops.length === 0 ? <p className="muted">None yet.</p> : null}
                {trip.stops.map((stop) => (
                  <p key={stop.id}>{stop.position}. {stop.city}, {stop.state} · {stopTypeLabel(stop.stopType)}</p>
                ))}
              </div>
            ) : null}
            <StopForm
              key={panel === "edit" ? editing?.id : formKey}
              initial={
                editing
                  ? { city: editing.city, state: editing.state, stopType: editing.stopType, occurredLocal: editing.occurredLocal }
                  : { city: "", state: "", stopType: lastType, occurredLocal: nowLocalInput() }
              }
              submitLabel={panel === "edit" ? "Save stop" : "Save stop"}
              busy={busy}
              error={error}
              showLocation
              onSubmit={saveStop}
            />
          </div>
        </div>
      ) : null}
      {panel === "close" ? (
        <CloseTrip trip={trip} teammates={teammates} onClose={() => setPanel(null)} onClosed={() => router.push("/?closed=1")} />
      ) : null}
    </Shell>
  );
}
