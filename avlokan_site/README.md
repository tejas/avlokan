# The site generator

Turns what Avlokan has produced into a static archive site.

```bash
python3 -m avlokan_site.build            # writes ./site
python3 -m http.server 8799 -d site      # look at it
```

Re-run it whenever transcripts change. It rewrites everything from scratch;
there is no state and nothing to migrate.

## What it makes

```
site/
  index.html                  every text, with counts
  texts/<text>.html           the sittings for one text, by date
  d/<date>-<text>[-<n>].html  one sitting: video, transcript, reference
  marked.html                 the sittings he marked important, by strength
  book/index.html             all 112 aphorisms
  book/<n>.html               one aphorism, separately correctable
  about.html
  assets/site.css
  assets/site.js
  robots.txt
```

**A date is not a sitting.** He often taught twice in a day and sometimes three
times, occasionally from different texts — 29 March 2002 is Dravya Drushti
Prakash 17 in two parts *and* Apoorva Avasar 20. Keying pages by date collapsed
those into one page and hung one text's transcript under another's title. The
unit is the sitting; the `-2` suffix is the second sitting of that text that
day, and each page links the others from the same day.

Transcripts are matched to sittings on date, then text, then order. The part
number in a filename like `Prakash17-3` counts sittings on patra 17 *across
days*, not within the day, so only the ordering is used. Anything that cannot
be placed is reported at build time and left unattached — a transcript on the
wrong discourse is worse than a discourse with none.

Current build: **1,337 discourse pages across 29 texts, ~30 MB total.**
13 have a transcript. 757 of them sit in one of 158 series.

## Why it is built this way

**The transcript is real text in the HTML.** Not fetched, not rendered by
script. That is what Google indexes, what an AI assistant can read, and what
still says something useful if the file is opened in twenty years from a web
archive. A page with a transcript is ~56 KB, of which ~40 KB is the teaching
itself.

**Everything interactive is added afterwards by script.** The synced
transcript, the resume position and the highlights are enhancements layered on
a page that is already complete. If the script never runs — old browser,
blocked, recovered from an archive — you still have the whole discourse as
readable text and a plain link to the recording.

**Nothing is requested from YouTube until you press play.** The page draws its
own play button; the iframe is created by the click. Not even a thumbnail is
fetched, so opening a discourse page contacts nobody. A `<noscript>` link and a
normal "Watch on YouTube" link are always in the markup.

This was not true for a while: the iframe was created as the page loaded,
directly under a comment claiming it was not.

### 175 recordings refuse to be embedded, and it is the stuti

Nothing in a video's public settings says so. The ones that refuse report
`playableInEmbed: true`, `isPrivate: false` and the same category as the ones
that work; `yt-dlp` fetches them happily. A bare iframe with no parameters at
all, on `www.youtube.com`, is refused just the same — so this is a property of
the video, not of how the archive asks for it.

`/embed-check.html` asked the player about all 815 and listened for the
refusal. The answer is not spread evenly, which is the whole finding:

| | refused | of | |
|---|---|---|---|
| Shrimad Rajchandra Vachanamrut | 137 | 263 | 52% |
| Apoorva Avasar | 7 | 33 | 21% |
| Shri Dravya Drushti Prakash | 6 | 46 | 13% |
| Benshri ke Vachanamrut | 3 | 125 | 2% |
| Solah Karan Bhavna | 0 | 42 | 0% |
| Moksh Marg Prakashak | 0 | 39 | 0% |

And within the Vachanamrut it is a matter of *when*: **81 of the 82 sittings
recorded in 2000 are refused, against 0 of the 66 from 2002.** Everything else
recorded in 2000 runs at 1%.

It also falls by batch rather than at random — **69 runs are refused entirely
and only 9 partly.** A whole Patrank run is either all blocked or all fine.
That is the signature of a claimed recording appended while editing a batch,
which matches what Tejas said: a different recording of the closing stuti was
used on most of the Shrimad Rajchandra patranks.

`avlokan/embed_refused.json` holds the list, so those 175 pages say so
themselves rather than waiting for the player to fail and flashing YouTube's
black box on the way. The player still catches any that are refused later.

### The old finding, kept for the record

Nothing in a video's public settings says so. The ones that refuse report
`playableInEmbed: true`, `isPrivate: false`, `isUnlisted: false` and the same
category as the ones that work; `yt-dlp` fetches them happily. A bare iframe
with no parameters at all, on `www.youtube.com`, is refused just the same — so
this is a property of the video, not of how the archive asks for it. It is
visible only in YouTube Studio, under Content → Restrictions.

Two things follow.

**The page says so plainly.** When the player reports error 101 or 150 — the
owner or a rights holder disallowed embedding — the black "This video is
unavailable" box is replaced with a sentence explaining that the restriction
is on the video and a link to where it does play.

The likeliest cause is a Content ID claim on the closing stuti — a different
recording of it was used on most of the Shrimad Rajchandra patranks, which
would explain why the refusals are not spread evenly. The page reports the
refusal rate per text, which is what tests that: if the stuti is the cause,
the refusals cluster.

**`/embed-check.html` finds them all.** Linked from nowhere and marked
noindex, it walks every video in the archive asking the player to load it and
lists the refusals with their dates and pages. A pass takes about ten minutes;
results are kept in `localStorage` as they are found, so a reload resumes
rather than restarts. Two details it needs to be right about:

- **Readiness means nothing on its own.** A refused recording readies first and
  reports the refusal a moment later, so a player that says it is ready has to
  be given time to complain before being counted as fine. Settling on
  `onReady` made the first version report zero refusals out of three hundred.
- **The API has to be loaded on every page with a video**, not only the ones
  with a transcript. It sat below an early return that most pages take, so
  nothing was ever listening.

**The embed asks for as little as it can.** `enablejsapi=1` exists only to
drive the synced transcript, and it drags the `origin` parameter along with
it. Every page was asking for both — 1324 of 1337 have no transcript at all —
and some recordings answered with "This video is unavailable" over a video
that was public and perfectly embeddable. A page with no transcript now
requests:

```
https://www.youtube-nocookie.com/embed/<id>?rel=0&playsinline=1
```

and only the thirteen pages with a timed transcript add `enablejsapi` and
`origin`. If a recording still refuses to start, `EMBED_HOST` at the top of
the player code switches from `youtube-nocookie.com` to `www.youtube.com`.

**No video is self-hosted.** Storage is cheap but bandwidth is not, and a
recurring bill is a countdown timer on an archive meant to outlive the person
paying it. YouTube serves playback; the Internet Archive is the permanent
fallback. Each discourse page carries an empty `data-archive` slot ready for an
Archive identifier once the mirror exists.

**No framework, no bundler, no dependencies.** Python standard library to
build, plain CSS and one small script to run. Nothing here needs updating to
keep working.

## Carrying the recording to the next sitting

Press play and the recording follows you. Open another sitting, the index, the
book — it lets go of the page, settles into the corner and keeps playing, with
the title of what it is playing as a link back. Return to its own page and it
settles into place again. Close it with the ×.

The one thing that makes this work is where the player lives: **at the end of
`<body>`, never inside the page content.** Moving an iframe in the DOM reloads
it, so anything that re-parents the player stops the recording — which is
exactly what turning a page would do. Instead there is a placeholder in the
page, which the stylesheet keeps sticky by itself, and the player is laid over
it and told to follow. Navigating swaps what is inside `<main>` and never
touches the player.

Following a link fetches the next page and replaces `<main>`. If any part of
that fails the link is followed normally, which is what the browser would have
done anyway, so a broken fetch costs nothing. Back and forward work.

## Reading along with the recording

A page with a timed transcript puts the two side by side: the recording in a
column that stays put, the words scrolling past it. The highlighted line is
the point of the whole feature, and scrolling to read it used to carry the
video off the top of the screen.

It is plain CSS — `position: sticky`, one grid, two media queries — so it
works with the script blocked and there is nothing to go wrong in it. Below
64rem the recording pins to the top instead and gives up most of its height,
keeping about a third of the screen, so there is still room to read. Only the
pages that have a transcript widen their column; the rest are unchanged.

## Enhancements, all local

- **Synced transcript** — the current line highlights and scrolls into view,
  driven by `subtitles.vtt`, which the pipeline already writes.
- **Click any timestamp** to jump the video there.
- **Resume** — where you stopped, per discourse, in `localStorage`.
- **Highlights** — double-click a passage to mark it; *Copy my highlights*
  puts them on the clipboard with timestamps and the page URL.

No account, no server, no database. Nothing leaves the browser.

## Where the content comes from

| page element | source |
|---|---|
| title, date, text, reference, location | `avlokan/master_index.json` |
| YouTube id | the channel listing, merged into the master index |
| cover image, photograph | `avlokan/images/`, copied from avlokan.org |
| timed transcript | `transcripts/<job>/subtitles.vtt` (copied from `outputs/<job>/` by `sync_transcripts`) |
| fallback plain transcript | `outputs/<job>/corrected_mixed_script_transcript.txt` |
| restored recitations note | `transcripts/<job>/passage_matches.json` |

A sitting with no transcript still gets a page — title, date, reference and the
recording. Those pages are worth publishing: they are what makes the archive
findable while the transcription backlog is worked through.

## The weekend run

```bash
./publish.sh              # look at what would change, publish after confirming
./publish.sh --dry-run    # look only
```

It reads the channel, folds anything new into the archive, rebuilds, shows you
what changed and publishes only if you say so. Every step is safe to repeat.

The channel listing is written to a temporary file first and only moved into
place once it is complete, because a half-finished list is worse than
yesterday's — YouTube rate-limits this often enough to matter. If the read
fails entirely it carries on with the previous list and says how old it is.

## Reading the book

A hundred and fourteen aphorisms were one unbroken scroll set at the size of
the English around it. Three things changed.

**The Gujarati is bigger.** `--size-indic-book` is its own step in the scale,
above the body text rather than equal to it. Gujarati and Devanagari carry
more strokes in the same square than Latin does and hang matras above and
below the line; set at the Latin size they read smaller than it and the
conjuncts close up.

**The transcripts are bigger too**, at `--size-indic`, a step below the book's
own size — a transcript is read beside its recording rather than on its own.
Search results use the same step.

**There is an index.** Every aphorism, with its opening words — a column of
bare numbers is a table of contents for nobody. It is written into every page
of the book as real links, not built by script, because it is the only way
through and it has to work where nothing runs. On wide screens it is a sticky
column; on a phone the same links become one scrollable row of numbers, so the
book still starts at the top of the screen. Script only adds telling you which
aphorism you are at.

**Two things the renderer was flattening.** Three aphorisms carry a heading,
marked the way markdown does, so `### વિકાસક્રમ` was printed with its hashes.
And a single line break inside a paragraph was dropped, which ran the nine
numbered stages of aphorism 64 into one unreadable line. Blank lines separate
paragraphs; a line break inside one is now a line break.

Two ways the index came to do nothing at all, both introduced by giving the
book a script it never had before:

- The click handler took over every link whose path ends in `.html`, which a
  same-page `#a64` does. It replaced `<main>` and scrolled to the top.
  `samePage` now leaves a link alone when only the fragment differs.
- Going to a fragment is a history entry, and some browsers deliver it as a
  `popstate` and not only a `hashchange`. The handler rebuilt the page for it,
  which again replaced `<main>` and scrolled to the top. It now ignores a
  popstate where the path has not changed.

Either one alone was enough to make every entry look broken while the address
bar showed the right anchor, which is what made it confusing to chase: the
link worked, and something undid it a moment later.

One CSS note worth keeping. The layout grid needs `minmax(0,1fr)` and not
`1fr`: a track's default minimum is its content's own width, and on a phone
the index is a row of 114 links that scrolls sideways. Left to size itself the
track grew to hold all of them, the column overflowed the screen, and the
centred title page went off the right-hand edge leaving a band of nothing.

## Where you left off

The front page offers back the last eight sittings whose recording was played,
each with the point it stopped at. Clicking one opens the sitting and starts
the recording there.

Kept entirely in the browser, under `avlokan:recent`. There is no account,
nothing is sent anywhere, and clearing the browser clears it — which also
means it does not follow anyone from the laptop to the television. The section
is absent until there is something to put in it, so a first-time reader sees
the page exactly as it has always been.

The position itself was already being kept, under the page's address, for the
"Resume at 12:34" button on the sitting. What that could not do was name the
sitting on another page — an address is not a title — so each entry now
carries the text, the date and the reference, read off `data-` attributes on
the discourse page rather than looked up, which costs no extra request.

Anything under thirty seconds is ignored: that is a sitting someone opened and
thought better of, and offering to resume it would bury the ones they meant.

A resume link ends `#at<seconds>`, deliberately not the `#t<seconds>` a search
result uses — that one lands on a line to read and must not start playing
under you.

## Correcting an entry

```bash
./edit.sh                 # the archive at 127.0.0.1:8799, correctable in place
```

Every discourse page carries a correction form, hidden on all of them. Shift+E
opens it; so does `?edit` on the address, which is the only way in from a
phone or a television. Three fields — which text, what it cites, where it
falls in the series — and a reason, which is required.

The moment you notice an entry is wrong is the moment you are reading it.
Anything that makes you leave the page to write it down somewhere else is a
correction that does not get made, which is why the form is on the page rather
than in a spreadsheet.

`./edit.sh` answers the form, writes to `avlokan/sitting_corrections.json`,
rebuilds, and reloads the page showing the corrected record. Away from that
server the same JSON goes to the clipboard instead, so something spotted on a
television can still be captured where it was seen.

**The corrections are not written back into `master_index.json`.** The merge
rebuilds that file from the channel every week and would quietly undo anything
edited into it. `apply_corrections` lays them over the assembled sittings at
build time instead, which means a correction survives the merge, carries its
reasoning onto the page that shows it, and reads as a disagreement with the
catalogue rather than a replacement of it — the same reason the wrong dates
and the OCR damage each have a file of their own.

Correcting which text a sitting belongs to moves its page. The build leaves a
redirect at the old address, unless another sitting has taken that address
over — which happens when two sittings swap texts.

The date is deliberately not correctable here: moving a sitting to another day
rearranges that day's pairing too, and belongs in `date_corrections.json`
where it can be reasoned about in one place.

## Keeping the video list current

The Studio CSV export stops at 500 rows, which is why the index once knew about
262 videos when the channel holds 851. The CSV also lists videos that have been
hidden from public view, which is how a school dance and some celebration
footage ended up in a discourse archive. Read the list from the channel
instead — it sees only what is actually published:

```bash
yt-dlp --flat-playlist --skip-download --ignore-errors \
  --print "%(id)s\t%(upload_date)s\t%(duration)s\t%(view_count)s\t%(title)s" \
  "https://www.youtube.com/channel/UCU7w39JdVVbVtbRMYLf8VZw/videos" \
  > work/youtube-videos.tsv

python3 -m avlokan_site.merge_youtube work/youtube-videos.tsv          # report
python3 -m avlokan_site.merge_youtube work/youtube-videos.tsv --write  # apply
```

Idempotent, and it keeps a timestamped backup of the index. Run it after each
weekend's uploads. It reports every video it could not place rather than
guessing a date.

Optionally fetch real upload dates first — the flat listing does not carry
them, and without the file the channel's own newest-first ordering is used
instead:

```bash
yt-dlp --skip-download --ignore-errors --print "%(id)s\t%(upload_date)s" \
  -a work/ids.txt > work/youtube-uploaded.tsv
```

### Series

He taught a letter across several days, so the sitting a listener wants next
is usually the next one in that run — more than anything else recorded the
same day. Each discourse page carries **Part *n* of *m***, a link to the
previous and next sitting, and the whole run behind a disclosure.

A series is **the text plus the letter, gatha or bol number** — `Patrank 247`
is a run of six sittings. Deliberately *not* the playlist: a playlist only
holds what was published, so keying on it would leave out the sittings that
survive as audio alone. Solahkaran Bhavana part 36 was never put on YouTube,
and that series is 43 sittings, not the 42 in the playlist. The playlist does
supply the name.

Three rules were each learned from getting it wrong:

- **Split on the calendar, then order within the run.** Ordering by part
  number first let a letter taught in 1999 and again in 2001 interleave into
  a single run that went backwards in time. A gap of four months starts a new
  series.
- **Order by date, with the part number breaking ties within a day.** Sorting
  by part number pushed every unnumbered sitting to the end of its run,
  including the ones he gave first — the opening Darshanmoha sitting has no
  number and came before part 2.
- **Playlist position means nothing.** YouTube appends a video to the end of a
  playlist when you add it, so Solahkaran Bhavana part 24, added later, sits
  at position 42.

Where a text has no reference numbers, its sittings only form a series if he
numbered them. Tatva Charcha is 51 separate discussions across sixteen months,
not a run of 51.

### The playlists are the authority for which text a sitting belongs to

He keeps a playlist per series on the channel — 64 of them, organised by
letter rather than by text: *Patrank 572, Shrimad Rajchandra Vachanamrut, Oct
2000*. That is curation, not inference, so it outranks both the spreadsheet
column and anything read out of a title:

```bash
yt-dlp --flat-playlist --skip-download --no-warnings --print "%(id)s\t%(title)s" \
  "https://www.youtube.com/@SanatanTatva/playlists" > work/playlists.tsv
# then, per playlist, into work/playlist-items.tsv — see the loop in this repo's history
```

Reading a text out of a title gets it wrong in ways that are invisible until
you check against the playlists. **99 Benshri ke Vachanamrut sittings were
filed under Shrimad Rajchandra's Vachanamrut**, because "Benshri ke
Vachanamrut" contains "vachanamrut" and the general pattern was tested first.
Ten Daslakshan Parva discourses were filed under Samaysar for the same reason.

Two rules keep the matching honest:

- **Specific before general** in `CANON`. The first pattern that matches wins.
- **`VETO`**, for the pairs no ordering can separate. *Dravya Drashti
  Jineshwar* begins with a *Dravya Drushti Prakash* keyword and is a different
  text; only the word "jineshwar" tells them apart.

Playlist titles are matched on whichever text is named *earliest*, not by
`CANON` order, because they often mention a second text in passing.

### The audio catalogue and the video titles disagree about dates

Within a series the part number is reliable and the date is not. Solahkaran
Bhavana part 35 is 29 September in the audio list and 28 September on the
video; part 40 is 6 October against 5 October. Each disagreement invented a
second, video-less sitting — which is why that series showed 46 sittings when
he taught 43.

`fold_audio` moves the audio entry onto the video's date, keyed on text *and*
letter number *and* part, within a seven-day window. All three are needed:
every letter has its own Part 2, so `Patrank 548 Part 2` and `Patrank 550 Part
2` are a week apart and quite different sittings.

### The day's sittings can end up crossed

On the days he taught more than once, the audio list and the video titles name
the same sittings in different orders. Everything else pairs them by position,
so on 14 January 2000 the `Dravyadrushti Prakash 17` row was stapled to the
`Drashti ke Nidhan 405` video, and the page said one text and cited another.
Tejas found it by reading the page.

The two catalogues disagree about almost everything — spelling, which text,
sometimes the date — but they agree about **the number of the letter**.
`align_by_number` tries every arrangement of a day and keeps the one where the
most numbers agree, on two conditions: it must beat the current pairing
outright, and it must be the only arrangement that does.

Both conditions earn their keep. Four days across the archive are re-filed by
it. A fifth, 19 May 2000, has an audio row reading `Srimad Rajchandra 172
Samaysar Sloka 19`, which cites both of that day's videos; two arrangements
score equally, so the merge reports the day and changes nothing.

Order is re-filed as well as text. On 8 April 2000 all four rows were already
under the right texts — three Adhyatma Ganga bols listed in an order the
videos did not share, which is enough to put every one of them on the wrong
page.

### Duplicate recordings

The same sitting can be published more than once: he has been restoring the
old tapes, and a restored re-upload sounds and looks better than the original.
12 July 2002 is on the channel twice over — Patrank 751 parts 1 and 2 uploaded
in 2017 and again in 2025.

The merge keeps the newest as the sitting's video and marks the earlier ones
`superseded_by` rather than deleting them, so the page still offers them and
no link that was ever published stops resolving. **22 uploads are currently
superseded.**

A second case has nothing to do with recency: a sitting published both whole
and cut into `(segment 1)` + `(segment 2)`, all on the same day. Where the
segments add up to the length of the whole — 340s + 2501s against 2841s on 27
March 2002 — the whole is the sitting and the pieces become alternates. If the
durations do not add up, nothing is folded, because then they really are
different recordings.

## Not done yet

- Internet Archive identifiers (the `data-archive` slot is empty)
- Romanized search text is generated but not yet surfaced
- English renderings exist for 4 of 112 aphorisms
- 4 channel videos are unlinked: they have no date in the title, or name no
  recognised text
- 17 more are re-uploads already linked under the id the video sheet recorded

## A text is not one long list

Shrimad Rajchandra's Vachanamrut is 352 sittings. As a single table that is
unusable — nobody scrolls 352 rows looking for a letter. He did not teach it as
one list either: he took a letter and stayed with it for six or twenty
sittings, then moved on. Those runs are the natural divisions, and the archive
already knows them from the reference numbers, so each text page is broken into
them — 77 runs for that text, each with its own heading and count.

The index at the top is **ordered by number while the page stays in the order
he taught**, because someone looking for a letter knows its number, not its
date. He returned to the same letter years apart — Patrank 108 appears four
times — so where a number repeats the years are shown to tell them apart.

The heading says only the letter. On a page titled *Shrimad Rajchandra
Vachanamrut* a heading reading "Patrank 108, Shrimad Rajchandra Vachanamrut" is
noise; and where the source records only a bare number, the word is supplied
from the text — 236 in the Vachanamrut is a patrank, in Samaysar a gatha.

Sittings belonging to no run are gathered at the end rather than given a
heading each. Tatva Charcha is 77 separate discussions, not 77 runs of one.

## What a reader can actually get

Each sitting is one of three things, and the middle one is the reason to say
so: the audio list records 1,229 recordings, and most have never been put
online. Those sittings are not lost — the tape exists — but there is nothing
to play, and a reader deserves to know which is which before clicking.

- **Published** — on YouTube, watchable here
- **Recorded, not published** — listed in the audio catalogue, not online
- **No recording** — known from the catalogues, nothing recorded or listed

Shown as a marked dot on every text listing, with a tally at the top of each,
and spelled out in a sentence on the discourse page itself.

## Images

`python3 -m avlokan_site.fetch_images` copies the scanned book covers and the
photographs from avlokan.org — his own site — into `avlokan/images/`, and the
build copies them into `site/assets/covers/`. Nothing is hotlinked: an image
served from someone else's CDN is a dependency on a subscription staying paid,
and this archive is meant to outlive that.

It also brings down the fourteen photographs from the old site's Gallery,
which become `/photographs.html`. They arrive named `64.jpeg` and `31 2.jpeg`,
so there is nothing to caption them with; they are published unlabelled,
because a picture of him teaching is worth more than a caption and someone who
was there can write one later. They are stored at 1600px — they were web
copies to begin with, and 20 MB of them in a repository this size is not.

Fourteen texts have their own cover. The rest fall back to a plain hrim on
grey, so every card in the index grid is the same size. Note that the alt text
on the source site reads "Shrimad Rajchandra Vachanamrut Cover page" on *every*
image — an unedited template — so the covers are mapped by filename, not by
what the page claims they are.

## The audio catalogue was read off a scan

`python3 -m avlokan_site.clean_audio [--write]` repairs what the scan got
wrong and syncs the result into the master index, keeping a backup of both.

The ordinary damage is `l` for `i` and `t` for `l` — "Soiah Karan Bhavna",
"Talva Charcha", "Adhyalma Ganga". The damaging kind is Cyrillic: the reader
put `А` and `М` where the Latin letters are drawn identically. **Eight entries
carry their date inside the subject where the date column is empty, and
because `11-Аpr-1999` begins with a Cyrillic А, nothing recognised it as a
date — those eight sittings were missing from the archive entirely.**

Two rules the first version got wrong, both destructive:

- **Asterisks are his, not the scan's.** `***M.imp` is his own emphasis and
  how many he wrote carries meaning. Stripping leading punctuation took them
  off 180 entries.
- **A leading number is only a row number when it is *that row's* number.**
  Stripping any leading digits ate the day out of `12 Sep-1999 Srimad
  Rajchandra 449`.

One entry, #352, was too mangled for any rule to reach and is corrected by
hand with the reasoning beside it.

## His emphasis marks were being printed as places

Keeping the asterisks was right, and then nothing read them. The written list
has no column for emphasis, so the mark went into whichever column was free
on the row he was writing: `place` on 82 rows, `remarks` on 121, and both on
none. `build.py` renders `place` as the location, so 68 discourse pages said

    25 September 2002 · Gatha 4 · **M.Imp Bhavarth · 46 minutes

as though `**M.Imp Bhavarth` were somewhere he had been. The other 121 marks
were in `remarks`, which nothing in the generator looked at at all.

`python3 -m avlokan_site.emphasis` prints every mark in the catalogue and how
it is read. `emphasis.split` takes the mark out of a column and hands back
whatever else that column held, for `readings` to make sense of. 200 of the
1,335 pages carry a mark, and they are gathered at `/marked.html`, linked
from the masthead as **His marks**.

What the parser has to survive:

- **The strength is the longest run of asterisks, not the total.** He wrote
  the mark twice on some rows — `*Imp *Imp`, `**M.Imp ***`. Summing them
  would promote a sitting he never promoted. One to six asterisks are in use,
  and `M.Imp` and `V.Imp` alongside plain `Imp`.
- **What follows the mark belongs to the mark.** `Khas`, `Bhavarth`, `Mool
  Sadhan` say what it was he wanted remembered. A residue that is a name the
  catalogue uses as a place is returned as a place instead — no row needs
  that today, and `*Imp Bangalore` would lose Bangalore without it.
- **Scan damage in front of the mark is not an asterisk.** `"Imp` and `#Imp`
  were almost certainly starred once, but nobody can say how many, so they
  come through as a mark with no count rather than an invented strength.
  Nine rows read that way, and the page says so instead of implying a weak
  mark.
- **An invented sitting carries no mark.** `attach_jobs` builds a page for a
  recording no catalogue lists by copying its sibling, and the mark has to be
  cleared along with the audio row it was read from.

## And so was everything else in those columns

Taking the marks out left 317 readings across `place` and `remarks`, and they
were not all places either. The written list has no column for the subject of
a sitting, so its two free columns carry whatever he wanted recorded about
one: where he taught, what day it was, what language he taught in, where in
the text he had reached, and what it was about. Everything in `place` printed
as the location, and `remarks` printed nowhere at all.

    22 July 1999 · Adhikar, 22 · Nidra Tyag        giving up sleep, not a town
    28 July 1999 · Guru Purnima                    a festival
     8 April 2001 · Bol 10                         a passage number
     8 March 1996 · M.imp Gujrati                  the language — never shown

`python3 -m avlokan_site.readings` prints every value and how it reads.

| | place | remarks |
| --- | --- | --- |
| a town | 103 | — |
| the day | 11 | 16 |
| the language | — | 2 |
| who it was for | — | 3 |
| a citation | 3 | — |
| the subject | 93 | 77 |
| a word on one of his marks | 3 | — |
| a note nobody has placed | — | 6 |

One file for both columns, because the vocabulary really is shared: seven
values appear in each, and every kind but `place` turns up in either. 29 of
the readings sit behind one of his marks — `**Paryushanparva` is the festival
*and* two asterisks — and those are read too, even though what a mark
qualifies stays printed with the mark.

**There is no rule, and this is the point.** Unlike the marks, which have a
syntax, these cannot be read off the string — every signal tried fails on
real rows:

| signal | place it fits | topic it fits just as well |
| --- | --- | --- |
| appears on three or more days | Taranga, Ponnur | Dhyan ka Vishay |
| appears exactly once | Matunga, Mardedpally | 70 others |
| labels every sitting of its days | Ponnur, Dadar | Nidra Tyag, Bhakti |
| turns up in the subject column | none | Tatva Charcha |

So the readings are made by hand, in `avlokan/column_readings.json`, with the
evidence beside every call that needed any — `Chinchani Yatra` in ten video
titles for `Cinchani`, `Guruvinay Kulpakji` for `Kulpak`, a subject column
reading `Krupaludev Janmajayanti` on the day the place column says `Dev
Diwali`, `Kshamavani Din` on the day the remarks column says
`Michamidukadam`. Where a date is claimed for a festival it was checked:
Paryushan really does run from 23 August 2001, and Guru Purnima 2002 really
is 24 July.

Two could not be settled from the catalogue at all. `Svachand` and
`JambuDeep` look exactly like the place names around them, and both sit in
stretches that are otherwise all subjects — what decides them is knowing
what the words mean. स्वच्छंद is doing as one likes, acting on one's own
will instead of following the Guru; Jambudweep is the centre of the
madhyalok in Jain cosmology. Both are subjects. Neither is a journey.

What the code adds is the thing a hand-made list cannot do for itself: a
value the file has never been shown reads as `unread`, is printed by the
build, and is shown on its page as a plain note claiming to be nothing. The
list cannot rot quietly. A value that *has* been read and still cannot be
placed is `note`, which is silent — a warning that never goes quiet is a
warning nobody reads.

The check has to look behind the marks as well, and at first it did not: a
word that only ever appears after one — `Paryushanparva` does — never
reaches the readings path, so the file could have been missing a place
written `**Ponnur` and nothing would have said so.

On the page a word in front does the work, because the columns gave no clue
which was which: **at** Chinchani, **on** Nidra Tyag, **in** Gujarati, **for**
beginners. The day goes next to the date, which is what it qualifies; the
citation goes to the reference, where `reference_label` reads it last so a
catalogue that names the passage properly always wins.

Two of those words are a translation of his shorthand rather than a folding
of a spelling, and that is a higher bar. `Basic` on two sittings and
`Beginners` on one are the same mark — a sitting pitched at someone starting
out — so both print as `for beginners`; the second catalogue uses `Basic` the
same way, in `Avlokan Vidhi Basic`. Both recorded words still find their
sittings in search.

Two citations were deliberately left as subjects rather than routed there.
`Tika 3` would need a citation word the archive does not have, and `Sloka
139,140` would parse — as `Sloka 139`, dropping the 140, which is exactly
the loss `shown_reference` exists to refuse.

Everything read is in the search index, under the printed form *and* the
recorded one. `Svacchand` is printed and `Svachand` is what the list holds;
folding a word without keeping its recorded spelling searchable would make
it unreachable to the one reader most likely to type it.

## Things deliberately not in the archive

`avlokan/not_pravachan.json` lists videos on the channel that are not
discourses — a school annual-day performance, celebration footage. Most are
already hidden on YouTube; they reached the index through the Studio CSV, which
lists hidden videos. Keeping them named in a file means a future CSV import
cannot quietly resurrect them. Devotional singing is *not* on that list:
bhajans belong here, under Bhakti.

`avlokan/date_corrections.json` holds dates that are wrong at the source — a
title typed `2011` for a man who died in 2002, a folder named `30Mar202`. Each
one records what it was changed to and the evidence for it, because a corrected
date with no reasoning behind it is indistinguishable from a mistake.
