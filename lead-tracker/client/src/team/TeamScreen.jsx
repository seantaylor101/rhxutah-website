import { useEffect, useState } from "react";
import { api } from "../api.js";

const C = {
  surface: "#fff",
  ink: "#242926",
  muted: "#6E7A6F",
  border: "#E1E5DD",
  accent: "#47936B",
  rust: "#C0483B",
};

export default function TeamScreen({ onOpenPayroll }) {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const load = () => {
    api
      .listEmployees()
      .then((data) => {
        setPeople(data.employees);
        setError("");
      })
      .catch((e) => setError(e.message || "Couldn't load the team"));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div style={{ padding: 16, maxWidth: 640, margin: "0 auto", width: "100%" }}>
      <div style={{ fontFamily: "Raleway, sans-serif", fontWeight: 800, fontSize: 22, color: C.ink }}>Team</div>
      <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, margin: "6px 0 14px" }}>
        Add a person, give them a passcode, and choose what this app shows them. They sign in at the same address.
      </p>
      {error && <div style={{ color: C.rust, fontSize: 13, marginBottom: 10 }}>{error}</div>}
      {!people && !error && <div style={{ color: C.muted, fontSize: 14 }}>Loading…</div>}
      {people && people.length === 0 && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16, color: C.muted, fontSize: 14 }}>
          No one else has a login yet.
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {(people || []).map((person) => (
          <div key={person.id} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700, color: person.active ? C.ink : C.muted }}>{person.name}</div>
              <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>
                {person.access === "office" ? "Office — leads and the schedule" : "Crew — time clock only"}
                {!person.active ? " · login off" : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                api
                  .editEmployee(person.id, { active: !person.active })
                  .then(load)
                  .catch((e) => setError(e.message))
              }
              style={{ border: `1px solid ${C.border}`, background: "transparent", borderRadius: 8, padding: "6px 10px", fontWeight: 700, fontSize: 12.5, cursor: "pointer", color: C.ink }}
            >
              {person.active ? "Turn off" : "Turn on"}
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setShowAdd(true)}
        style={{ marginTop: 14, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "12px 14px", fontWeight: 700, fontSize: 15, cursor: "pointer" }}
      >
        Add someone
      </button>
      <button
        type="button"
        onClick={onOpenPayroll}
        style={{ marginTop: 8, width: "100%", background: "transparent", color: C.ink, border: `1px solid ${C.border}`, borderRadius: 10, padding: "11px 14px", fontWeight: 600, fontSize: 14, cursor: "pointer" }}
      >
        Open payroll for hours and rates
      </button>
      {showAdd && <AddPerson onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddPerson({ onClose, onSaved }) {
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [access, setAccess] = useState("clock");
  const [rate, setRate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = name.trim() && passcode.length >= 6 && !busy;

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      await api.addEmployee({
        name: name.trim(),
        passcode,
        access,
        hourlyRate: rate === "" ? 0 : Number(rate),
      });
      onSaved();
    } catch (e) {
      setError(e.message || "Couldn't add them");
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(36,41,38,0.5)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", width: "100%", maxWidth: 520, borderRadius: "16px 16px 0 0", padding: 18 }}>
        <div style={{ fontFamily: "Raleway, sans-serif", fontWeight: 800, fontSize: 18 }}>Add someone</div>
        <p style={{ fontSize: 13, color: C.muted, margin: "6px 0 12px", lineHeight: 1.45 }}>
          Write the passcode down. It's stored scrambled, so it can't be looked up later.
        </p>
        <label style={lab}>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" style={inp} />
        <label style={lab}>Passcode</label>
        <input value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="At least 6 characters" autoComplete="off" style={inp} />
        <label style={lab}>What they should see</label>
        <div style={{ display: "flex", gap: 8 }}>
          <Choice on={access === "clock"} onClick={() => setAccess("clock")} title="Crew" detail="Time clock only" />
          <Choice on={access === "office"} onClick={() => setAccess("office")} title="Office" detail="Leads and schedule" />
        </div>
        <label style={lab}>Hourly rate, if you pay them here</label>
        <input value={rate} onChange={(e) => setRate(e.target.value)} type="number" inputMode="decimal" min="0" step="0.01" placeholder="Optional" style={inp} />
        {error && <div style={{ color: C.rust, fontSize: 13, marginTop: 8 }}>{error}</div>}
        <button type="button" disabled={!ready} onClick={save} style={{ marginTop: 14, width: "100%", background: C.accent, color: "#fff", border: "none", borderRadius: 10, padding: "12px 14px", fontWeight: 700, opacity: ready ? 1 : 0.5, cursor: "pointer" }}>
          {busy ? "Saving…" : "Add to the team"}
        </button>
        <button type="button" onClick={onClose} style={{ marginTop: 8, width: "100%", background: "transparent", border: `1px solid ${C.border}`, borderRadius: 10, padding: "11px 14px", fontWeight: 600, cursor: "pointer" }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Choice({ on, onClick, title, detail }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: 1,
        textAlign: "left",
        borderRadius: 10,
        padding: "10px 12px",
        cursor: "pointer",
        border: `2px solid ${on ? C.accent : C.border}`,
        background: on ? "#F3FAF6" : "#fff",
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 14 }}>{title}</div>
      <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{detail}</div>
    </button>
  );
}

const lab = { display: "block", marginTop: 12, marginBottom: 4, fontSize: 12.5, fontWeight: 700, color: C.muted };
const inp = { width: "100%", boxSizing: "border-box", border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 12px", fontSize: 15, fontFamily: "inherit" };
