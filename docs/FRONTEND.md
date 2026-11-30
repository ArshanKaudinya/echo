# Frontend principles

These rules apply to every UI change in Echo. They sit on top of `CLAUDE.md` and the owner's code standards; where an older habit conflicts, these win. Changing a rule means recording the change in `docs/DECISIONS.md`.

**Who we build for:** a 9–16-year-old on a cheap Android phone over 3G/4G, and a teacher on a laptop. Every rule below follows from that.

## 1. Architecture

**Render on the server by default.**
- Pages and layouts are Server Components and never use `"use client"`.
- They read through `src/server/*` directly and run independent reads together with `Promise.all`.
- Slow parts go inside `<Suspense>` so the shell paints first.
- Data is read when the page is requested (`cacheComponents` stays off, see DECISIONS).

**Client code is small and sits at the edges.**
- `"use client"` goes only on the top file of an interactive piece (the player, a sheet, a dropdown, a form). Everything that file imports ships to the browser.
- Server-rendered content passes through client wrappers as `children`.
- Never move a whole screen to the client just to get one `onClick`.

**Props that cross to the client are a public interface.**
- Pass the fields a component needs, typed by a contract in `src/contracts`, never raw database rows.

**Writes.**
- `callApi` (`src/app/call-api.ts`) calls an API route inside `startTransition`, and then `router.refresh()` runs. This is the only way data changes; the e2e scripts call the same routes.
- Use `useOptimistic` when a tap must feel instant (votes, ticks).
- Don't use Server Actions, SWR or React Query, and don't fetch on the client for the first view.

**Where files go.**

| Kind | Location |
|---|---|
| Used by one route | Next to the route, e.g. `src/app/(student)/classes/[classId]/lectures/[lectureId]/notebook-transcript.tsx` |
| Shared across routes, knows the domain | `src/components/` |
| Generic building blocks, no domain | `src/components/ui/` (`button.tsx`, `dropdown.tsx`, `sheet.tsx`, `toast.tsx`, …) |
| Logic with no UI | A `.ts` file next to the code that uses it (e.g. `timeline.ts`), with a `.test.ts` beside it |
| Copy | `src/i18n/messages/<feature>.ts`, with `en` and `hi` |

**Header and navigation: what goes where.** Each thing has one home, the same on every screen of a role.
- One header: `AppHeader` (`src/components/app-header.tsx`) for both roles at every width. Never build a second header for a screen. Left to right it holds: "Echo" (home: `/classes` or `/teach`), the class switcher inside a class, the section tabs from `sm`, the class's main action, then the account menu.
- The switcher names the class with `classLabel` and keeps the current section when switching (`class-switch-href.ts`, `class-section-href.ts`). Its last option is "Join a class" or "+ New class".
- **One way to name a class:** `classLabel({ name, subject })` from `src/app/_shared/class-label.ts` ("Science · Class 7-B", or the name alone). Never format a class name inline. A dropdown trigger truncates it; its options show it in full.
- **The header names the class, so the page never repeats it.** List-and-detail screens (a class page, a lecture page) start with their content and give the class name only as an `sr-only` `<h1>`. Single-column pages (home, Settings, My doubts, Record) have a visible title naming the page, not the class.
- Tabs are places, not actions. Students have two places in a class (Lectures, My doubts): top tabs from `sm`, the same two in the bottom nav on phones. Teachers have one place (Lectures), so no tabs and no bottom nav; their main action, **Record a lecture**, is a button in the header on every class screen except the recorder itself (icon-only on phones).
- **One thing per view: split a crowded column with in-page tabs, not stacked sections.** `Tabs` (`src/components/ui/tabs.tsx`, an ARIA tablist with arrows, Home and End) switches views inside one place; `TopTabs` links between places. A tab shows its count when there is something in it, its own empty hint when there isn't, and a row doesn't repeat the tab's name as a pill. The lecture's doubts panel has **Ask** (the open doubt, and the ask box, which only this tab shows), **Mine here** (the student's questions on this lecture, follow-ups threaded under their question), **Class** (every shared doubt, the student's own marked "you shared this" with no vote button) and **Practice** (only when the lecture has a practice question); opening a doubt, tapping **Ask about this** or asking switches back to **Ask**. My doubts has one tab per status group and says "Across all lectures". A view with only one group gets a heading with its count instead of a lone tab: a tab bar needs at least two tabs. The teacher's lecture page has **Needs a reply** · **Practice** · **Key moments** · **Transcript**, kept in `?view=`, with **Questions by minute** in a disclosure at the top of the Transcript tab rather than a section of its own.
- Settings and Sign out live in the account menu at every width, never in a nav.
- The teacher's class card (code, students joined, invite link, show code, new code, edit class) appears once per screen: at the foot of the lecture column on the class page and on every lecture page; alone with the first-lecture card when the class has no lectures.
- The left column is the same on a class page and on its lecture pages. The class page's right pane is "what to do next": students get Continue, teachers get the doubts to take up in class (the same doubts the home card counts).
- Empty states may repeat the main action with a full label (the first-lecture card's Record button).
- The class is in the URL (`/classes/[classId]/…`, `/teach/[classId]/…`), never in a cookie or client state.
- An open student lecture on a phone hides the header and the bottom nav and has its own back button. A teacher lecture on a phone, and the recorder at every width, have an "All lectures" back link.
- **Start here.** A lecture with titled key moments (or a practice question) gets one strip above the transcript at every width (`start-here.tsx`): a chip per moment that plays its clip, and **Try this yourself**, which opens the practice card. It is the only entry point above the transcript; don't add a second.
- Every page sets a `<title>` through `metadata` or `generateMetadata`; the root template adds ` · Echo`.

**Naming.**
- Files are kebab-case. Each file exports one main component, in PascalCase, named after the file.
- Hooks live in `use-*.ts`.
- Use named exports only. No `index.ts` files that re-export a folder.

## 2. Component design

**Three tiers.**
- **Building blocks** (`ui/`): no data, no product copy (only accessibility defaults), no imports from `@/contracts`.
- **Composed components**: building blocks plus domain types.
- **Screen components**: shape data for one route.

A lower tier never imports from a higher one.

**Props.**
- **Variants:** use one option list (`variant: "primary" | "outline" | "text"`), never several booleans (`isPrimary isDanger`). Booleans only for true on/off states (`disabled`, `pending`).
- **Single-element wrappers:** a building block that wraps one element accepts that element's props (`ComponentProps<"button">`) and passes the rest through.
- **Refs:** `ref` is an ordinary prop in React 19, so don't use `forwardRef`.
- **No `as` prop:** to style a `<Link>` like a button, export the class function (`buttonClass({ variant, size })`) and apply it.
- **`className`:** accepted and applied last, **for layout only** (margin, width, flex and grid placement). Any visual change is a new `variant`. We don't install tailwind-merge, so clashing classes have no defined winner.

**Controlled or not.**
- Dropdowns and sheets are controlled (`value`/`onChange`, `open`/`onOpenChange`).
- Forms stay uncontrolled and read `FormData`.

**State.**
- State lives in the lowest component that owns it.
- State worth sharing by link goes in the URL (`?line=`, `?doubt=`, `?view=`).
- Never copy server data into `useState`; work it out from props, or use `useOptimistic`.

**Logic is separate from markup.**
- Hooks hold behaviour (`useLecturePlayer`, `useListbox`) and return state, plus props to spread onto elements.
- Pure parts (time-to-line search, chart bins) are plain functions with unit tests.

**When to extract.**
- Write it inline first, and extract when a second real use appears.
- The `ui/` building blocks are the exception, because the design handoff already shows each one used several times.

**React Compiler rules.**
- Lint enforces the Rules of React (`eslint-plugin-react-hooks` 7 recommended): no setState inside effects, no reading `ref.current` during render, pure render.
- Don't hand-write `useMemo` or `useCallback` unless an effect needs a stable dependency.
- No `eslint-disable` anywhere.

## 3. Tokens and styling

**`@theme` in `src/app/globals.css` is the only place tokens live.**
- Tailwind's default colours, font sizes and breakpoints are reset, so a stray `bg-blue-500` or `text-lg` produces no styles.
- Tokens are named by role, copied from the design handoff:

| Group | Tokens |
|---|---|
| Ink | `ink` `#1F2A44`, `ink-hover` `#2C3A5C`, `ink-deep` `#0F1730`, `ink-soft` `#4A5570`, `ink-faint` `#646D8A` (the handoff's `#6A7390`, darkened slightly to reach 4.5:1 on paper) |
| Surfaces | `canvas` `#FAF8F3` (app background), `surface` `#FFFFFF`, `paper` `#FBF7EE` (notebook), `paper-edge` `#ECE4D2` |
| Lines | `line` `#E6E1D5` (dividers), `control-edge` `#D9D4C7`, `row-line` `#EFEBE2`, `rule` `#D3DEEC`, `margin` `#E39A92` |
| Fills | `track` `#F2EFE8`, `hover-fill` `#F6F3EC`, `progress-track` `#ECE7DB` |
| Highlighter (yellow means "current / new / most stuck", nothing else) | `highlight` `#F7E58A`, `highlight-strong` `#F2D54E`, `highlight-mid` `#F7E9A6`, `highlight-soft` `#FBF0C4` |
| Transcript text | `transcript-ink` `#1D2A55`, `context-ink` `#33405E` |
| Success, the voted state (pastel green, never yellow) | `success` `#E3EEDF`, `success-edge` `#9CC49A`, `success-ink` `#24502A` |
| Draft | `draft` `#FFF6D6`, `draft-edge` `#F0DC8A` |
| States | `record` `#C8342B`, `danger` `#A3352B`, `disabled` `#B8B2A4` |
| Borders | `border-strong` (1.5px), for outline buttons, vote buttons and checkboxes |

- **Font sizes** are tokens named by pixel size (`text-11` … `text-30`), because the handoff specifies exact pixels.
- **Radii:** `pill`, `sheet` (22), `record` (18), `card` (16), `menu` (14), `control` (12), `row` (10), `segment` (9), `small` (8), `tiny` (6).
- **Shadows:** `menu`, `sheet`, `toast`.
- **Fonts:** `font-serif` (Literata, for titles only), `font-sans` (Mukta, all UI and Hindi), `font-mono` (IBM Plex Mono, for timestamps and section labels).
- **No hex values in components.** The one exception is `viewport.themeColor`, which matches `canvas`.

**Arbitrary values** (`w-[37px]`) are allowed only for:
- grid templates (`grid-cols-[280px_minmax(0,1fr)_380px]`),
- safe-area insets,
- `calc()` built from tokens,
- the notebook background gradients.

Anything else becomes a token.

**Combining classes.**
- Use `cx(...)` from `src/components/ui/cx.ts`, plus variant maps typed `Record<Variant, string>`.
- Don't add `clsx`, `cva` or `tailwind-merge`. `cx` covers what `clsx` does, a typed map covers `cva`, and tailwind-merge costs about 7 kB on every route and runs on every render.

**Responsive.**
- Mobile first: classes with no prefix are the phone design (below 640 px).
- Breakpoint tokens: `sm` (640 px), `lg` (1024 px) and `xl` (1280 px), in `@theme`.
- Student lecture screen: a single column below `lg` (the lecture list is behind the back link), `lg:` switches to list + transcript, and `xl:` adds the third column, the doubts panel. From 1024 to 1279 px it stays list + transcript, with doubts in sheets; at 1024 px a third column would squeeze the transcript. The student class page is its lecture list alone below `lg`; the Continue pane beside it appears from `lg`.
- The ask bar and the desktop panel are both rendered and switched with CSS (`xl:hidden` / `hidden xl:flex`). Don't let `matchMedia` change markup: it causes hydration mismatches and layout shift. `lecture-screen.tsx` reads one media query through `useSyncExternalStore`, whose server snapshot is the panel layout, for two things only: keeping the sheets' `<dialog>`s closed while the panel shows (and showing **Back to answer** only with sheets), and placing the one practice card. That card is the single exception that moves markup: it must be mounted once so its draft and mic survive a breakpoint change, so it renders in the panel on the server and moves under the transcript after hydration below `xl` (DECISIONS: "One practice card, chosen by a media-query hook").
- The app fills `100dvh`; only inner panes scroll.

**Dark mode is not supported.** `color-scheme: light`. Tokens are named by role, so dark mode could later be added by redefining their values.

**The design's hard rules.**
1. All UI is in the app: no native `<select>`, `alert`, `confirm`, `title=` tooltips or date pickers.
2. Dropdowns: the trigger has a fixed width and truncates its label; the menu is exactly the trigger's width; the selected option is shown by highlight, with no tick; a click outside closes it.
3. Voted means pastel green; yellow is only the highlighter.
4. The notebook look (rules, margin line, mono timestamps, highlighter) is used **only** on transcripts.
5. Language changes only in Settings, with two exceptions: the sign-in page's English/हिंदी toggle (there is no account yet), and the answer-language chip in the ask bar (`answer-language-chip.tsx`).

## 4. Performance budget (low-end Android)

**Measuring.**
- Profile: Lighthouse mobile with 4× CPU slowdown and Slow 4G.
- Targets at p75: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.

**JavaScript.**
- A student route ships ≤ 170 KB of compressed JS in total, and each route adds ≤ 40 KB of its own.
- Next 16 doesn't print sizes, so measure with `next experimental-analyze` and the browser's network panel.
- zod already ships through `callApi`; don't add a second validation library.
- No UI, animation or positioning libraries.
- Never import `src/server` into client code. `server-only` enforces this.

**Fonts.**
- Use `next/font/local` with the self-hosted files in `src/app/fonts/` (so a build needs no network), `display: "swap"`, set as CSS variables on `<html>`.
- Mukta loads Latin and Devanagari. Literata and Plex Mono are Latin only, and Plex Mono isn't preloaded.

**No layout shift.**
- Text size is a server-side preference, so the transcript renders at its final size. It also sizes the answer and its quoted line on the doubt card (the `textSize` prop).
- Suspense fallbacks take up the same space as their content.
- Never insert banners above content after it has painted. Anything that can only appear after hydration floats over content instead: **Keep listening** and **Back to answer** float just above the player (`replay-actions.tsx`), so showing them moves nothing.
- One accepted exception: the phone's first-open hint ("Tap a sentence to replay it or ask", `tap-line-hint.tsx`) sits inline above the first line, so it never covers a line. Its dismissal is read from `localStorage` inside `try`/`catch`, which the server can't do, so it appears after hydration and shifts the transcript down once. Its **Got it** button or the first line tap dismisses it for good.

**Long transcripts (400+ lines).**
- Render the lines once.
- Group them into chunks of about 25, each with `content-visibility: auto; contain-intrinsic-size: auto 40rem`.
- No virtualization library: it breaks find-in-page, scroll-to-line and screen readers.
- The active line is set by **one** small hook. It runs a binary search over line start times and sets `data-active` / `aria-current` on that one element through a ref, so playback never re-renders the list.
- Taps are handled by one delegated listener.

**Taps stay responsive (INP).**
- Event handlers update what the user sees first; anything else goes in `startTransition`.
- The playback position drives the progress bar through a CSS variable written via a ref, at about 4 Hz, not through React state on every `timeupdate`.

**Animation.**
- Animate only `transform` and `opacity`, for at most 200 ms.
- Always pair an animation with `motion-reduce:transition-none` (or `motion-safe:`).
- No `backdrop-blur` on fixed bars.

## 5. Accessibility

**General.**
- Every tap target is at least 44×44 px. The handoff's 32 px pills sit inside rows that give them a 44 px hit area.
- Focus is visible on every control through the global `:focus-visible` outline. Never write `outline-none` without an equally visible replacement.
- Use native elements first: `<button>`, `<a>`, radio `<input>`, `<input type="range">`, `<dialog>`.

**Patterns.**
- **Dropdown (picks a value):** follow the APG select-only combobox.
  - The trigger has `role="combobox"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`. The popup has `role="listbox"`, and each option has `role="option"` with `aria-selected`.
  - Keys: arrows, Home/End, type-ahead, Enter/Space picks, Escape closes without changing, Tab picks and moves on.
  - Focus stays on the trigger.
- **Bottom sheet:** `<dialog>` opened with `showModal()`, which makes the rest of the page inert, closes on Escape and stays on top. Add `aria-labelledby`, focus on the first control or the title, focus back on the opener when it closes, and closing when the scrim is tapped.
- **Toast:** one `role="status"` region, always in the page, mounted once. Never move focus to a toast. An action in a toast must also be available somewhere else.
- **Segmented control and text size:** radio inputs in a `<fieldset>` with a `<legend>`. Visually hide the inputs and style the labels. Give each text-size option an accessible name ("Small", "Medium", "Large").
- **Player:**
  - Play is a `<button>` whose label switches between "Play" and "Pause".
  - Seek is an `<input type="range">` with `aria-valuetext` ("1 min 20 s of 42 min").
  - The active line has `aria-current="true"`. Line changes are never announced.
- **Votes and ticks:** use `aria-pressed` for vote buttons and a real checkbox for "taken up in class". Never show state by colour alone; the text changes too ("✓ You voted").
- **Charts:** every chart has a visually hidden table with the same numbers.
- **Keyboard shortcuts:** Space toggles play only when focus isn't in `input`, `textarea`, `select`, `button`, `[contenteditable]` or an open listbox, and never with Ctrl/Alt/Meta.

**Contrast** (handoff colours):

| Pair | Ratio |
|---|---|
| ink on canvas, and canvas on an ink button | 13.4 |
| ink-soft on canvas | 7.0 |
| ink-faint on paper | ≥ 4.5 (after the darkening above) |
| transcript-ink on highlight | 10.9 |
| success-ink on success | 7.8 |
| danger on white | 6.8 |
| record on white | 5.3 |

`control-edge` on white is only 1.5:1. The handoff makes that trade-off on purpose: inputs also carry a filled background, a label, and an ink border on focus or hover. Don't use `control-edge` as the only thing that shows where a control is.

**Language.**
- `<html lang>` follows the viewer's app language (`en-IN` or `hi`).
- Hindi strings inside English UI are wrapped in `lang="hi"`.

## 6. Testing

- **Pure logic** (timeline mapping, line search, chart bins, line splitting, reducers): Vitest `*.test.ts`, with the inputs spelled out in each test.
- **Components and hooks:** `*.test.tsx`, starting with `// @vitest-environment jsdom`, using Testing Library and user-event. Test through roles and the keyboard, with `getByRole`. Async Server Components can't be unit-tested; cover them end to end.
- **API:** route-level `*.db.test.ts` against `TEST_DATABASE_URL`, plus the `scripts/e2e` journeys against a running server.
- **Visual:** `scripts/visual/shoot.ts` takes a screenshot at any width; check 375, 1024 and 1280 px (the phone, the two-column lecture screen and the three-column one) against the design references.

## 7. Making change easy

- Restyle by changing a token or adding a variant, never by overriding from outside.
- Extend by adding a building block, not more props. More than about 6 props, or a prop that changes what a component *is*, means split it.
- Soft limits: 200 lines per component file, 300 for a screen file.
- No speculative props, settings or wrappers.
- Delete as you go. When new markup replaces old markup, the old markup goes in the same change, and so do unused exports and tokens.

## 8. Checklist before handing back

- [ ] `npm run typecheck`, `npm run lint` and `npm test` pass.
- [ ] No `"use client"` on a page or layout, and each client island is the smallest it can be.
- [ ] No hex values, no default Tailwind colours or sizes, and no arbitrary values beyond §3.
- [ ] `className` on building blocks is for layout only, and no styling dependency was added.
- [ ] Every tap target is ≥ 44 px and focus is visible.
- [ ] Dropdowns, sheets, toasts and segmented controls follow §5. Escape closes and focus returns.
- [ ] All copy comes from `src/i18n/messages`, with both `en` and `hi` keys present.
- [ ] Checked at 375, 1024 and 1280 px, with no horizontal overflow, and compared with the design reference.
- [ ] Playback doesn't re-render the transcript list, and nothing shifts while streaming.
- [ ] Animations use only transform and opacity and respect reduced motion.
- [ ] The code this change replaced has been deleted.
- [ ] Tests cover the new pure logic, hooks and building blocks.
