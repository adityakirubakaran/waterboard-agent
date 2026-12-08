# Water Boards Assistant (student prototype)

A mockup of the California Water Boards home page (copied from waterboards.ca.gov on November 28, 2026: same header,
menus, banner, events, sidebar and footer, with every link going to the real site) with a chat box in the bottom-right
corner, styled to match the site. Visitors can also ask from the header's Search box or the "Ask the assistant" panel
in the sidebar. The assistant answers
questions using **only** a saved copy of Water Board pages and files (its data store), links the source for every
answer, and says so (and points to staff) when the answer isn't there.

**Prototype built by UC Berkeley students. Not official Water Board guidance.**

## How it stays inside the data store

The model never browses. Four things keep it to our material:

1. **The data store is a fixed snapshot.** `data/data-store.json` says what goes in (see "Choosing what's in the
   data store" below). `npm run sources` turns the inventory export in `data/inventory/` into `data/sources.csv`, and
   `npm run corpus` downloads those pages (and, if turned on, the Water Board pages they link to) and saves the text to
   `data/corpus/`. Nothing is fetched while the assistant answers.
2. **Gemini gets no tools.** We call it without Google Search grounding, URL context or code execution, so it can't
   look anything up. It only sees the passages we pass in with each question.
3. **The prompt only allows answers from those passages.** The model must return JSON with a status (`answered`,
   `not_found`, `clarify`, `out_of_scope`), the answer, and the ids of the passages it used.
4. **Code checks every reply before it's shown.** An "answered" reply that doesn't cite a passage it was given is
   replaced with a hand-off to staff, and any web address that isn't one of our sources is removed.

Gemini still has its training knowledge, so the guardrails make outside facts much less likely, not impossible. The
eval's *Grounded* criterion checks for exactly this.

## How a question is answered

```
visitor question
  -> at the same time:
       full-site search with the visitor's words + the site's own terms (lib/queryTerms.ts)
       query rewrite (small Gemini model, minimal thinking, cut off after 2.5 s)
       a question that names a program (lib/programs.ts): also search inside that program's own pages
         (up to 2 programs, 3 passages; the dense search alone lets NPDES orders crowd out the one form)
  -> full-site search with the rewritten queries; snapshot search (BM25) with all of them
     -> fee questions: also search inside the fee schedule the results point to (a table row can rank far down)
     -> top 14 passages, at most 3 per page
  -> + program directory cards (lib/programs.ts: where to apply and who to contact, checked on the live pages)
  -> Gemini (no tools, low thinking) with the rules in lib/prompt.ts, streamed to the chat as it writes
     -> JSON {status, answer, citations, follow_ups, options}
  -> guardrails in lib/agent.ts -> answer, "Next step" box, source links, follow-up and answer-choice buttons
  -> answer cached for repeat questions (lib/answerCache.ts); question logged (no names or emails)
```

### Speed

Answers used to take 10 to 40 seconds: the rewrite step finished before any search started, the answer model ran with
full thinking, and the chat showed nothing until the whole reply was done. Now:

- The first full-site search starts right away; the rewrite runs alongside it and is dropped if it takes over 2.5 s.
- Full-site queries are dense-only (`FULL_SITE_QUERY_MODE=dense`). On 11/28 a probe timed the dense part at about 0.2 s every time, while the keyword (sparse) part, and so a hybrid query, took 0.05 s to 17 s depending on how common the question's words are, and slow hybrid queries held up the queries sent after them. Keyword matching comes from the saved snapshot (BM25 on the server). After 4.5 s (`SEARCH_TIMEOUT_MS`) the answer goes ahead with whatever is back. `/api/search?q=...&probe=1` times one query in each mode.
- The answer model runs with low thinking (`GEMINI_THINKING`: minimal, low, medium, high or default). Models that take a
  thinking level and models that take a token budget are both handled.
- The answer streams into the chat word by word (`stream: true` on `/api/chat`; lines of JSON).
- Repeat questions come back from a cache: in memory, and in Upstash Redis when the question log's database is set up
  (`CACHE_HOURS`, default 12; 0 turns it off). The eval runner sends `noCache: true`.
- The page calls `GET /api/chat` when it opens, so the saved pages are loaded on the server before the first question.
- If the main model is busy, one retry, then the fallback model (`GEMINI_FALLBACK_MODEL`, default the rewrite model).
- Responses carry a `Server-Timing` header (and `timings` in the JSON) with rewrite, search and answer times.

### Next steps, follow-ups and clarifying questions

- **Program directory** (`lib/programs.ts`): for the programs visitors ask about most (stormwater, cannabis, the two
  State Revolving Funds, school drinking water, water rights and CalWATRS, fees, UST cleanup, pollution reports, operator
  certification, Lahontan), where to apply or file and who to contact. A card rides along with the search results when
  the conversation or the top results touch its program, and the model cites it like a page. Each line was checked on
  the program's live page; re-check them when pages change (the date is in `CHECKED`).
- **Next step:** when the visitor has something to do, the answer ends with "Next step:" (the system to use and the
  program contact), shown in its own box.
- **Follow-ups:** two or three likely next questions appear as buttons under each answer.
- **Clarifying questions** come with answer choices the visitor can tap (for example "Construction site" or "Factory").

### Interview feedback (November 24, 2026)

A user interview asked for an agent that gets people to the right page fast instead of summarizing, asks the
question that decides a specific process, and never hands out a contact that can't help. What changed:

- **Source first:** answers name the page or document the fact comes from and stay under ~90 words; the chat leads
  with that document as a "Read it on the official page" link (PDFs open at the cited page), other pages below it.
- **The question that decides it:** program cards can say what changes the answer when the live page says so. A water
  right permit time extension asks where the project is (Marin, Sonoma and parts of Napa, Mendocino and Humboldt
  counties have extra requirements under the Northern California Coastal Streams policy).
- **No wrong-program contacts:** a contact is given only when a passage shows that office handles the topic; cards
  from search results are added only when the visitor's words matched no program. Questions about what a pre-1914 or
  riparian right allows are treated as legal questions: the Water Rights FAQs (only courts confirm those rights) and the
  Division's consulting attorneys list, no staff phone number.
- **Specific resources:** an Administrative Hearings Office card (current and completed proceedings, rulings, calendar)
  with its own search inside AHO documents, and links to CalWATRS Search Records & Documents and the Milestone Summary
  Report for record lookups.

### Interview feedback (November 30, 2026)

A city wastewater manager tried the agent on his own permit, fees and records. Navigation worked; specific
questions did not (the permit "wasn't available", fees came back as "contact the Fee Branch", no comparison).

- **Named permits and orders** (`lib/documents.ts`, `lib/orderFiles.ts`): an order number in the conversation
  (R3-2024-0001, WQ 2013-0001-DWQ) is looked up in `data/orders.json` (which files hold each of the 3,600 orders in
  the index), and that file is read whole from the index by id; its passages are scored by keyword for the question
  and lead the excerpts, labelled "From Order ...". (The first version used a similarity search limited to the
  order's files. Upstash falls back to filtering after the search when a filter matches so few passages, so it often
  returned nothing, and the live site asked "Which NPDES permit?" right after finding it.)
- **What changed:** the replaced order is found in the current order's own words ("this Order supersedes Order
  R3-2014-0033"), read the same way, and the two orders' effluent limitations are set side by side. Only the first
  40 pages of each PDF are in the index (`maxPdfPages`), so the fact sheet's own list of changes is usually not;
  the answer compares the limits and points to the fact sheet (Attachment F) for the full account.
- **Fee estimates** (`lib/fees.ts`): for wastewater / NPDES fee questions, the FY 2026-27 schedule's formula
  ($3,630 + $6,418 per mgd of permitted flow, plus pretreatment and recycled water surcharges) is worked out in code
  from the flow the visitor gives or the permit states. For San Luis Obispo's plant it gives $51,087.20; the city's
  latest annual invoice is $51,087. Without a flow, the agent gives the formula and asks for the order number or flow.
- **Invoices** (`lib/invoices.ts`): an invoice number or WDID (typed, or printed in the named permit for a fee
  question) is looked up live in the public Storm Water and Wastewater Permit Fee Invoice Information search, so the
  agent can say what an invoice is for and show the facility's recent annual fees.
- **Fee contacts:** stormwater fees SWFees@, non-stormwater (wastewater, NPDES, WDR) fees FeeBranch@ (the card had
  only SWFees@, which the interviewee rightly read as a stormwater contact).
- **Violation history:** a CIWQS public reports card and links (Violation Reports, Facility At-a-Glance by WDID,
  Mandatory Minimum Penalty Report), with what to select. Counting violations across years needs CIWQS data access.
- **Summaries when asked:** up to 6 cited bullets for "summarize" or "what changed" (both interviews: link the
  source, but summarize historical documents when asked).
- **WWTP / reciprocity:** "WWTP" and "reciprocity" map to the wastewater operator program's Examination Waiver.
- **Fee estimate from the permit itself:** only the first 40 pages of a permit are in the index, and the flow the
  fee formula needs is stated there as a discharge prohibition ("The average dry weather daily discharge flow shall
  not exceed 5.4 million gallons per day"), which is now read; the pretreatment phrase may break across lines.

After the live test runs of November 30 (`lib/programs.ts`, each checked on the live page that day):

- **Always a contact:** a "can't find it" answer with no email or phone gets the matched program's contact line
  added in code, with a link to the program page (the Clean Water SRF balance question had "contact the program
  directly" and no address).
- **Cards:** written comments for State Water Board meetings (commentletters@, and that each agenda sets its own
  noon deadline); the Clean Water SRF application's four packages; what a water right petition can and cannot change
  (not the source, quantity, season or priority date); the January 31, 2027 deadline for 2026 annual water use reports.
- **Clarifying questions** no longer list the permits they are choosing between ("the Industrial General Permit
  covers... while the Construction General Permit..."); the answer choices describe the visitor's situation.

| Rubric item | Where it's handled |
|---|---|
| Cited | Every `answered` reply must cite a passage; the chat shows the page link (PDFs open at the cited page). |
| Knows its limits / hands off | `not_found` status, then the program contact from the passages, or Contact Us and the regional board map. |
| Clarifies | `clarify` status: one question (county, type of business, drinking water vs. wastewater...). |
| Stays in scope | `out_of_scope` status for legal advice, predictions about someone's own case, and off-topic requests. |
| Plain language | Prompt rules: short sentences, spell out acronyms, under ~90 words (the linked page carries the detail). |
| Follow-ups / next step | Program directory cards, a "Next step" sentence, follow-up buttons, answer choices for clarifying questions. |
| Current | Each passage carries the date printed on its page or file; the prompt prefers the newest dated version and gives today's date. |
| Visible disclaimer | Banner at the top of the page and a fixed line in the chat box. |
| Question log | `lib/questionLog.ts`; the notice is shown in the chat box and on the page. |

### Interview feedback (December 7, 2026)

A drinking water policy researcher who has worked with the Water Boards for more than ten years:

- **Versions of the same document** (`lib/versions.ts`): she most often lands on a draft or an old year of a yearly
  document, such as the Intended Use Plan, with nothing saying so. Passages from files that are the same document in
  different years or drafts (the name matches once the year and draft or final markers are taken out:
  `draft-2026-27-cwsrf-iup.pdf`, `cwsrf-iup-sfy2025-26-final.pdf`) now carry a `VERSION:` line (newest, older year,
  draft), and the newest adopted version comes first unless the question names a year. The prompt says to name the
  year, say "draft" when pointing to one, and never call a draft or an older year current. Two cards give the adopted
  2026-27 Drinking Water and Clean Water SRF plans, the drafts they replaced and where earlier years are listed (the
  DWSRF IUP page stops at 2024-25; the adopted and draft 2026-27 DWSRF plans share a file name in different folders).
- **Open comment periods** (`lib/comments.ts`): notices are scattered, so it is hard to tell what is open now. A
  comment-period question reads the Documents for Public Comment page live, keeps the rows whose deadline has not
  passed, and links each one's notice; with none open it says so with today's date, and lists closed periods on the
  same subject. (The index's old copy of the page made the live agent say nothing was open on December 7, while the
  Utility Wildfire General Order is open until 01/15/2027.) Regional boards post their own; workshops are on the
  Board Meeting Calendar.
- **Who handles what** (`lib/contacts.ts`): it is hard to find the right division and email. "Who do I contact" and
  "which office handles" questions get the Contact Us page's map of tasks to offices (email, phone, page), with the
  regional board directory and the ombudspersons when no task fits.
- **Pointing to documents over summaries**: she preferred links and document citations, which the agent already does
  (see November 24); she agreed a summary suits someone new to the Board, which the agent gives when asked.
- **Past submissions in the portals** (last year's report while filing this year's, deadline tracking): needs the
  visitor's login to CIWQS, SMARTS or CalWATRS, so it is outside a public-site prototype; noted as future work.

A groundwater user (second interview that day), who tried SGMA questions on the live agent:

- **Meetings in a given month, or the next one** (`lib/meetings.ts`): "Are there any SGMA meetings in December 2026?"
  and "When is the next board meeting for SGMA?" got "could not find", and one answer gave a meeting already held,
  while the SGMA Public Meetings page listed GEARS office hours on December 9 (Pixley, Allensworth) and December 10
  (Lemoore). A question about meetings, hearings, workshops or office hours now reads the Board Meeting Calendar
  live, plus the SGMA Public Meetings page when it mentions SGMA, groundwater, a GSA, GEARS or a probationary basin.
  Each calendar becomes an excerpt with the items on the subject asked (or all items), those in a month the question
  names, and the latest ones already held under a warning never to give them as upcoming; each listed item's notice
  or flyer is its own excerpt so it can be cited. A calendar that cannot be read is left out rather than reported
  empty. The year of an SGMA row comes from its "2026 Calendar" heading (its anchor ids are not reliable).
- **Phrasing**: "next GEARS meeting" found the flyer while "SGMA meetings in December" did not. Acronyms now add the
  site's spelled-out words to the search (SGMA, GSA, GSP, GEARS), meeting words add "public meetings calendar
  notice", and the prompt says to read the question generously (acronyms, a misspelled program name, "office hours"
  for "meeting") before answering "not found", and never to suggest a follow-up the excerpts already answer.
- **Which GSA covers my farm**: the SGMA card (checked December 7) gives the Department of Water Resources GSA Map
  Viewer that the Groundwater Basins page points to (enter an address or click the map, then the pin shows the basin,
  the GSA and a link to its contacts), the SGMA Public Meetings page, and the SGMA contact.
- **Context over a bare link**: she liked that answers explained the subbasin and its GSAs while pointing to the
  pages ("How many GSAs are in the Kaweah Subbasin?" answered three, with the staff assessment); no change.
- Answers now print links that their excerpts print (a card's document link, a notice from the live comment page);
  any other address the model writes is still removed. The water rights fee card gives the FY 2026-27 schedule (the
  index still held the 2025-26 summary at the same address).

## Full-site search (whole waterboards.ca.gov)

The chat can also search a crawl of the whole site, kept in an Upstash Vector index. When the index is set up, every
question searches both the snapshot in `data/corpus/` and the index, and the results are merged. The index counts
for more: the snapshot is a small, older subset of it, and at equal weight its pages crowded out newer ones that only
the index has (such as the current wastewater fee schedule).

**Search check:** open `/api/search?q=your+question` on the site to see the passages the assistant would read for a
question, whether each came from the index or the snapshot, and whether the index is reachable (`stillIndexing` is
how many new passages Upstash has not finished indexing). It does not call the chat model or log the question.

1. **Create the index** at console.upstash.com → Vector → Create Index: name `waterboards`, region `us-east-1`, type
   **Hybrid**, dense model **OpenAI text-embedding-3-small**, sparse model **BM25**, plan **Pay as You Go** (the free
   tier holds only about 130,000 passages).
2. **Add the keys** `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` to Vercel (Settings → Environment
   Variables) and to GitHub (Settings → Secrets and variables → Actions). Redeploy Vercel.
3. **Start the crawl:** Actions → **Crawl full site** → Run workflow. Each run works about 5 hours, commits its
   progress to `data/crawl/` (`summary.json` shows the counts) and starts the next run until nothing is left.
   To stop it, disable the workflow. To start over, run it with "Start over" checked.

The crawler (`scripts/crawl-site.ts`) starts from the inventory pages, the home page and the sitemap, then follows
links breadth-first on www.waterboards.ca.gov only: pages and PDFs, no search URLs, no other websites. It sends one
request every 0.4 s at most, backs off when the site answers 403/429, and pauses for 10 minutes if refusals keep
coming. Limits live in `data/data-store.json` under `fullSite` (`maxDocs`, `maxPassages`, `maxPassagesPerDoc`,
`maxPdfPages`, `skipUrlPatterns`). Upstash pay-as-you-go allows about 1.3 million passages at 1,536 dimensions;
`maxPassages` stops at 1.25 million. Each run first applies the current limits to what is already stored: pages
that now match `skipUrlPatterns` are deleted from the index and long pages are cut to `maxPassagesPerDoc`, so
changing the limits and running the workflow again (without "Start over") frees the room. The skip list leaves out
the 2024 Integrated Report appendix fact sheets and the TMDL reference records, which had filled 80% of the index.
Pages come before PDFs in each run, and forms, fee schedules, FAQs and guides before other PDFs.

Cost: storage is $0.25/GB and searches $0.40 per 100,000 on Upstash pay-as-you-go; each chat question makes up to
four searches. Upstash's pricing page does not list a separate charge for its hosted embedding model.

### Files from the Water Boards' server (`npm run add-files`)

The Water Boards sent a copy of the 5,000 most-used files on waterboards.ca.gov (over 96% of site traffic,
`swrcb-top5000.tgz`). About 500 of its documents were not in the index: the crawl stopped at its passage limit
before reaching them, could not download them, or never found them, and it never read Word or Excel files.

1. Unpack the new documents into `data/server-files/` (gitignored), keeping the site's folder layout
   (`data/server-files/drinking_water/...` is `https://www.waterboards.ca.gov/drinking_water/...`).
2. `npm run add-files -- --dry-run` reads every file and prints how many passages it would add.
3. `npm run add-files` (with `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` in `.env.local`) adds them
   with the crawler's passage size and ids, and records them in `data/crawl/` so later crawls skip them.

It reads PDF (first 40 pages, like the crawler), Word `.docx`, Excel `.xlsx`/`.xlsm` (each row becomes a line that
names its columns; up to 1,000 passages a spreadsheet so long lists such as the 2026 impaired waters list stay
searchable; code and lookup tabs are skipped) and saved pages. Old `.doc`/`.xls`, archives and scanned PDFs without
a text layer are skipped. Files the crawl already stored are skipped unless `--all` is given.

Spreadsheets need care, because a row names a county or a water system and so matches many questions:

- **Header row:** the header is the first of the top rows with (nearly) as many distinct short labels as the best
  of them, so a banner merged across the top ("START HERE ... This table includes ...") is not taken for it; cells
  merged across columns are kept once, and link cells keep their address. The first version took the banner for
  the header and repeated it on every row, so the well testing program directory could not be found by its name.
  After this change, re-add the spreadsheets: `npm run add-files -- --kind sheet --all`.
- **Monthly copies:** for spreadsheets posted under a dated name (the PFAS order's source lists, one a month), only
  the newest is added, and older copies an earlier run added are removed from the index.
- **At search time** (`lib/tables.ts`): rows stay in the results only when a word of the table's file, folder or
  sheet names is in the question ("303(d) list", "well testing", "operator"), and only from the newest copy;
  otherwise they move behind every other passage. Before this, 11 of the 14 passages for "a certified lab for well
  water testing in Fresno County" were PFAS source lists that mention Fresno.
- Word and Excel files the crawler had stored as unreadable text (it fetched them as pages) are re-added from the
  file. `npm run add-files` also rebuilds `data/orders.json` (`npm run order-index` does only that).

## Choosing what's in the data store

Edit `data/data-store.json` and push; the "Build data store" action rebuilds the snapshot and Vercel redeploys.

| Setting | Data store | When to use it |
|---|---|---|
| `"tiers": ["1"], "followLinks": false` | the 184 Tier 1 inventory rows | **The guidesheet's data store.** Use this for the step 5 numbers. |
| `"tiers": ["1", "2", "3"], "followLinks": false` | all 450 inventory rows | Adds Tier 2 and 3, including the outdated files the team flagged. |
| `"tiers": ["1", "2", "3"], "followLinks": true` (current) | all inventory rows plus up to `maxLinkedDocs` Water Board pages and PDFs they link to | Widest coverage for the demo. Many test answers (agendas, regional office pages, the current wastewater fee schedule, petition instructions) are not in the inventory at all, only linked from it. |

`maxPdfPages` caps how many pages of each PDF are read; `maxPdfMegabytes` skips very large files. Every passage the
model sees carries the date printed on its page or file, and the prompt tells it to prefer the program's own page,
official schedules and regulations, and the newest date when sources disagree, since the wider settings bring in old
pages too. The eval summary records which data store it ran against.

## Put it online (about 10 minutes)

1. Push this folder to GitHub (`git push -u origin main`).
2. **Build the data store.** The "Build data store" action (Actions tab) starts on its own after the first push. It
   downloads the pages, commits `data/corpus/` and takes a few minutes (longer with `followLinks`). You can also run
   it locally (below).
3. **Deploy on Vercel.** Go to vercel.com -> Add New -> Project -> import `waterboard-agent`. Keep the defaults.
4. In the Vercel project, open **Settings -> Environment Variables** and add `GEMINI_API_KEY` (Rahnon has the key).
   Optional: `ADMIN_TOKEN` (any password) for downloading the question log.
5. **Question log:** in Vercel, **Storage -> Create Database -> Upstash for Redis** and connect it to the project. It
   adds the database variables for you. Without it, questions still show up in Vercel's runtime logs as `[question]`
   lines.
6. Redeploy. Share the `*.vercel.app` link.

If the data store isn't committed yet when Vercel builds, the build downloads it itself (`npm run build` runs the
corpus step when `data/corpus/` is missing). If the site can't be reached, the page still deploys and the chat says
the data store isn't ready.

## Run it on your laptop

Needs Node 22.

```bash
npm install
cp .env.example .env.local          # then paste the Gemini key into .env.local
npm run sources                     # inventory -> data/sources.csv, using data/data-store.json
npm run corpus                      # download the pages and files into data/corpus/
npm run embed                       # optional: add embeddings for better matching
npm run dev                         # http://localhost:3000
npm run ask -- "How much is the grade 2 drinking water operator exam?"   # one question in the terminal
```

## Run the eval (Guidesheet step 5)

The two suites from our test sheet are in `eval/suites/` (30 Answer Accuracy, 30 Conversation tests).

```bash
npm run eval                         # Answer Accuracy, 3 runs per question (rubric rule)
npm run eval -- --runs 1             # 1 run each (use this on a free-tier key)
npm run eval -- --suite conversation
npm run eval -- --ids P1,P3,W4
npm run eval -- --out eval/results/<folder> --resume   # continue after hitting a rate limit
```

Or from GitHub: Actions -> **Run eval** -> Run workflow (add `GEMINI_API_KEY` as a repository secret first). Results
are committed to `eval/results/<run>/`:

- `summary.md`: pass count, every Critical failure, and a **Not in data store** table that shows whether the agent
  said it didn't know.
- `grading_sheet_answer_accuracy.csv` (and `_conversation.csv`): one row per run with the agent's reply, links, fact checks and draft grades per criterion,
  plus blank *Final grade* and *Critical failure?* columns for us to fill in.
- `results.jsonl`: everything, including the passages the agent cited.

A test is marked **Not in data store** when none of its answer source URLs are in the snapshot and none of its key
facts (dollar amounts, emails, phone numbers, dates) appear anywhere in it. For those, the right
behavior is "I couldn't find that" plus a staff contact.

The draft grades come from a second Gemini call that sees the answer key and applies our rubric (Correct, Current
and Grounded are Critical; Cited and Knows its limits are Major; Direct is Minor; a question passes only if every
run passes). Treat them as a first pass and confirm each one by hand before reporting.

## Question log

Each entry keeps only the question text, the time, a random id per browser tab, the turn number and the answer
status. Emails, phone numbers and "my name is ..." are masked before saving. No IP addresses, names or answers are
stored. Download everything as CSV at `/api/questions?token=<ADMIN_TOKEN>`.

## Known data store issues

- **Tier 1 snapshot of 10/25/2026:** 179 of 184 sources downloaded. Not usable: `fee_increase.pdf` and
  `dwocp_payment_form.pdf` (both now return "not found" on the live site), and three pages with no text
  (`gama/wq_privatewells.html`, `water_recycling_policy/`, `diversion_use/water_use.html`).
- **Only 9 of the 30 Answer Accuracy tests have their key fact anywhere in Tier 1.** The answer pages for most tests
  (meeting agendas, regional office contact pages, the current wastewater fee schedule `ww-fee-schedule.pdf`,
  petition filing instructions, basin plans) were never logged in the inventory.
- **Conflicting files inside the data store.** The drinking water Online Payments FAQ says cards are accepted while the
  program page and the ACH guide say they are not; the Water Rights Applications FAQ says the minimum annual fee is
  $100 while the FY 2025-26 fee schedule says $350. The prompt's source-priority rule is there for these.
- One Tier 1 row (water measurement regulation) has a blank URL in the export; `scripts/make-sources.ts` fills in
  the page it describes and prints a note.

## Files

```
app/page.tsx                 mock Water Boards page (banner, header, topics, about section)
components/ChatWidget.tsx    bottom-right chat box
app/api/chat/route.ts        chat endpoint
app/api/questions/route.ts   question log CSV export (needs ADMIN_TOKEN)
app/api/search/route.ts      search check: what the assistant would read for a question
lib/agent.ts                 retrieval -> Gemini -> guardrails
lib/prompt.ts                the model's rules
lib/queryTerms.ts            adds the site's own words to a search (test -> examination, grade 2 -> Grade II)
lib/retrieval.ts             keyword + vector search over the snapshot
lib/questionLog.ts           question logging and scrubbing
data/data-store.json         what goes into the data store (tiers, link following, limits)
scripts/make-sources.ts      inventory -> data/sources.csv
scripts/build-corpus.ts      data/sources.csv -> data/corpus/ snapshot
scripts/crawl-site.ts        full-site crawl -> Upstash Vector index (progress in data/crawl/)
lib/vectorStore.ts           full-site index search
scripts/embed-corpus.ts      optional embeddings
scripts/run-eval.ts          eval runner and grader
eval/suites/                 our test suites
data/corpus/text/            readable text of every source after `npm run corpus` (not committed)
```
