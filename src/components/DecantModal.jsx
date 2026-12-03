import { useState, useMemo, useEffect } from "react";
import { PAL, ff } from "../constants.js";
import {
  decantVerdict, buildScoreIndex, ownedMedianPpm, collectCandidates, VERDICTS,
} from "../decantLogic.js";

/* Decant or Bottle.
 *
 * Every verdict here is computed from current state on each render, so
 * rating something in Tested moves it in this list immediately. Nothing is
 * stored, which is why it cannot fall out of step with the ratings the way
 * a saved column would. */

const TONE = {
  FULL:   PAL.sage  || "#7a927a",
  DECANT: PAL.gold  || "#c5a46d",
  SKIP:   PAL.muted || "#8a7e6b",
};

const SORTS = [
  { k: "verdict", l: "Call" },
  { k: "score",   l: "Your score" },
  { k: "ppm",     l: "$ / mL" },
  { k: "reg",     l: "Register" },
  { k: "name",    l: "A–Z" },
];
const ORDER = { FULL: 0, DECANT: 1, SKIP: 2, OWNED: 3 };

export default function DecantModal({ bottles, testedScents, bottleRatings, noteOverrides, onClose }) {
  const [filter, setFilter] = useState("ALL");
  const [source, setSource] = useState("all");
  const [sortBy, setSortBy] = useState("verdict");
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows = useMemo(() => {
    const idx = buildScoreIndex({ bottleRatings, testedScents });
    const ctx = { idx, medPpm: ownedMedianPpm(bottles), overrides: noteOverrides || {} };
    return collectCandidates(bottles, testedScents)
      .map(c => ({ c, v: decantVerdict(c, ctx) }));
  }, [bottles, testedScents, bottleRatings, noteOverrides]);

  const counts = useMemo(() => {
    const n = { ALL: rows.length, FULL: 0, DECANT: 0, SKIP: 0 };
    rows.forEach(r => { n[r.v.key] = (n[r.v.key] || 0) + 1; });
    return n;
  }, [rows]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = rows.filter(({ c, v }) =>
      (filter === "ALL" || v.key === filter) &&
      (source === "all" || c._src === source) &&
      (!term || `${c.name} ${c.house}`.toLowerCase().includes(term)));
    out.sort((a, b) => {
      if (sortBy === "score")   return (b.v.score ?? -1) - (a.v.score ?? -1);
      if (sortBy === "ppm")     return (a.v.ppm ?? 1e9) - (b.v.ppm ?? 1e9);
      if (sortBy === "reg")     return (b.v.reg ?? -1) - (a.v.reg ?? -1);
      if (sortBy === "name")    return a.c.name.localeCompare(b.c.name);
      return (ORDER[a.v.key] - ORDER[b.v.key]) || ((b.v.score ?? -1) - (a.v.score ?? -1));
    });
    return out;
  }, [rows, filter, source, sortBy, q]);

  const orphans = rows.filter(r => r.c._src === "tested").length;

  const chip = (active, onClick, label, key) => (
    <button key={key || label} onClick={onClick} style={{
      background: active ? `${PAL.gold}1c` : "transparent",
      border: `1px solid ${active ? PAL.gold + "55" : PAL.border}`,
      borderRadius: 16, padding: "5px 12px", cursor: "pointer",
      fontFamily: ff.body, fontSize: 11, color: active ? PAL.gold : PAL.muted, whiteSpace: "nowrap",
    }}>{label}</button>
  );

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.72)",
      display: "flex", alignItems: "flex-start", justifyContent: "center",
      padding: "4vh 12px", overflowY: "auto",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: PAL.bg || "#0f0d09", border: `1px solid ${PAL.border}`, borderRadius: 14,
        width: "100%", maxWidth: 1040, maxHeight: "92vh", display: "flex", flexDirection: "column",
        boxShadow: "0 24px 60px rgba(0,0,0,.6)",
      }}>
        {/* header */}
        <div style={{ padding: "18px 20px 14px", borderBottom: `1px solid ${PAL.border}`, flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <h2 style={{ fontFamily: ff.display, fontStyle: "italic", fontWeight: 400,
              fontSize: 22, margin: 0, color: PAL.cream }}>Decant or Bottle</h2>
            <span style={{ fontSize: 11, color: PAL.muted }}>
              {rows.length} candidates · {orphans} from Tested only
            </span>
            <button onClick={onClose} aria-label="Close" style={{
              marginLeft: "auto", background: "transparent", border: "none", cursor: "pointer",
              color: PAL.muted, fontSize: 20, lineHeight: 1, padding: "0 4px",
            }}>×</button>
          </div>
          <p style={{ fontSize: 11, color: PAL.muted, margin: "8px 0 0", maxWidth: "70ch", lineHeight: 1.5 }}>
            Worked out from your ratings as they stand now. Rate something in Tested and it moves here.
          </p>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 13 }}>
            {["ALL", "FULL", "DECANT", "SKIP"].map(k => chip(
              filter === k, () => setFilter(k),
              `${k === "ALL" ? "All" : VERDICTS[k].label} (${counts[k] || 0})`, k))}
            <span style={{ width: 10 }} />
            {[["all", "Both"], ["wishlist", "Wishlist"], ["tested", "Tested only"]].map(([k, l]) =>
              chip(source === k, () => setSource(k), l, "s" + k))}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
            <span style={{ fontSize: 9.5, letterSpacing: 1.4, textTransform: "uppercase", color: PAL.muted }}>Sort</span>
            {SORTS.map(s => chip(sortBy === s.k, () => setSortBy(s.k), s.l, s.k))}
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" aria-label="Search"
              style={{ marginLeft: "auto", flex: "0 1 170px", background: "transparent",
                border: `1px solid ${PAL.border}`, borderRadius: 8, padding: "5px 10px",
                fontFamily: ff.body, fontSize: 11, color: PAL.cream }} />
          </div>
        </div>

        {/* rows */}
        <div style={{ overflowY: "auto", padding: "4px 8px 14px" }}>
          {shown.length === 0 && (
            <p style={{ color: PAL.muted, fontSize: 12, padding: "26px 12px", textAlign: "center" }}>
              Nothing matches that combination.
            </p>
          )}
          {shown.map(({ c, v }) => (
            <div key={`${c._src}-${c.name}-${c.house}`} style={{
              display: "flex", gap: 12, alignItems: "flex-start", padding: "11px 12px",
              borderBottom: `1px solid ${PAL.border}55`,
            }}>
              <span title={v.label} style={{
                fontSize: 15, lineHeight: 1.2, color: TONE[v.key] || PAL.muted, width: 16, textAlign: "center", flexShrink: 0,
              }}>{v.glyph}</span>

              <div style={{ flex: "1 1 190px", minWidth: 0 }}>
                <div style={{ fontFamily: ff.display, fontStyle: "italic", fontSize: 14.5, color: PAL.cream }}>{c.name}</div>
                <div style={{ fontSize: 10.5, color: PAL.muted }}>
                  {c.house}
                  {c._src === "tested" && <span style={{ color: PAL.gold }}> · tested, not on your list</span>}
                </div>
              </div>

              <div style={{ width: 46, flexShrink: 0, textAlign: "right" }}>
                <div style={{ fontFamily: ff.display, fontSize: 16, color: v.score >= 9 ? TONE.FULL : PAL.cream }}>
                  {v.score ?? "—"}
                </div>
                <div style={{ fontSize: 9, color: PAL.muted }}>{v.scored ? "rated" : "unrated"}</div>
              </div>

              <div style={{ width: 62, flexShrink: 0, textAlign: "right" }}>
                <div style={{ fontSize: 12.5, color: PAL.cream, fontVariantNumeric: "tabular-nums" }}>{v.reg ?? "—"}</div>
                <div style={{ fontSize: 9, color: PAL.muted }}>{v.regLabel}</div>
              </div>

              <div style={{ width: 78, flexShrink: 0, textAlign: "right" }}>
                <div style={{ fontSize: 12.5, color: PAL.cream, fontVariantNumeric: "tabular-nums" }}>
                  {v.ppm ? `$${v.ppm.toFixed(2)}` : "—"}
                </div>
                <div style={{ fontSize: 9, color: PAL.muted }}>{v.size || "no price"}</div>
              </div>

              <div style={{ flex: "1 1 210px", minWidth: 0, fontSize: 10.5, color: PAL.muted, lineHeight: 1.5 }}>
                {v.why.join(" · ")}
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding: "10px 20px", borderTop: `1px solid ${PAL.border}`, flexShrink: 0,
          fontSize: 10, color: PAL.muted }}>
          ▮ buy full &nbsp;·&nbsp; ▯ decant &nbsp;·&nbsp; ◦ skip &nbsp;—&nbsp; nothing here is saved; it is read from your ratings each time you open it.
        </div>
      </div>
    </div>
  );
}
