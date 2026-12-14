# W4 job — money smoke test (Sonnet agent)

Owner: nothing (read-only on all source). You write only under `nb3-studio\build\checks\`.
You may run even while W2 builds the page — you do not touch its files. Start your own
`node server.js` (port 4577) and kill it at the end. If the port is busy, report and stop.

Keys: server reads the root `.env` at `Claude Movies\.env` (`OPENROUTER_API_KEY`).
NEVER print, copy or echo any key value. Report key names only ("present").
Fallback on HTTP 401 from OpenRouter: search `Claude Movies\muse-thumb\` (and its
subfolders one level deep) for a file holding an OpenRouter key; if found, run the same
call from a tiny node script reading that file (again: never print it), and REPORT that
the .env key returned 401 so the root .env should be refreshed. Do not edit `.env`.
On HTTP 402 (insufficient credits): report verbatim and stop.

Doc every call as Ariel asked: for EACH call save the exact request and response as JSON
files (base64 blobs truncated, keys redacted), and put the summary + token/price count in
the report. Naming scheme below.

## Phase A1 — new image (text-to-image, model google/gemini-nano-banana-3, ~$0.04–0.08)
1. Start the server. `POST http://localhost:4577/api/quick` with exactly:
   `{"prompt":"A minimalist layered poster of a jazz festival, bold geometric
   saxophone silhouette, title PARIS JAZZ 2026","aspect":"3:4","imageDataURL":null}`
2. Expect 200 with `{"png":"data:image/png;base64,…","cost":X}`. Record:
   http status, wall ms, `cost`, and any usage tokens the server returns/streams to the
   log. Decode the PNG to `build\checks\W4-A1-new.png`.
3. Read the PNG back and confirm it is a coherent poster (one judgment call allowed per
   pass/fail).
4. Save raw: `W4-A1-req.json` (request body as sent, minus nothing — no secrets in body;
   note that the key rides in the server-side header only), `W4-A1-res.json` (full
   response JSON with base64 replaced by `<base64, N chars>`), and read
   `build\logs\calls.jsonl` — confirm a log line exists for this call with usage + cost,
   and paste it (short) into your report.

## Phase A2 — edit (image + prompt, same route, ~$0.04–0.08)
1. `POST /api/quick` with the SAME fields plus the A1 image as
   `"imageDataURL":"data:image/png;base64,…"`, and prompt exactly:
   `"Change only the title text to BERLIN JAZZ 2026 and keep everything else identical"`
2. Record the same data; decode to `W4-A2-edit.png`; read it back — confirm the edit took
   and nothing else broke. Save `W4-A2-req.json`, `W4-A2-res.json` + the log line.

## Phase B — Gemini SVG layering (ONLY if GEMINI_API_KEY present in .env; still absent)
`POST /api/svg-make` `{"prompt":"A minimalist mid-century modern poster for a jazz
festival in Paris, bold geometric saxophone silhouette, color palette,
title 'PARIS JAZZ 2026'","size":"2K","aspect":"3:4","image":null}` — up to 330 s, ONE
attempt, save `W4-B-layered.svg` + `W4-B-preview.png`, list the SVG's top-level layers
(id/name + kind), record cost, wall time, tokens. Absent key → report "Phase B waiting
for key" and stop after Phase A.

## Budget
Exactly ONE attempt per phase, max $0.25 total. Any repeated failure = report and stop,
never retry against money rules.

## Report
`build\checks\W4.md` AND your reply: per phase — http, ms, tokens, cost, pass/fail, the
request/response structure verbatim (blobs truncated), fault lines verbatim.
Facts and the one allowed judgment per image; nothing else.
