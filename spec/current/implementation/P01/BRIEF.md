# P01 | Single-owner contributor brief

Use this with one [assignment](ASSIGNMENTS.md), not as a replacement for
its design. The coordinator supplies an exact task and all required
context before starting a writer. The deployment and authorization rules
of the workspace still apply. This document grants no tool access.

## Coordinator: assemble before dispatch

1. Choose **one independently reviewable decision** or a small set of
   related tests. Give the base revision, isolated directory, write list,
   and explicit neighboring exclusions. A directory is not a write list.
2. Trace input -> deciding operation -> stored fact -> consuming call.
   State the observable difference if that operation is wrong. Include
   the applicable rule, not an unfiltered collection of historical code.
3. Build the assigned baseline. Supply the exact import lines (relative
   to the destination), emitted signatures for **every** symbol used,
   transitive return types including collection and failure operations,
   and a real call or small type-checked example. Include local fixtures,
   test conventions, compiler options and only the relevant source.
   Never guess an API that a later change might provide. If a seam is
   not ready, have its owner finish it first.
4. Name the only inputs to be changed, the results to compute and their
   order. For each branch write literal observations: which owner reports,
   whether the triggering item was read, what remains unread, counters
   before/after, whether the error is terminal, and what cannot escape.
   Supply a positive, nearest negative, boundary and interaction. For a
   test lane supply expected facts from the specification independently
   of the implementation; don't give it the code being tested as an oracle.
5. State the test files, exact command, execution owner and evidence
   needed. Give a candidate-only contributor no test, publication, repo
   write or process authority. Require raw source only for the named files
   or an explicit conflict. A proposal cannot certify itself.
6. Check completeness **before sending**: could someone implement the
   entire assignment without a guessed import, new diagnostic name,
   invented fixture, unspoken ordering decision or extra dependency?
   If not, fix the packet. Keep private notes, credentials, user history
   and unrelated projects out of external packets.

## Contributor: standing instructions

You implement one bounded fragment of a new strict language frontend.
The syntax resembles TypeScript. Its meaning comes from Tsonic, not a
TypeScript checker. No legacy behavior, target decisions or convenience
fallback. Use the one supplied producer of each fact. Do not widen your
scope, reinterpret an example, create a second model, change a contract
or replace a failing check with a weaker one.

- Use the supplied imports exactly. A return type is not a promise that
  every conventional method exists. `Choice` tests `isLeft()`, **not**
  `isRight()`. Call only the matching projection. `SourceText.content()`
  returns text; a `SourceUnit` is not a `SourceText`. `ModuleId` and
  `ModuleKey` have separate owners.
- Named exports and real constructors. Explicit relative `.js` for source
  and built imports. Use `import type` for types. No implicit widening,
  casts, non-null assertions, suppressions, parameter properties, runtime
  enums, reflection or new dependencies. Respect strict indexed access,
  unused checks and the [portable subset](../../SELF-HOSTING.md).
- Tests run under Node. Use `import { test } from "node:test"` and
  `import assert from "node:assert/strict"`. Test clients read actual
  built declarations. Sibling test helpers use their actual `.ts` paths.
  Narrow missing values with `assert.fail`. Compare identity as a
  boolean with a small label. Never print an AST or compiler owner.
- Use literal expectations. Prove the *specific* refusal, including
  related facts. Not “some error”, nonempty text, a failed process,
  or absence of a second error. Do not claim a whole workbook case
  when observing only one layer. Never derive expected answers by calling
  the producer being checked. No time-based passes or open-ended loops.
- No edits to production to enable a test. No test-only product hook,
  fake completion, mutable singleton, fabricated successful program,
  weakening a bound, broad catch, or bypass of an earlier failure.
- Before submitting, trace every example including the wrong path. Check
  every used field, symbol, import, unit and counter against the packet.
  If something is missing or contradictory, report the exact missing fact,
  source and smallest example. Do not improvise. No delegation, commits,
  pushes or edits outside the assigned files.

## Example of enough detail

For a scanner refusal, give the literal source `"\0tail"`, a diagnostic
ceiling of zero, and the actual scanner and reports declarations. The
question is whether scanning charges before retaining an issue, **not**
before discovering the offending scalar.

| Step | Result | State the test must distinguish |
| --- | --- | --- |
| Before scan | No report | Cursor 0, accepted diagnostics 0 |
| Consume NUL | SYN02 is attempted at [0,1) | Cursor 1, not 0 or 5 |
| Refuse | `scan` false | Diagnostics used 0, requested 1, ceiling 0, SYN02, no issue retained |
| Retry | `scan` false | Same limit identity, cursor still 1, suffix unread |
| Opposite: ceiling one | `scan` true | Error token [0,1), one retained SYN02, no stop |

This does not prove the separate parser rule. For `"}/*"` the first
scan returns RBrace at [0,1) with no error. A refused four-node commit
must prevent asking for the next token. If the client asks, scanning
instead discovers SYN01 over [1,3). Distinguish the owner's consumption
from the next owner's authorization.

## Coordinator: review before admission

Inspect the actual candidate, not its explanation. Reject outside edits
before staging. Trace the parent-specified failure and add one independent
counterexample. Run the strict build and focused tests under the resource
guard. For a test that only checks a positive, ask which plausible defect
would still pass it. Check one such defect at the actual boundary without
committing broken code. Verify the integrated package separately.

Classify each defect as missing instructions, incorrect decision,
implementation, test oracle, or integration drift. Missing symbols or
an ambiguous ordering call for repairing the **next packet**; they are
not evidence of worker capability. An invented result despite an explicit
contract is different. Track parent repair effort separately. Reduce
scope or stop dispatch if fixing proposals costs more than writing them.
