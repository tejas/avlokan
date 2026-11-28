"""What a value in the written list's two free columns actually is.

`place` and `remarks` are one vocabulary between them. The list has no column
for the subject of a sitting, so both of them carry whatever he wanted
recorded about it: where he taught, what day it was, what language he taught
in, where in the text he had reached, and what it was about.

`build.py` printed the whole of `place` as the location, so 69 pages said
`Nidra Tyag` or `Guru Purnima` or `Bol 10` where they meant a town. It
printed none of `remarks` at all — 121 sittings' worth of what he thought
worth writing down, carried in the data and shown nowhere.

Unlike his emphasis marks, which have a syntax `emphasis.py` can read, this
cannot be got off the string. There is nothing to find: `Taranga` and `Dhyan
ka Vishay` are both capitalised words running across eight days, and every
structural signal tried here fails on real rows.

    signal                              place it fits        topic it also fits
    appears on 3+ days                  Taranga, Ponnur      Dhyan ka Vishay
    appears once                        Matunga, Mardedpally 70 others
    labels every sitting of its days    Ponnur, Dadar        Nidra Tyag, Bhakti
    appears in the subject column       none                 Tatva Charcha

So the readings are made by hand and kept in `avlokan/column_readings.json`,
with the evidence beside the ones that needed any. What this module adds is
the one thing a hand-made list cannot do for itself: `read` returns the kind
`unread` for a value nobody has looked at, and `build` prints those, so a
catalogue that grows a new place says so instead of quietly printing it as a
subject. A value that *has* been looked at and still cannot be placed is
`note`, which is silent — otherwise the warning would never go quiet and
nobody would read it.

    python3 -m avlokan_site.readings          # every value, and how it reads
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Iterable, NamedTuple

ROOT = Path(__file__).resolve().parents[1]
READINGS = ROOT / "avlokan" / "column_readings.json"

# The columns these are read out of.
COLUMNS = ("place", "remarks")

# `place` is the only one that goes back in the location slot. The rest are
# things about the sitting, and the page has to say which is which or it is
# back to printing a festival as a town. `note` is the honest end of the
# list: he wrote it, and what it is has not been settled.
KINDS = ("place", "occasion", "language", "audience", "reference", "topic",
         "qualifier", "note")

# What the columns record for its own sake rather than as a word on one of
# his emphasis marks. The other three are left out on purpose: `Dhyan` after
# a mark is saying what about the sitting mattered, `Khas` means the mark
# itself is a strong one, and pulling either out would turn his emphasis into
# a bare asterisk.
OWN_RIGHT = ("place", "occasion", "language", "audience", "reference")

# Keys of the readings file that are prose about it, not values in it.
NOT_VALUES = ("_", "read", "why")


class Reading(NamedTuple):
    """One value from a column, and what it turned out to be."""

    kind: str   # one of KINDS, or "unread" for a value not in the file
    text: str   # what to print — the recorded form unless `read` folds it
    raw: str    # the column exactly as it stands

    @property
    def known(self) -> bool:
        return self.kind in KINDS


_table: dict[str, Reading] | None = None
_why: dict[str, str] = {}


def _load() -> dict[str, Reading]:
    """Read the file once. Kept lazy rather than read at import so that
    importing `build` in a checkout without the file still works — the build
    reports what is missing instead of failing to start."""
    global _table, _why
    if _table is not None:
        return _table
    try:
        data = json.loads(READINGS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        data = {}
    folded = dict(data.get("read") or {})
    _why = data.get("why") or {}
    _table = {}
    for kind in KINDS:
        for raw in data.get(kind) or []:
            _table[raw.casefold()] = Reading(kind, folded.get(raw, raw).strip(), raw)
    for key in data:
        if key not in KINDS and key not in NOT_VALUES:
            raise SystemExit(
                f"{READINGS.name} has a section named {key!r}. The sections are "
                f"{', '.join(KINDS)} — anything else is a typo that would drop "
                f"every value under it.")
    return _table


def read(value: str | None) -> Reading | None:
    """What this value is. None for an empty column, `unread` for a new one."""
    raw = (value or "").strip()
    if not raw:
        return None
    return _load().get(raw.casefold()) or Reading("unread", raw, raw)


def why(raw: str) -> str:
    """The evidence for a reading, where it needed any."""
    _load()
    return _why.get(raw, "")


def in_their_own_right(kinds: Iterable[str] = OWN_RIGHT) -> set[str]:
    """The values a column records for their own sake, folded for lookup.

    Handed to `emphasis.split` so that what follows one of his marks can be
    told from the mark. `*Imp Khas` is a mark and its qualifier; `**Mahveer
    Jayanti` is a mark *and* the day it was, and `M.imp Gujrati` is a mark
    *and* the language — and only a list can say which, for the same reason
    the rest of this module exists.
    """
    want = set(kinds)
    return {folded for folded, r in _load().items() if r.kind in want}


def main() -> None:
    from . import emphasis

    rows = json.loads((ROOT / "avlokan" / "audio_catalogue.json")
                      .read_text(encoding="utf-8"))
    known = in_their_own_right()
    seen: dict[str, Reading] = {}
    counts: Counter = Counter()
    per_column: dict[str, Counter] = {c: Counter() for c in COLUMNS}
    behind: Counter = Counter()
    for row in rows:
        for column in COLUMNS:
            mark, rest = emphasis.split(row.get(column), known)
            # Both halves. What a mark qualifies stays with the mark on the
            # page, but it is still a value out of this column and still has
            # to be read — a place written `**Ponnur` would otherwise be
            # invisible to this report and to the build's check.
            for value, is_note in ((rest, False),
                                   (mark.note if mark else "", True)):
                reading = read(value)
                if not reading:
                    continue
                seen.setdefault(reading.raw, reading)
                counts[reading.kind] += 1
                per_column[column][reading.kind] += 1
                if is_note:
                    behind[reading.kind] += 1

    print(f"{sum(counts.values())} readings across "
          f"{' and '.join(COLUMNS)}, "
          f"{sum(behind.values())} of them behind one of his marks\n")
    head = "".join(f"{c:>10}" for c in COLUMNS)
    print(f"  {'':<10}{head}{'total':>10}")
    for kind in (*KINDS, "unread"):
        if counts[kind]:
            row = "".join(f"{per_column[c][kind]:>10}" for c in COLUMNS)
            print(f"  {kind:<10}{row}{counts[kind]:>10}")

    for kind in (*KINDS, "unread"):
        here = sorted((r for r in seen.values() if r.kind == kind),
                      key=lambda r: r.raw.casefold())
        if not here:
            continue
        print(f"\n{kind}:")
        for r in here:
            shown = f"{r.raw!r}" + (f" -> {r.text!r}" if r.text != r.raw else "")
            print(f"  {shown}")
            if why(r.raw):
                print(f"      {why(r.raw)}")

    loose = [r for r in seen.values() if not r.known]
    if loose:
        print(f"\n{len(loose)} value(s) are not in {READINGS.name}. Until they "
              f"are, each is shown as a note that claims to be nothing.")


if __name__ == "__main__":
    main()
