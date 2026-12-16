# Part A: Product Thinking

## 1. Questions I Would Ask

I would first separate the underlying problem from the requested solution. The
request proposes a hard submission gate, but the outcomes appear to be fewer
avoidable review rounds and a trustworthy audit trail. A gate may support those
outcomes, but it may also add friction without improving content quality.

### Problem and success

- How often do users submit with unreviewed AI suggestions today?
- Of those submissions, how often does a human reviewer raise an issue that the
  AI had already identified?
- Are particular suggestion types, severities, customers, or workflows causing
  most of the unnecessary review rounds?
- What would success look like: fewer review rounds, a lower rejection rate, a
  complete audit record, or some combination? What baseline and target should we
  use?
- Is this driven by a contractual or regulatory requirement, or is it primarily
  a workflow-quality concern?

### Meaning of “actively reviewed”

- What explicit responses should satisfy the requirement: apply, accept,
  dismiss, mark as not applicable, or comment?
- Should dismissing a suggestion require a reason? If so, is free text required,
  or would structured reasons be more useful?
- Does opening or reading a suggestion count? I would assume it does not, because
  that is difficult to distinguish from accidental viewing and produces a weak
  audit trail.
- If a user manually edits the content to address a suggestion, must they still
  explicitly mark the suggestion as handled?
- Can suggestions be handled in bulk, and if so, for which types or severities?

### Suggestion lifecycle

- Which suggestions participate in the gate: all suggestions, only high-severity
  items, or only suggestions above a confidence threshold?
- What happens when content changes and suggestions become stale, disappear, or
  are regenerated?
- If new suggestions arrive after a user has reviewed the earlier set, should the
  submission become blocked again?
- What happens if the AI service is unavailable or a suggestion fails to load?
- Can multiple collaborators respond to suggestions, or must the submitting user
  personally review every item?

### Enforcement and exceptions

- Should the rule be a warning, a hard block, or configurable per workspace?
- Who, if anyone, can override the block? Should an override require a reason and
  become part of the audit trail?
- Must server/API submissions obey the same rule as the web interface?
- Are there roles that may submit but cannot modify or dismiss suggestions?
- Is there a deadline-driven workflow where blocking could create a larger
  business risk than submitting with an unresolved suggestion?

### Audit and rollout

- Which audit fields are required: suggestion, response, reason, actor, timestamp,
  content version, and override details?
- Who can view or export the audit history, and how long must it be retained?
- Is this needed for one customer or intended as a platform-wide behavior?
- Can we release behind a workspace setting or feature flag and test the impact
  before making it the default?

## 2. How I Would Gather More Information

I would use several sources so that one incomplete signal does not drive the
decision.

### Quantitative product data

I would inspect the submission funnel for the last 30–90 days and segment it by
workspace, user role, suggestion type, severity, and confidence. Useful measures
would include:

- Number of suggestions generated per content item.
- Percentage explicitly handled before submission.
- Time from suggestion generation to submission.
- Review rejection rate and number of review rounds.
- Cases where a human reviewer later raised the same issue as an ignored AI
  suggestion.
- Abandonment or delayed submission after users interact with suggestions.

The most important analysis is whether ignored suggestions actually predict
avoidable review work. If they do not, a blanket gate is unlikely to solve the
real problem.

If the required events do not exist, I would inspect the current database model
and add temporary analytics for suggestion viewed, applied, dismissed, and
submission attempted. I would document any gaps instead of treating missing data
as evidence that the problem does not exist.

### Qualitative evidence

- Review support tickets, customer calls, and sales notes for repeated complaints
  about missed suggestions or submission friction.
- Ask customer success and support which workflows are affected and whether they
  know of manual workarounds.
- Interview internal human reviewers about the issues that create repeat review
  rounds.
- Observe a small number of anonymized sessions, where policy permits, to see
  whether users miss suggestions, distrust them, or deliberately skip low-value
  items.
- Review similar approval and quality-gate patterns in tools the target users
  already understand.

### Reduce uncertainty with a small experiment

I would prototype a submission summary that shows unresolved suggestions and
offers “Review suggestions” and “Continue” actions. This can test whether better
visibility changes behavior before introducing a hard block.

If the evidence supports enforcement, I would roll out the hard gate behind a
workspace feature flag to a small cohort. I would compare avoidable review rounds,
submission completion time, override use, support contacts, and abandonment
against a control group. That creates a safe path to tighten or relax the rule
based on actual behavior.

## 3. Developer-Ready Ticket

### Title

Require an explicit response to active AI suggestions before review submission

### Problem

Users can currently submit content for human review while AI suggestions remain
unacknowledged. This can create avoidable review rounds and leaves no reliable
record that suggestions were considered.

### User story

As a content author, I want to understand and respond to every active AI
suggestion before submission so that reviewers receive better-prepared content
and the workspace retains an auditable decision history.

### Assumptions for this ticket

- The feature is enabled per workspace behind a feature flag.
- An active suggestion is one attached to the current content version that has
  not been superseded or invalidated.
- A suggestion is handled only when a user explicitly chooses **Apply** or
  **Dismiss**. Merely viewing it does not count.
- Dismissal requires a reason selected from a configured list, with optional
  supporting text.
- Any collaborator with content-edit permission may respond. The final submitter
  does not need to be the person who handled every suggestion.
- Users without an explicit override permission cannot bypass the gate.
- Enforcement occurs on the server as well as in the client.

### Functional requirements and acceptance criteria

1. **Suggestion state**
   - Given an active suggestion with no response, its state is `pending`.
   - When a permitted user applies it, store `applied`, the actor, timestamp,
     suggestion ID, and content version.
   - When a permitted user dismisses it, store `dismissed`, the selected reason,
     optional note, actor, timestamp, suggestion ID, and content version.
   - A response is idempotent; retrying the same request does not create duplicate
     audit records.

2. **Submission gate**
   - Given at least one active `pending` suggestion, when a user attempts to
     submit, the server rejects the request with HTTP `409` and a structured body
     containing the pending count and suggestion IDs.
   - The client displays a clear blocker summary and a control that moves focus to
     the first pending suggestion.
   - Given no active pending suggestions, submission follows the existing flow.
   - Given no AI suggestions, submission behavior is unchanged.
   - Direct API submissions use the same server-side validation.

3. **Lifecycle changes**
   - Suggestions newly generated for the current content version start as
     `pending`, even if an older suggestion set was fully handled.
   - Superseded or invalidated suggestions do not block submission, but their
     previous responses remain in audit history.
   - If content changes after a suggestion response, the response remains attached
     to the version it evaluated; newly generated replacement suggestions require
     new responses.

4. **Permissions and concurrency**
   - Users can respond only if they have the existing content-edit permission.
   - The server is the source of truth for the final pending count.
   - If another collaborator resolves the final suggestion while submission is
     blocked, the UI refreshes and allows a new submission attempt without losing
     the user’s work.

5. **Failure and accessibility behavior**
   - If a response cannot be saved, show an actionable error and leave the
     suggestion pending.
   - The gate, suggestion actions, error messages, and focus movement are keyboard
     accessible and announced to assistive technology.
   - The client must not present a successful submission until the server confirms
     it.

### Instrumentation

Record:

- `suggestion_response_recorded` with response type, suggestion category,
  severity, and workspace.
- `submission_blocked_by_suggestions` with pending count.
- `submission_unblocked_after_responses` with elapsed time.
- `submission_override_used`, if overrides are later approved.

Monitor submission completion time, abandonment, avoidable review rounds, human
review rejection rate, dismissal reasons, and support contacts.

### Out of scope

- Redesigning the AI suggestion generation model.
- Automatically deciding that manual content edits satisfy a suggestion.
- Bulk dismissal, unless separately approved after research.
- Retrospectively backfilling responses for historical suggestions.
- Detailed audit export UI; this ticket stores the required data for a later
  export feature.

### Dependencies

- Stable suggestion IDs and content-version IDs.
- A persisted response/audit model.
- Existing permission service and submission endpoint.
- Product analytics events and workspace feature flags.
- Design and content guidance for the blocker summary and dismissal reasons.

### Open questions before estimation is final

- Which severities and confidence levels participate in the gate?
- Is dismissal reason text required, optional, or disallowed in regulated
  workspaces?
- Should any role receive override permission?
- Should the system fail closed or allow submission when the AI suggestion service
  is unavailable?
- What retention and export requirements apply to the audit records?

### Rollout and definition of done

Release to internal workspaces first, then a small opted-in customer cohort. The
ticket is done when the acceptance criteria pass, analytics are visible, audit
records have been reviewed for correctness, server-side enforcement covers UI and
API submissions, and the feature can be disabled per workspace without a deploy.
