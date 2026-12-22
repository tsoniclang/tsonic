# P03 — exact scalars and alternative selection

Scope: the checked scalar decisions consumed by [required evaluation](../../GENERICS.md)
and by any later target. [Values](../../VALUES.md) owns source meaning;
[Checker](../../CHECKER.md) owns operation order and metering. This slice
does not decide physical layout, copying, lifetime, or an emitter strategy.

## From spelling to one decision

1. Start with the [P02 pending literal contract](../P02/EXPRESSIONS.md#literal-selection).
   Preserve the immediate sign through grouping. `-128` fits int8;
   `-int8(-128)` is an operation, not a literal. Consume only the
   completed groups and at most one immediate sign around the token.
   Charge these visits even in trial selection. Carry one pending
   magnitude to the parent. Commit each group and sign in source order
   with the selected domain. A second sign remains an operation.
2. Use one exact encoder for fit and selected representation. To round
   a nonzero magnitude N/D to binary with fraction width F and bias B,
   let n and d be the integer bit lengths. The bounded decimal scale
   and precision allow at most 2000 numerator digits and 1201 denominator
   digits, so adding B to n is safe in uint32. The upper biased exponent
   is n + B − d. If n + B ≤ d + 1, use 1 directly (subnormal step).
   Otherwise align N and D by shifting the shorter one. Decrement the
   upper exponent if the aligned numerator is smaller. Reject above 2B.
   To round the significand at this exponent E, shift N left by F+B−E
   if positive or D left by E−(F+B) otherwise. Each subtraction is between
   ordered unsigned operands. Round once, add (E−1) × 2^F and reject
   a carry into the all-ones exponent. Preserve sign even at zero.
3. Keep bare literals pending. Rank per [Generics](../../GENERICS.md);
   the default wins only when it fits. A union with no unique best arm
   cannot silently take the first alternative. A built-in literal-only
   expression can take a **single** numeric context, not guess one of
   multiple arms. An already selected result cannot be retyped.
4. For a same-domain binary operation with one pure numeric syntax
   subtree and one established operand, type the established operand first
   and pass its selected domain into the pure subtree, on either side.
   For example, with `value:uint8`, both `(1+2) < value` and
   `value === (1+2)` need a uint8 sum, not a boolean or int32 sum.
   Only numeric tokens, grouping, signs and built-in numeric operations
   qualify. No call, read or write can move. This is a typing dependency
   only: preserve operand ordinals and left-to-right fault order in the
   checked source. Shifts have independent uint32 counts. Do not infer
   from a comparison's result, retarget an established operand, or use
   the expected result to choose an overload. A unique operator input
   may supply context; only overloadable operations consult slots.

Accumulate accepted token digits in the literal's own exact numerator.
Keep its denominator at one for integers. Bound integer length at 1024
bits and retain at most 800 significant decimal digits plus a sticky
bit. Stop extending the exponent once it reaches 2^33. At that point
its sign dominates every possible uint32 token length and the scale
limit of 1200. An excess positive scale fails for nonzero magnitude,
an excess negative scale rounds to zero. Apply the scale by squaring
and multiply into the selected numerator or denominator. A static arity
uses this same integer reader and requires a nonzero uint32.

## Required evaluation and closed alternatives

- Execute the committed domain, operator and arithmetic policy. Integer
  operators work with exact signed or unsigned inputs. Check count and
  zero divisor independently, then extract W bits. For checked operations
  compare the reinterpreted result with the exact one. This distinguishes
  minimum / −1 from minimum % −1. Integer-to-integer conversion uses the
  same destination check; integer-to-float uses the same exact rounding
  as literal fit. Truncate finite floats toward zero **before** range
  comparison; even unchecked float-to-integer never wraps.
- Unpack only selected floating operands. Round after each operation;
  keep ±0, infinities and NaN behavior, not a NaN payload contract.
  Remainder uses a truncated quotient. A finite float converted to a
  narrower float may overflow to infinity; the corresponding overflowing
  literal in that narrower domain must fail.
- Check both arms for type legality. Execute only a reached operation:
  a required fault rejects the request; a runtime fault remains a possible
  error exit. A statically known out-of-range count is a separate source
  error even in an untaken branch. Do not reselect a checked operation
  under a different caller's overflow policy.
- Use canonical source identities for inclusion and partitions. Normalize
  both root unions, preserving one absence arm. Match nominal arguments
  structurally by exact identity or wildcard; never distribute through a
  constructor. Unknown overlap in a template must not discard reachable
  arms. Recompute closed partitions at specialization. A known outcome
  does not delete the operand evaluation. Coalescing tests absence only.

## Falsifiable checks

Use the public source checker and inspect actual selected operands, result
types, words and diagnostics, not just acceptance. [B01–B05](../../TESTING.md)
join the following evidence to the ownership and execution owners:

- Exercise every integer boundary and one-past, unsigned 9007199254740993,
  direct versus established signed minima, ties with a nonzero suffix,
  signed underflow, carry and subnormals. Direct uint64 9223372586610589697
  to binary32 yields 0x5f000001, via binary64 yields 0x5f000000.
- Test operand selection in both directions including grouped arithmetic,
  equality and ordered comparisons, wrong established domains, checked
  shifts and independent count typing. Require the exact failing source
  when a literal cannot fit. Exhaustion must withhold publication.
- Compare required results for checked versus wrapping conversions, signed
  products and division edges, exceptional floating inputs and signed
  remainder. Distinguish unreachable from reached faults.
- Reverse union arm order for default, unique and ambiguous fits. Test
  equal-magnitude int32 and float64 alternatives, nested exact patterns,
  duplicate absence and one discriminator evaluation. Verify real writes
  invalidate affected facts with the place owner. Runtime parity and
  cleanup require the later executable and ownership gates in the
  [plan](../../PLAN.md); frontend evidence alone cannot close those.
