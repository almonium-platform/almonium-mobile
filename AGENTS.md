# Repository agent guidance

## Answer first, then build

When the owner's message asks a question, answer it before doing anything
else. The answers come first in the reply, in plain words, one for each
question asked, and only then does the work start. A message that both asks
and tells ("why three? put it in one place") gets its answers first and the
change second. Do not answer by pointing at a change you are about to make,
and do not leave a question for the summary at the end of the work. (The
owner, 5 December 2026: five questions went unanswered while an
implementation ran.)

This Expo SDK 54 React Native client is part of the Almonium workspace.

- Read the exact SDK documentation at
  `https://docs.expo.dev/versions/v54.0.0/` before changing Expo behavior.
- `../almonium-be` owns API contracts, Firebase token verification,
  authorization, persistence, and deployment. Read its `AGENTS.md` and auth
  documentation before changing auth or API behavior.
- `../almonium-fe` is the existing Angular client and the reference for current
  product flows and DTOs. Coordinate contract changes across clients.
- `../almonium-infra` owns the deployed server topology and the FE/BE container
  deployment path. This mobile app is a native Expo client distributed through
  Expo/EAS and app stores, not an infra-hosted container; coordinate any future
  mobile release automation with infra without moving mobile secrets there. Read
  its `AGENTS.md` before changing deployment configuration. Never copy vault
  values, production credentials, or Firebase Admin keys here.

Keep public Expo configuration in `EXPO_PUBLIC_*` variables and document new
keys in `.env.example`. Public Firebase client identifiers are allowed;
provider secrets and service-account material are not.

Use Firebase ID-token bearer authentication for API calls. Do not persist
backend cookies or implement a second token format. Preserve the backend's
ownership and authorization checks.

Finish each verified implementation iteration with a Git commit. Review the
diff, preserve unrelated changes, and commit both `package.json` and
`package-lock.json` for dependency changes.

Push when done. After a verified commit, push it to `develop` without asking
first: the owner wants finished work deployed, and a commit left local slows
everyone down. A push also carries any other unpushed commits on `develop`;
that is expected. If the remote moved, rebase onto it and push. Stop to ask
only when you know the push would ship something broken or half-done. Never
force-push a shared branch, and never merge into a `main` the pipeline owns.

Run `npm run check` before committing. For navigation/native configuration
changes, also run an Expo export or launch the relevant development build when
the host toolchain is available.

## Visual system

- Treat `docs/Almonium Constitution.dc.html` and
  `docs/Almonium Master Brief.dc.html` as the visual and product sources of
  truth. Consult `../almonium-fe` for shipped examples before introducing or
  changing UI patterns.
- Use semantic values from `src/theme.ts`; do not add screen-local brand
  colours. New brand tokens must be justified against the analysis and added
  centrally.
- Preserve the core identity: `#F9F6F5` paper-warm page ground, pure-white
  raised surfaces, charcoal text, and plum/aubergine brand accents. Buttons
  and switches that are on are raspberry (`action`); links, labels, levels, progress and chosen
  states are plum (`primary`). The plum-to-raspberry gradient is premium-only.
  Green is only a semantic success state, never a general accent.
- The website is the reference for how a page is built; `../almonium-fe/docs/DESIGN_SYNC.md` lists the rules
  both clients follow. A screen that shows the same thing on both says it in the same words.
- Pair serif titles (Literata) with IBM Plex Sans for controls and body copy. `createThemedStyles` gives a
  text style without a face the sans one, so no text falls back to the phone's own font. Titles take
  `titleLineHeight`, running text `serifLineHeight`. A page title is 26px, a block heading 20px.
- A block is named in sentence case with `SectionLabel`, never in capitals. A page has one title: a native
  header title and a heading in the page are not both shown.
- Corners: 16px on cards, 24px on top of a sheet, full pills for buttons, fields and chips, and 4px on book
  covers only. Buttons are 46px tall, one filled raspberry button to a screen.
- A card is for one object to act on. Lists stand on the page ground with a hairline between the rows and at
  most one quiet action each. A sentence explaining how to use a control belongs in its accessibility hint.
- Books are shown by their cover: two a row in a library, beside the text in a list. Filters sit behind one
  button in a sheet. The kept word is not asked what it is being learned for.
- Use colour to communicate data or state, not as decoration. Pink is danger,
  green is success, and the plum-to-raspberry gradient is premium. Keep
  ordinary screens to one cream ground, one white surface tier, and one solid
  raspberry primary action. Do not introduce cyan or off-ramp reading accents.
- Adapt desktop compositions to native ergonomics instead of reproducing them
  literally: retain native bottom tabs, safe areas, platform controls, 44px
  minimum touch targets, readable insets, and single-column phone layouts.
- Before committing a visual change, inspect all affected states (loading,
  empty, error, disabled, pressed, and dark reader mode where relevant) and run
  `npm run check`.
