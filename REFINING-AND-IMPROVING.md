# REFINING AND IMPROVING — what Dara corrected, and how to do it right next time

**Read this file after `MEMORY.md`, before you answer or build anything.**
It holds the times Dara did not like something and said how to do it better. Treat every entry as a rule from Dara. Before you
send an answer, a screen, a document or a file, run the *Check before you answer* list below.

## When to add an entry (do it in the same step, before you reply)
Add one whenever Dara:
- says he does not like something, or that it is too big, too complex, wrong, ugly, unclear or not what he meant;
- tells you to do it differently or gives a better way;
- corrects a name, a wording, a layout, a file, a flow or a decision.
Write it from his own words (quote the short phrase), say what you had done, and turn it into a rule plus a way to check it.
Do not wait to be asked. If the same kind of correction happens twice, the first entry was too weak: make it stricter.

## Entry format
`### YYYY-MM-DD · short title`
- **What I did:** …
- **What Dara said:** "…" (his words)
- **Rule for next time:** one clear sentence.
- **How to check:** a question you can answer yes or no before you send it.

Never write passwords, keys, the team code, prices or personal contact details here. If an entry stops being true, fix or delete it.
If it becomes a permanent project rule, move it into `CLAUDE.md` and leave a one-line pointer here.

---

## Check before you answer (built from the entries below; keep it short, add to it)
1. Is the answer **short**, only the main points, in plain words? Could Dara read it in under a minute?
2. Do I really need to ask? Before a phase, **show the artifact instead** unless it is very important. If I ask: the **multiple-choice question tool**, recommended option first.
3. Does it look **modern** (Gulsher-style: rounded, soft colour, soft shadows, Rudaw for Arabic) and **like a real, finished thing** (a real contract, a real app) and not like an AI draft or an "agent artifact"?
4. Is every name **clear**: says exactly what it is, no underscores in file names, no vague labels?
5. Did I do **only what was asked**, in the order asked, and wait where Dara said to wait? A question ("how would we…") gets an answer, **not a change**.
6. Did I **test it** (and clean up my test data) before saying it works?
7. Did I **update** `CLAUDE.md`, `MEMORY.md`, `PLAN.md` and this file?
8. Did I name the **model and effort** before starting, and tell Dara of any effect on the **mini form**?

## Entries (newest first)

### 2026-12-16 · Explainer pages: main point only
- **What I did:** made the Step 1 explainer with a story, three boxes, two annotated screenshots, "why it matters", ready words in two languages and more.
- **What Dara said:** "It is too much details and hard to understand. Can you make it just the main point and what that is and what we will do? And when we reach a phase that you have a question, please tell me so I can ask the client."
- **Then:** "you're doing too much words. I just want to see the screens of what will it happen."
- **Rule for next time:** a step page is the real screens in order with a 3-5 word caption each, then the client question if there is one. No paragraphs.
- **How to check:** can the whole page be read in 30 seconds without scrolling much?

### 2026-12-11 · Too long: give only the main points
- **What I did:** explained phase 17 and the phase 21 approval in long lists with background and options.
- **What Dara said:** "This is way too long. I told you to make it short and simple." · "This is a lot of long and confused text. Just tell me the main point that I should know"
- **Rule for next time:** reply in 3-6 short bullet lines (one idea each), then the four-line report; no background unless asked.
- **How to check:** can each line be read in one breath, and is there nothing he did not need to know?

### 2026-12-11 · Never let a test touch the mini form
- **What I did:** explained that phase 17 "may change tables the mini form uses".
- **What Dara said:** "No, I don't want in any way anything that we do right now to affect the mini phone, because the entire company stuff is running on the mini app right now."
- **Rule for next time:** new tables and read-only functions only; never alter what the mini form uses until Dara names the switch day.
- **How to check:** does the migration write to, alter or add a trigger on a mini-form table? If yes, stop and ask.

### 2026-12-10 · Say when a database change touches the mini form
- **What I did:** the phase 14 trigger made every new record "in review" with the server's time — for the mini form too — and I did not say so.
- **What Dara said:** "why did you change the mini app?" (he then chose to keep it).
- **Rule for next time:** the mini form is in daily use; before building, list any effect a database change has on it and let Dara choose.
- **How to check:** does my migration touch `installations`, `profiles`, `lookup_options`, the photo bucket or the sign-up trigger? If yes, did I tell Dara what changes for the mini form?

### 2026-12-09 · Name the model and the effort before starting, then wait
- **What I did:** started work on the wrong model without saying which one the task needed.
- **What Dara said:** "tell me first then i will say to start, becuase right now i di dnot chose the right agent" and "when saying wich agent please tell me the effort as well".
- **Rule for next time:** before any task say "Opus, high" or "Sonnet, medium" (rules in `CLAUDE.md` → *Which model*); if the session is on the other model, stop and wait for him to switch and say "start".
- **How to check:** did my first line name the model and effort, and is this session on it?

### 2026-12-09 · "How would we change it" means discuss, not change
- **What I did:** Dara asked how to cut token use; I went ahead and rewrote `CLAUDE.md` and moved its details into `docs/`.
- **What Dara said:** "I did not mean to change it. I meant to discuss how would we change it… So don't do any changes. Just tell me what to do".
- **Rule for next time:** when Dara asks "how would we…", "what do you think…" or "let's talk about it", only explain the options and wait. Change nothing (files, code, database, notes) until he clearly says to do it.
- **How to check:** did Dara say "do it", "build", "apply", "update" or similar? If not, I am only answering.

### 2026-12-05 · A "calm" redesign was reverted: keep the approved look
- **What I did:** after Dara said the board "looks ai generated, colors, bold fonts", I made v3 very plain (greys only, weights 400/500, small dots instead of badges, grey avatars).
- **What Dara said:** "Revert back to the design before this" → v2 (coloured column tops, count badges, gold avatars, bold titles) is kept.
- **Rule for next time:** don't strip the brand look (navy, gold, coloured status, Poppins weights) to fix a vague "looks AI generated"; change one thing at a time and ask with the question tool which part bothers him (colours, fonts, cards, controls) before redoing a whole screen.
- **How to check:** is my fix a full restyle answering a vague comment? Then ask which part first.

### 2026-12-05 · Work screens must look like a professional tool
- **What I did:** the daily board had three rows of controls (views, day, team chips) plus a summary line, cards that each looked different (some with a big dashed Assign button, some with progress), and the by-team view as big cards.
- **What Dara said:** "the design is not really profianlly organized".
- **Rule for next time:** follow the tools people know (Linear, Jira, Asana): **one control row** (day, filter as a dropdown, view switch, main action); **every card has the same structure** (code + priority on top, title, one muted meta line, the same footer); counts live in column headers, not in extra lines; overviews are **tables**, not big cards; a choice list is grouped under small headings; actions are small links, not big dashed buttons.
- **How to check:** how many rows of controls are above the content (more than one = redo)? Do all cards in a column line up the same? Is any number shown twice?

### 2026-12-04 · Phone lists: grouped and calm, not stacked cards and chips
- **What I did:** on the phone Lists page, stacked: big icon tabs, search, scrolling filter chips, a full-width add button, then one floating card per item with chips.
- **What Dara said:** "I don't like the phone design make it more organized".
- **Rule for next time:** on a phone, lists are **grouped**: a small section title, then one white card holding the rows (icon, name, one grey line of details, chevron), hidden items in their own group. Tabs are a compact segmented control (text + count, no icons). The add action is one small button in the header, not a full-width bar. No filter chips when sections can group the items instead. Edit sheets are a grey sheet with white cards per part.
- **How to check:** on the phone screen, is every row in a grouped card under a title, and is there only one control per line above the list?
- **Note:** a slimmer one-row phone header was tried after a comment and then withdrawn by Dara ("ignore that last edit"); keep the two-row header unless he asks again.

### 2026-12-04 · Don't add figure boxes nobody asked for
- **What I did:** put four big figure boxes (all accounts, active, switched off, roles in use) above the users list.
- **What Dara said:** "I DONT THINK WE NEED ALL OF THESE BOXES, A SMALL INDICATOR OF THE NUMBER OF USERS IS ENOUGH".
- **Rule for next time:** on working pages, show only the figure people need, as small as possible (a count pill beside the search). Big figure cards belong on dashboards (phases 28-29), not on lists.
- **How to check:** does this page open with a row of big number boxes? Remove them unless the page is a dashboard.

### 2026-12-04 · Every screen must be organized on a phone, not just fit
- **What I did:** built the My account page for the computer (three detail boxes side by side) and let the phone squeeze the same layout; the email was cut and the boxes were cramped.
- **What Dara said:** "THE MY ACCOUNT PAGE ON MOBILE IS NOT ORGANIZED OR RESPONSIVE".
- **Rule for next time:** design the phone layout of every screen on purpose: one column, centred headers where it helps, full-width rows, nothing cut off (long values like emails get their own full row), buttons full width. Screenshot every screen of an artifact at phone size before publishing, not only the main one.
- **How to check:** is any text cut with "…", any box squeezed, or any row in two columns on a 360-400 px screen? Then it is not done.

### 2026-12-01 · Make the look modern, like Gulsher; Arabic in Rudaw
- **What I did:** built the shell flat and sharp (2-3 px corners, thin borders, no colour on cards), copying the website's style, with IBM Plex Sans Arabic.
- **What Dara said:** "it is ok but the design looks old and not modern, and i dont like the arabic font, you can take notes from gulsher hr repo about design and arabic".
- **Rule for next time:** follow the modern look of `gulsher-hr`: rounded cards (18-22 px) and controls (10-14 px), pill chips, a soft colour wash and a coloured icon tile per card, soft shadows and a small lift on hover, a navy gradient sidebar with the person at the bottom, generous spacing. Keep the client's navy and gold. Arabic is **Rudaw** (Arabic letters only), English and numbers **Poppins**. Before calling a design done, compare it with Gulsher's dashboard and ask: would this look current next to it?
- **How to check:** are there sharp corners, plain grey boxes or IBM Plex Arabic anywhere? Then it is the old look.

### 2026-12-01 · Give header controls room and grouping
- **What I did:** put the language button, the user name and role, and the sign-out button side by side in the top bar with small gaps.
- **What Dara said:** "make this more organized, the items in the right looks crowded into each other".
- **Rule for next time:** in bars and toolbars, group controls by purpose with real space (16-24 px) and a thin divider between groups; use an icon-only button for secondary actions like sign out; keep the title alone on its side.
- **How to check:** at a glance, can you tell the groups apart without reading them?

### 2026-12-01 · Don't ask many questions before a phase; show the artifact
- **What I did:** asked four design questions (menu style, phone menu, app name, language) before showing anything for phase 1.
- **What Dara said:** "I don't want you to ask many questions before you make that. Like just build the face and show me an artifact and I will give you my notes in artifact. If there is something very important, then show me the questions."
- **Rule for next time:** start each phase by building its artifact with my best choices (the recommended ones); Dara corrects through comments. Ask before the artifact only when the answer changes what gets built in a way comments can't fix, or can't be undone (data, money, security, contract).
- **How to check:** would a comment on the artifact settle this just as well? Then don't ask; choose and show.

### 2026-12-01 · Ask questions with the multiple-choice tool
- **What I did:** wrote the questions and their numbered options as plain text in my reply.
- **What Dara said:** "The question, the style of the Claude Code questions, where there are multiple choices, and I choose one of them."
- **Rule for next time:** when I need a decision, use the multiple-choice question tool (AskUserQuestion): up to 4 questions per call, 2-4 options each, the recommended option first with "(Recommended)". Ask several related questions in one call. Only if Dara declines the tool and talks instead, use his message as the answer.
- **How to check:** am I about to type options in my reply? Use the tool instead.

### 2026-12-01 · Cut the work into many small phases, each approved before it is built
- **What I did:** proposed 4 big phases (foundation, planning and field, review and control room, tickets and stock), each holding a lot of building.
- **What Dara said:** "I don't want you to type phase one, and in phase one, it includes all the building and all the infrastructure of the system. And then in phase two, you just design. I don't want that. In that, the result would be really bad." He wants "a lot of phases if you need… a medium kind of step" each, and "before you build it, I want an artifact of the workflow or the design… so I can check it first, approve it, or do any edits I want, then you will build it."
- **Rule for next time:** plan the project as many small slices (one working feature each, medium size). For each slice: 1) ask any needed questions, 2) publish an artifact of its workflow/design, 3) wait for Dara's approval or edits, 4) build it, test it, 5) update the plan files. Never build a slice before its artifact is approved, and never put all the building in one phase and the design in another.
- **How to check:** is this phase small enough to review in one artifact? Did Dara approve its artifact? Is design and building of this slice in the same phase?

### 2026-12-01 · Rename files the way Dara names them
- **What I did:** gave the planning file the name "STEPS".
- **What Dara said:** "I think that this file should be named plan instead of steps. It will be better."
- **Rule for next time:** name a file by what it *is for* (the whole plan and architecture), not by one part of its content.
- **How to check:** does the name describe the whole file, and would a new agent guess what is inside from the name alone?

### 2026-11-30 · Choose the simpler path when Dara proposes one
- **What I did:** recommended a more careful sign-up (office approval) and a manual account setup.
- **What Dara said:** "how about i just let the team sign up", then "this link will only go to people that are working on the project".
- **Rule for next time:** when Dara proposes a simpler flow, say honestly the one real risk, offer the lightest safe version (here: a team code), and do that. Do not push the heavier option.
- **How to check:** is my recommendation the *simplest* option that is still safe for this project?

### 2026-11-30 · File names for the client
- **What I did:** named the contract PDF with underscores ("Software_Development_Agreement.pdf").
- **What Dara said:** "rename the pdf to something more suitable and no _".
- **Rule for next time:** files that go to the client get a plain, descriptive name in normal words with spaces ("Smart Meter System Development Agreement.pdf"), never underscores or technical words.
- **How to check:** would the client understand the file name at a glance, and does it contain `_`?

### 2026-11-30 · Names must be clear
- **What I did:** suggested names for the Supabase organization without saying what each was for.
- **What Dara said:** "i need a clearer name".
- **Rule for next time:** when naming something, give 3-4 options that say what it is and who it belongs to, and mark one as the recommendation.
- **How to check:** does each name tell what it is and whose it is?

### 2026-11-30 · Legal documents must look official, not AI-made
- **What I did:** first showed the contract in a plain app-like layout.
- **What Dara said:** "this looks ai generated make it like a real contract like an official one" and "make it a pdf style so it is easy to read".
- **Rule for next time:** anything the client signs or receives looks like a real official document: serif type, numbered articles and clauses, ruled tables, signature block, A4 pages. No cards, no colours, no app styling.
- **How to check:** would a lawyer's office print this without changing it?

### 2026-11-30 · Review things one point at a time
- **What I did:** showed many things at once.
- **What Dara said:** "we have to discuss each number one by one… if edits are complete i will say next and move to the next one".
- **Rule for next time:** when reviewing a list (contract articles, features), show **one item**, ask for edits, and **wait for "next"**. Never jump ahead. If Dara says "go back", go back.
- **How to check:** am I showing exactly one item and waiting?

### 2026-11-30 · Make client-facing things look like a real product
- **What I did:** built a clickable demo and workflow page that looked like an agent artifact and was too complex for the client.
- **What Dara said:** "too complex for the client… I want more visuals and workflows understand", "this is still looks like agent artifact. I want it to look like a real app UX UI".
- **Rule for next time:** for the client show a realistic product (real navigation, real screens, real data), simple and visual; hide process and jargon.
- **How to check:** could this be a screenshot of a real shipped app, and could the client follow it without help?

### 2026-11-30 · Keep answers short and simple
- **What I did:** gave long, detailed answers with many points.
- **What Dara said:** "your responses have been large and complex. I want you to only list the important points and in simple terms", "list only the main point", "keep your answers short and only list the main points".
- **Rule for next time:** answer with the main points only, in simple words, as a short list. Details only when Dara asks.
- **How to check:** can the whole answer be read in under a minute, and is every line a main point?

### 2026-11-30 · Questions in multiple choice
- **What I did:** asked open questions.
- **What Dara said:** "I want the style of question to be multiple choice… list four choices with the other choice and what you recommend."
- **Rule for next time:** when a decision is needed, ask it as 4 numbered options plus my recommendation (marked), and let Dara answer with the numbers. If Dara declines the question tool and just talks, treat his message as the answer; do not ask again.
- **How to check:** are there 4 numbered options and one marked recommendation?

### 2026-12-12 · "Don't send them to him" meant "hide the payments"
- **What I did:** read "encroachment records skip Omed's review" literally and left them out of his lists completely (and out of HEXING files).
- **What Dara said:** "what I meant is that the thing should still go to Omed, but the payment details would not appear to him, ask question before you do the change so i make sure you understood".
- **Rule for next time:** when a client asks to keep something from a person, ask whether they mean the whole record or only part of it before building.
- **How to check:** did I confirm what exactly is hidden, from whom, and what still flows on?

- 2026-12-17 · "this is too long to read, just show me the main points" → three bullets, then "give me an example" → examples only. Lead with the point; detail only when asked.

- 2026-12-22 · "This is too much output. Just list the main point, what you did and what should I do and what should happen now." → reports = 3 short lines only: did · you do · next.
