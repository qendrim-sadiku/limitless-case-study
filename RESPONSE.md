# Part A: Product Thinking

## 1. What I would ask first

My first reaction would be not to turn this into a hard block immediately. The
customer may be right that people are skipping useful suggestions, but “make
everyone respond to everything” is already a proposed solution. I would first
want to understand whether ignored suggestions are actually causing the extra
review rounds, and whether the problem is concentrated in a few important types
of suggestion.

These are the questions I would start with:

- **What is going wrong today?** How often does a reviewer raise the same issue
  that the AI had already identified? Is this happening across the product or mainly
  for one customer, workflow, or suggestion type?
- **What does “reviewed” mean?** I would expect an explicit action such as Apply
  or Dismiss. Simply opening a suggestion is too easy to do accidentally and would
  not create a useful audit trail.
- **Are all suggestions equal?** Blocking submission for a high-confidence legal
  issue may be reasonable. Blocking it for low-confidence wording advice may
  create more frustration than value.
- **What should happen after the content changes?** A response should belong to
  the content version and suggestion set that the user actually saw. If the AI
  runs again and finds new issues, those new suggestions probably need their own
  responses.
- **Who is allowed to respond?** Can any editor handle a suggestion, or must the
  final submitter personally review it? The first option fits collaborative work
  better, but it needs a clear audit record.
- **Can anybody bypass the block?** Deadline-driven teams may need an override.
  If one exists, I would require permission and a recorded reason rather than a
  hidden escape hatch.
- **What happens when the AI service is unavailable?** Failing closed may protect
  quality but could stop all submissions because of an unrelated outage.
- **What outcome matters most?** Fewer review rounds, a lower rejection rate, or
  proof that every suggestion was considered? These lead to slightly different
  implementations and measurements.

The question I would push on most is whether the rule really needs to cover every
suggestion. A severity threshold, a workspace setting, or a warning before a hard
block could solve most of the problem with much less friction.

## 2. What I would do while the customer is unavailable

I would use the week to reduce uncertainty instead of waiting, but I would not
pretend the missing answers no longer matter.

First, I would look at the last 60–90 days of product data. I would compare
content submitted with unresolved suggestions against content where suggestions
were handled. The useful measures are review rejection rate, number of review
rounds, time to submission, and whether the human reviewer later raised the same
issue as the AI. I would break this down by suggestion category, severity,
confidence, workspace, and user role. The key question is simple: do ignored AI
suggestions predict avoidable review work?

If we do not track the necessary actions yet, that is a finding in itself. I
would inspect the current suggestion and submission models and identify the
smallest analytics events needed: suggestion shown, applied, dismissed, and
submission attempted.

I would also speak with people who already see the problem from different sides:

- customer success and support, to find repeated complaints and workarounds;
- human reviewers, to learn which missed issues actually create another round;
- sales or account managers, to understand whether this is a contractual need or
  one customer's preferred workflow; and
- a few users, or anonymized session recordings where allowed, to see whether
  suggestions are missed, distrusted, or deliberately ignored.

### Applying that approach in Part B

I would also look at comparable products, not to copy them, but to understand
patterns that users already recognize and the tradeoffs other teams have made. I
wanted to apply that approach in this case study rather than only describe it. The
brief compared the experience to Figma, which reminded me of its named live
cursors: they make it obvious who is present and where they are looking. Live
cursors were not required, but I added them as a deliberate example of learning
from an existing product and adapting the useful idea to this task.

I would approach the AI-suggestion problem in the same way by reviewing how
content-quality and approval tools handle unresolved suggestions, then validating
whether those patterns fit this product and its users.

Before building a hard gate, I would test a lighter version: show a submission
summary saying, for example, “3 AI suggestions still need a response,” with a
button that takes the user to the first one. That would tell us whether visibility
is the real problem. If evidence still supports enforcement, I would release the
gate behind a workspace setting to a small group and compare review quality,
submission time, abandonment, and support requests with a control group.

By the time the customer returns, I would want to show what we learned, which
assumptions remain, and whether a hard block is justified for all suggestions or
only a subset.

## 3. Developer-ready ticket

### Title

Require a response to active AI suggestions before review submission

### Why we are doing this

Users can currently submit content while AI suggestions are still unanswered.
This can send known problems to a human reviewer and gives us no reliable record
that the suggestions were considered.

The goal is to reduce avoidable review rounds and create a useful audit trail
without treating stale or irrelevant suggestions as blockers.

### Assumptions for the first version

These assumptions need product confirmation, but they make the ticket concrete
enough to discuss and estimate:

- The feature is enabled per workspace behind a flag.
- Only suggestions for the current content version can block submission.
- Apply and Dismiss count as responses; viewing does not.
- Dismiss requires a reason from a short list, with an optional note.
- Any collaborator with edit permission can respond.
- There is no override in the first version.
- The server, not the browser, makes the final submission decision.

### Expected behaviour

Each active suggestion has one of three states: `pending`, `applied`, or
`dismissed`. A response stores the suggestion, content version, action, user, and
time. Dismissals also store the selected reason and optional note.

When a user submits content, the server checks the latest suggestion set. If any
active suggestion is still pending, it returns HTTP `409` with the pending count
and IDs. The client keeps the user's work, explains why submission was blocked,
and provides a control that moves focus to the first pending suggestion.

When there are no pending suggestions, submission continues through the existing
flow. The same check must apply to direct API submissions so it cannot be bypassed
by skipping the web interface.

If the content changes and the AI generates a replacement set, the new
suggestions start as pending. Old responses remain in history but do not satisfy
new suggestions. Superseded suggestions do not block submission.

### Acceptance criteria

1. A new active suggestion for the current content version starts as `pending`.
2. A permitted editor can Apply or Dismiss it, and the response is saved with the
   actor, timestamp, suggestion ID, and content version.
3. Repeating the same response request does not create duplicate audit records.
4. Submission succeeds when there are no active pending suggestions.
5. Submission is rejected with HTTP `409` when at least one active suggestion is
   pending. The response contains the pending count and IDs.
6. The client shows the blocker without losing content and can focus the first
   pending suggestion.
7. Suggestions resolved by another collaborator update the current user’s view.
   The user can then retry submission.
8. If saving a response fails, the suggestion remains pending and the user sees
   an actionable error.
9. The suggestion actions, blocker, errors, and focus movement work with a
   keyboard and are announced by assistive technology.
10. UI and API submissions use the same server-side rule.

### Analytics

Track suggestion responses, blocked submission attempts, successful submission
after resolving suggestions, and the time between the block and successful
submission. I would monitor review rounds, rejection rate, submission time,
abandonment, dismissal reasons, and support contacts during rollout.

### Dependencies

- Stable suggestion IDs and content-version IDs.
- A persisted response and audit model.
- Existing edit permissions and submission endpoint.
- Realtime updates or a refresh path for collaborator changes.
- Workspace feature flags and the required analytics events.
- Product-approved dismissal reasons and blocker copy.

### Questions still open

- Should every suggestion block submission, or only selected severities and
  confidence levels?
- Should some roles be allowed to override the block?
- Should the system fail open or fail closed when the AI service is unavailable?
- How long must audit records be retained, and do customers need to export them?
- Is a dismissal note optional for every workspace, or required in regulated
  workflows?

### Out of scope

This ticket does not redesign the AI model, add bulk dismissal, infer that a
manual edit resolved a suggestion, backfill historical responses, or build an
audit export interface.

### Rollout

I would test this internally first, then enable it for a small opted-in customer
group. Before a wider release, I would review both sides of the result: whether it
reduced avoidable review rounds and whether it made submission slower or caused
users to abandon the flow.
