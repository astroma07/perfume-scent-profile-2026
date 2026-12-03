/*
 * decantLogic.js — should this be a full bottle, a decant, or neither?
 *
 * Computed on every render from live state. Deliberately NOT a stored
 * field: rate something in Tested and its verdict moves on its own. Every
 * data defect this app has had — unmapped notes defaulting to oriental,
 * pairings duplicating through interleaved writes, the wishlist disagreeing
 * with the curated list — was duplicated state drifting out of step. A
 * derived verdict cannot drift.
 *
 * One exported decantVerdict() backs both the modal and the row chips, so
 * the two can never tell her different things.
 */

import { scoreRegister, registerLabel, getNoteFamily } from "./noteCategories.js";

/* Names arrive from three stores that disagree about accents and spacing. */
export const normName = s => (s || "").toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

const tok = s => (s || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean);

const GROUND = new Set(["woody", "resinous"]);
const NOT_FLOOR = /petrichor|slate|mineral|wet air|cold air|sea air/i;

/* A bottle at or under this is already a decant, not a full bottle. Her
   collection splits cleanly: a cluster of 5-15ml splits, then 30ml and up. */
export const DECANT_ML = 15;

export function isDecantSize(ml) {
  return ml > 0 && ml <= DECANT_ML;
}

/* Build the lookups once per render pass, not once per bottle. */
export function buildScoreIndex({ bottleRatings, testedScents }) {
  const rated = {}, tested = {};
  Object.entries(bottleRatings || {}).forEach(([k, v]) => { rated[normName(k)] = v; });
  (testedScents || []).forEach(t => {
    const k = normName(t.name);
    if (!tested[k] || (t.overall || 0) > (tested[k].overall || 0)) tested[k] = t;
  });
  return { rated, tested };
}

/* Her own verdict on a thing, wherever she recorded it. A logged-but-unscored
   entry is not the same as a low score, so they are reported apart. */
export function herScore(name, idx) {
  const k = normName(name);
  const r = idx.rated[k], t = idx.tested[k];
  const rs = r && r.overall > 0 ? r.overall : null;
  const ts = t && t.overall > 0 ? t.overall : null;
  return {
    score: rs != null ? rs : ts,
    thoughts: (t && t.thoughts) || "",
    smelled: !!(r || t),
    scored: rs != null || ts != null,
  };
}

/* Median price per ml across owned bottles — the yardstick for "dear". */
export function ownedMedianPpm(bottles) {
  const v = (bottles || [])
    .filter(b => b.status === "owned" && b.cost > 0 && b.ml > 0)
    .map(b => b.cost / b.ml).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 3;
}

export function hasWoodyFloor(notes, overrides) {
  const list = tok(notes);
  if (!list.length) return false;
  /* The drydown is the back half of the list, which is what a wearing
     settles into — a bright top over nothing is her documented failure. */
  return list.slice(Math.floor(list.length / 2)).some(n =>
    !NOT_FLOOR.test(n) && (GROUND.has(getNoteFamily(n, overrides)) || /moss|papyrus|driftwood/i.test(n)));
}

export const VERDICTS = {
  FULL:   { key: "FULL",   label: "Buy full", glyph: "▮" },
  DECANT: { key: "DECANT", label: "Decant",   glyph: "▯" },
  SKIP:   { key: "SKIP",   label: "Skip",     glyph: "◦" },
  OWNED:  { key: "OWNED",  label: "Owned",    glyph: "✓" },
};

/*
 * item: { name, house, userNotes, cost, ml, status }
 * ctx:  { idx, medPpm, overrides }
 */
export function decantVerdict(item, ctx) {
  const { idx, medPpm, overrides } = ctx;
  const notes = item.userNotes || "";
  const reg = scoreRegister({ userNotes: notes }, overrides);
  const floor = hasWoodyFloor(notes, overrides);
  const ppm = item.cost > 0 && item.ml > 0 ? item.cost / item.ml : null;
  const { score, thoughts, smelled, scored } = herScore(item.name, idx);

  const base = {
    reg, regLabel: reg == null ? "—" : registerLabel(reg), floor, ppm, score, thoughts, smelled, scored,
    size: item.ml > 0 ? `${item.ml}ml` : null,
  };

  if (item.status === "owned") {
    return { ...base, ...VERDICTS.OWNED,
      why: [isDecantSize(item.ml) ? `you have a ${item.ml}ml decant` : "already in the collection"] };
  }

  const why = [];
  let v;
  if (!scored) {
    v = VERDICTS.DECANT;
    why.push(smelled ? "logged but never scored — finish the test first"
                     : "never smelled — this is what decants are for");
  } else if (score < 7) {
    v = VERDICTS.SKIP;
    why.push(`you scored it ${score}`);
  } else if (score >= 9) {
    v = VERDICTS.FULL;
    why.push(`you scored it ${score}`);
    if (ppm && ppm > medPpm * 2.2) why.push(`dear at $${ppm.toFixed(2)}/mL, but you love it`);
    else if (ppm) why.push(`$${ppm.toFixed(2)}/mL`);
  } else if (score >= 8) {
    if (ppm && ppm <= medPpm * 1.6) {
      v = VERDICTS.FULL;
      why.push(`scored ${score}`, `good value at $${ppm.toFixed(2)}/mL`);
    } else {
      v = VERDICTS.DECANT;
      why.push(`scored ${score} — liked, not loved`, ppm ? `$${ppm.toFixed(2)}/mL` : "no price on file");
    }
  } else {
    v = VERDICTS.DECANT;
    why.push(`scored ${score} — a solid like, not a must-own`);
  }

  /* Said once, and only where the note list is long enough to mean
     anything. About a third of her entries are descriptors rather than
     materials, so "tea, green, fresh, citrus" cannot tell you whether a
     base exists — claiming it has no woody floor would be inventing a
     finding out of missing data. */
  if (reg != null && reg >= 56 && !floor && tok(notes).length >= 5) {
    why.push("bright with no woody floor — the shape that has gone wrong on you");
  }

  return { ...base, ...v, why };
}

/* Everything worth a verdict: the wishlist, plus anything tested that is
   neither owned nor already on it. Those tested orphans are invisible in
   the app today — several are rated 9 and up. */
export function collectCandidates(bottles, testedScents) {
  const owned = new Set((bottles || []).filter(b => b.status === "owned").map(b => normName(b.name)));
  const listed = new Set((bottles || []).map(b => normName(b.name)));
  const out = (bottles || [])
    .filter(b => b.status === "wishlist")
    .map(b => ({ ...b, _src: "wishlist" }));

  (testedScents || []).forEach(t => {
    const k = normName(t.name);
    if (owned.has(k) || listed.has(k)) return;
    out.push({
      name: t.name, house: t.house || "", userNotes: t.notes || "",
      cost: 0, ml: 0, status: "tested", _src: "tested",
    });
  });
  return out;
}
