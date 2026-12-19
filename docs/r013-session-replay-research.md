# Session replay research (R-013)

**State:** built · **Evidence:** verified (local) · **Acceptance:** pending

## Question tested

Could a replay explain a skipped animation beat and a control that looks as if it did nothing, and what privacy and operating costs would come with it?

## Synthetic fixture and observed playback

Opened `demo/replay-lab.html` directly in signed-in Chrome. It contains invented portfolio copy, a long sticky pinned section, native smooth scrolling, CSS transitions standing in for a GSAP beat transition, open/closed menu states, a changing synthetic counter, an Estimate-style form, and two deliberate failure controls. No tracker, service tag, account, network write, visitor data or form submission is involved. The page stores only its small event list in this tab's `sessionStorage`.

The first recording captured 25 allow-listed events in 1,159 bytes of JSON. Playback showed the menu open, the dynamic counter changing, a direct jump from “Beat 1: arrive” to “Beat 3: resolve” with the expected “Beat 2: reveal” missing, and a pointer activation followed by no visible result for the dead control. The timeline preserved order and millisecond offsets; the player's delays are capped for readability, so playback is illustrative rather than real-time timing evidence.

For the exclusion check, entered only invented values (`Riley Sample`, `riley@example.test`, `Invented notes`) in the unsubmitted form while a second capture ran. It saved two events (initial state and dynamic counter) in 113 bytes. Its capture summary reported no form values and no masked sample copy. This is evidence for this prototype's allow-list recorder: it never reads the form or page text. It is not a live rrweb or Clarity masking test.

The **Delete local recording** control removed the session storage entry and player. This verifies only this tab's reversible local test data. No individual deletion, access-control or retention workflow was exercised in a hosted service.

The local recorder deliberately keeps only named event types and values. It does not serialize a DOM, CSS, pixels, scroll coordinates, network requests or JavaScript state. The page uses native smooth scrolling, CSS `position: sticky` and CSS transitions as stand-ins. It does not load Lenis, GSAP or rrweb. The CDN-based rrweb attempt did not initialize in this file-based Chrome page, so no rrweb recording or player run is claimed. As a result, the prototype explains its two scripted symptoms but cannot establish fidelity for actual Lenis/GSAP behavior, pin timing, scroll positions or arbitrary visual changes.

## Established service comparison: Microsoft Clarity

Current Microsoft documentation describes recordings as DOM-and-action animations rather than video. Its player exposes clicks, cursor movement, scrolling, text entry, visibility changes and screen-size changes, and supports pause, rewind, fast-forward and variable playback speed. This is a plausible service for finding when a user action and visible state diverge, provided its recorded page is available to the player. It was not configured or tested against a project; there was no account creation, tag installation or upload.

- **Timing and visual state:** documented action playback and timeline controls appear sufficient to inspect event order and broad page state. Microsoft documents that continuously changing images and video may appear grey while the visitor is inactive, then return when active. There is no evidence here that a JavaScript-driven Lenis/ScrollTrigger state or a specific missed GSAP beat would be faithfully reconstructed. Test that only on a disposable hosted fixture before relying on it.
- **Masking and form exclusion:** Clarity says inputs and dropdowns are masked in every mode, and content masking is applied before upload. It offers element masking and whole-site modes. Removing the tag from a page prevents collection there. No MWP form values were sent to Clarity. The fixture's test establishes only that the local allow-list captured no input or text values.
- **Access:** Clarity has Admin and Team member roles; both can view recordings. Admins control roles and project settings. Sharing can be with team members or externally; external links may be used by anyone who has them, while team links are restricted to the project team and do not expire. Keep sharing inside a named team and control invitations if considering the service.
- **Deletion and retention:** specific recordings cannot currently be deleted or downloaded. The documented normal retention is 30 days, with favorites and a sampled share potentially available up to nine months. Deleting an individual user's data requires deleting the entire project, which is permanent and unrecoverable. That is a material mismatch if requests require precise per-record deletion.
- **Size and overhead:** current Clarity docs reviewed here do not give a recording-size or page-overhead figure that can be applied to this site. This session did not measure the service. The 1,159-byte fixture result is only for 25 tiny allow-listed JSON events, not rrweb, Clarity, a full DOM recording or a realistic MWP page.

## Small prototype and package capability: rrweb

The repository's `package.json` has no rrweb or Clarity dependency. Official rrweb documentation recommends `@rrweb/record` plus `@rrweb/replay` for separate record and playback apps, or `@rrweb/all` for one import. The older `rrweb` package is described as deprecated for new projects. The documented recorder can mask all inputs and matching text, block selected elements into same-size placeholders, and ignore input events. It emits timestamped events for storage supplied by the implementer; the package does not provide a hosted access policy, retention schedule or deletion workflow. The actual CDN browser build could not be run in this environment, so these are documentation findings, not tested package behavior.

The custom local fixture demonstrates the minimum useful structure for a diagnosis: explicitly named events, local timestamps, no raw field values, playback, and deletion. It intentionally does not try to be an rrweb substitute. A practical rrweb evaluation still needs a disposable served origin, pinned recorder/player versions, and a real record-and-replay pass over the animation fixture, including a capture-size and performance comparison.

## Do aggregate measurements answer the same question?

Existing page counts, section reach, named interactions, scroll-pacing summaries and Estimate step counts are simpler for questions such as “how many reached this section?”, “how often was this control activated?” and “where did Estimate progress stop?” They do not show the exact visual frame, action sequence or the state immediately after one person clicked. Replay can answer that diagnostic question, but the event stream can contain substantially more page detail and needs tighter access, masking, retention and deletion decisions.

## Recommendation

Keep real replay collection outside the current scope and use existing aggregate reports for frequency and funnel questions. For the rare “what did this interaction look like?” investigation, Clarity is the lower-build-burden candidate, but do not install it until Michael separately agrees to collection, access/sharing, retention and the lack of individual recording deletion. If that deletion limit is unacceptable, evaluate an rrweb deployment only after its storage and access controls are designed and the actual animation fixture passes a hosted playback and overhead test.

## Sources checked on 19 December 2026

- [Microsoft Clarity masking](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking)
- [Microsoft Clarity session recordings FAQ](https://learn.microsoft.com/en-us/clarity/faq/)
- [Microsoft Clarity recording player](https://learn.microsoft.com/en-us/clarity/session-recordings/inline-player)
- [Microsoft Clarity team management](https://learn.microsoft.com/en-us/clarity/setup-and-installation/team-management)
- [Microsoft Clarity sharing](https://learn.microsoft.com/en-us/clarity/share-clarity)
- [rrweb official guide and record options](https://github.com/rrweb-io/rrweb/blob/main/guide.md)
- [rrweb record/replay recipe](https://github.com/rrweb-io/rrweb/blob/main/docs/recipes/record-and-replay.md)
- [Lenis official README and GSAP integration](https://github.com/darkroomengineering/lenis/blob/main/README.md)
- [GSAP ScrollTrigger pin documentation](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)
