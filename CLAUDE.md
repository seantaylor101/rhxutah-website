# Ridgeline Home Exteriors: notes for Claude

## Estimates and proposals (JobTread / Lead Hammer)

Pricing and product rules live in `lead-tracker/ESTIMATOR_PLAN.md` and
`lead-tracker/server/src/estimateDraft.js`. Wording rules that apply to every
estimate, proposal, catalog description and customer email:

- **Paint: the standard is one coat.** Never write "one full coat applied in
  two passes" or any "two passes" wording. Say "one coat". More coats only
  when the customer asks and it's listed on the proposal before signing.
- **Don't change proposals that have already been sent.** Once a proposal is
  pending, approved or otherwise sent to a customer, leave its lines, prices,
  descriptions and footer alone, and don't flip it back to draft to edit it.
  Wording or catalog cleanups apply to the catalog, templates and unsent drafts
  only. If a sent proposal needs a change, ask Sean first.
