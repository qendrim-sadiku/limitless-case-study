# Part A: Product Thinking

## 1. Questions I'd ask first

I wouldn't jump straight to a hard block. “Make everyone respond to everything”
is already a solution, and I first want to be sure we're solving the right problem.
Are skipped suggestions actually causing extra review rounds, or is that only true
for a few important suggestion types?

I'd start with these questions:

- **What's going wrong today?** How often does a human reviewer raise the same
  issue the AI already found? Does this happen everywhere or mostly in one
  workspace, workflow, or category?
- **What counts as reviewed?** My starting point would be an explicit Apply or
  Dismiss action. Simply opening a suggestion is too easy to do by accident and
  doesn't create a useful audit trail.
- **Should every suggestion block submission?** A high-confidence legal warning
  and a low-confidence wording suggestion shouldn't necessarily carry the same
  weight.
- **What happens after the content changes?** A response should belong to the
  version and suggestion set the user actually reviewed. New suggestions should
  need new responses.
- **Who can respond?** Can any editor do it, or must the final submitter handle
  every suggestion personally? Shared ownership fits collaborative work better,
  but the audit trail needs to show who did what.
- **Do we need an override?** Teams working against a deadline may need one. If we
  add it, it should require permission and a reason rather than being a hidden way
  around the rule.
- **What if the AI service is down?** Failing closed could stop every submission
  because of an unrelated outage.
- **How will we judge success?** Fewer review rounds, fewer rejections, and a clear
  audit trail are related goals, but they aren't exactly the same thing.

The main point I'd challenge is the word “all.” A severity threshold, a workspace
setting, or a strong warning might solve most of the problem without forcing users
through unnecessary steps.

## 2. What I'd do while the customer is away

I wouldn't spend the week waiting. I'd use it to narrow the unknowns, while being
honest about the questions only the customer can answer.

First I'd look at the last 60–90 days of data. I'd compare submissions with
unanswered suggestions against submissions where suggestions were handled. The
useful signals would be rejection rate, number of review rounds, time to submit,
and whether the human reviewer later raised the same issue as the AI. I'd split the
results by category, severity, confidence, workspace, and role. What I really want
to know is: do ignored suggestions predict avoidable review work?

If those events aren't tracked yet, that's useful to learn too. I'd check the
current data model and add only the events needed to answer the question:
suggestion shown, applied, dismissed, and submission attempted.

I'd also talk to the people already close to the problem:

- customer success and support, for repeated complaints and workarounds;
- human reviewers, for examples that genuinely caused another round;
- sales or account managers, to learn whether this is a broader need or one
  customer's preferred process; and
- a few users, or anonymized session recordings where allowed, to see whether
  suggestions are missed, distrusted, or deliberately ignored.

### A concrete example from Part B

I'd also look at comparable products. The goal isn't to copy them; it's to see
which patterns users already understand and why they work. I used that approach in
this case study instead of only writing about it. The brief mentioned Figma, which
reminded me of its named live cursors. They answer two questions immediately: who
else is here, and where are they looking? Live cursors weren't required, but I
added them after the core work as a small example of learning from an existing
product and adapting the idea to this task.

For the AI-suggestion feature, I'd do the same thing with content-quality and
approval tools. I'd study how they handle unresolved suggestions, then check
whether those patterns make sense for this product rather than assuming they do.

Before building a hard gate, I'd also try a lighter version: show “3 AI suggestions
still need a response” and take the user to the first one. If that doesn't solve
the problem, I'd put the stricter rule behind a workspace setting, release it to a
small group, and compare review quality, submission time, abandonment, and support
requests with a control group.

When the customer returns, I'd want to show what we learned, what is still an
assumption, and whether the evidence supports blocking every suggestion or only a
subset.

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
