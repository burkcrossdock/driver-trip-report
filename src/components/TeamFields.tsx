"use client";

export function TeamFields({
  isTeam,
  onTeam,
  coDriverId,
  onCoDriver,
  teammates,
  showPay = false,
  teamPayMode = "split",
  onPayMode,
  recipientId,
  onRecipient,
  driverId,
  driverName,
}: {
  isTeam: boolean;
  onTeam: (value: boolean) => void;
  coDriverId: string;
  onCoDriver: (value: string) => void;
  teammates: { id: string; name: string }[];
  showPay?: boolean;
  teamPayMode?: "split" | "single";
  onPayMode?: (value: "split" | "single") => void;
  recipientId?: string;
  onRecipient?: (value: string) => void;
  driverId: string;
  driverName: string;
}) {
  const partner = teammates.find((person) => person.id === coDriverId);
  return (
    <div className="stack">
      <div className="field">
        <span className="label">Solo or team</span>
        <div className="type-grid">
          <button type="button" className={!isTeam ? "choice choice-on" : "choice"} aria-pressed={!isTeam} onClick={() => onTeam(false)}>Solo</button>
          <button type="button" className={isTeam ? "choice choice-on" : "choice"} aria-pressed={isTeam} onClick={() => onTeam(true)}>Team</button>
        </div>
      </div>
      {isTeam ? (
        <>
          <label className="field">
            <span className="label">Co-driver</span>
            <select className="select" value={coDriverId} onChange={(event) => onCoDriver(event.target.value)}>
              <option value="">Choose a driver</option>
              {teammates.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          {showPay && onPayMode && onRecipient ? (
            <div className="field">
              <span className="label">How should pay be handled?</span>
              <div className="stack">
                <button type="button" className={teamPayMode === "split" ? "choice choice-on" : "choice"} aria-pressed={teamPayMode === "split"} onClick={() => onPayMode("split")}>
                  Split pay (50/50)
                </button>
                <button type="button" className={teamPayMode === "single" ? "choice choice-on" : "choice"} aria-pressed={teamPayMode === "single"} onClick={() => onPayMode("single")}>
                  Pay to 1 person
                </button>
              </div>
              {teamPayMode === "single" ? (
                <div className="stack">
                  <span className="label">Deposit full pay to</span>
                  <div className="type-grid">
                    <button type="button" className={recipientId === driverId ? "choice choice-on" : "choice"} onClick={() => onRecipient(driverId)}>{driverName}</button>
                    <button type="button" className={recipientId === coDriverId ? "choice choice-on" : "choice"} disabled={!partner} onClick={() => partner && onRecipient(partner.id)}>{partner?.name ?? "Co-driver"}</button>
                  </div>
                </div>
              ) : <p className="muted">Miles and stop pay are split evenly.</p>}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
