# Verification and cost requirements

## Cost on each target

Pair each measured [common function](../../../../tests/cost) with a handwritten equivalent on the same
platform. Match inputs, checks and results. Exclude warmup calls. Divide the best of 15 generated
times by the best of 15 handwritten times. The default limit is 1.1. A higher limit through 1.5
needs a written reason with the target measurement. Above 1.5 record a decision explaining the
extra work. No limit may exceed 3.0. Exceeding the chosen limit is a defect.

Each tick takes one scheduling turn without failure, reentry or a thread requirement. For 100,000
inputs check both the sum and the turn counts for `asyncReady`, `asyncWaiting` and `bodyWaiting`
against 0, 98 and 65 respectively. Measure all three on Rust and Mojo without a timing limit.
Also compare delegation, recursive traversal, passing an owned sequence, taking a stored sequence
and stopping the first of two traversals early. Close the first and exhaust a new sequence.

On JavaScript, reading JSON has a limit of 3.0 because the reader must detect duplicate names
and check the original spelling of integers. CPU vectors have no time limit on JavaScript because
Node has no native instructions for this API. Check every result. GPU kernels have separate measures.

## Verification cost

Run the independent small-body oracle in test/verify with varied work-list orders and the same resource settings. Compare the projection of exhaustively enumerated small source executions with each required single or paired observation, including the entry, first and later loop visits, guards after failure and nesting of waiting and closing. Run source controls through closed instances and generic wrappers, including an uncalled invalid definition. A matching accept or refusal cannot certify a generated cleanup. Trace the installed value, observable ends, delivery and runtime storage separately. Keep the self-build, architectural checks, shared corpus and per-target native checks. Compare checking time, distinct facts, join and summary steps and peak space before accepting a cache change.

Test independent conditional moves and independent view changes at 5, 10, 20, 40, 80 and 160 places.
Each positive control must pass. On the same idle host and Node version alternate seven fresh
reference runs with seven fresh candidate runs per family and size. At each point the median
time in `checkSource` must stay within 1.25 times the reference median plus 20 ms.
Count final occupancy and right facts by place. Unrelated places need no pair facts.
For nested waiting transfers and partly constructed objects, separately record summary edges,
flags, actions and native code size. Swap two backing roots across branches with simultaneous
mutable arguments. Accept distinct roots and reject a duplicated root.

A run of all shared cases can be divided among processes. `part` in
[the case runner](../../test/cases/runner.mjs) takes its share from
`TSONIC_CASE_PART`, for example `2/8`. Every case is in exactly one part,
and a run without the variable has all cases. A check over the complete
list, such as the count of forms, always reads the complete list. The
program that starts the parts must run all of them.

## Final review

Record the exact commits, what was read fully, sampled or left unread, and all deviations.
For each rule link the language contract, its implementation owner, the published answer or
absence, positive and negative cases and required cost evidence. Assess correctness,
conformance, simplicity and drift separately. Require independent sign-off on the HLD and
LLD and on coverage in both directions between the LLD and implementation at the final
revision of the pull request. Any unresolved difference blocks certification.
