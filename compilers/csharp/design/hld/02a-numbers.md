# 2a. Numbers and conversions

Use [the scalar rules](../../../../docs/language/VALUES.md#operator-table).
Dispatch on NumericDomain, NumericOperator and ArithmeticPolicy even
where the SDK would promote or mask operands. Use ConversionRule for
casts and Relation with CompareSubject for comparisons.

Emit a finite float or double as a decimal that reads back to the same
bits at its selected width, including signed zero. Use the platform
formatter on the selected bits. Include the float suffix or a decimal
point where necessary. Use the same spelling for attribute arguments.
Keep bit construction for non-finite data and the two short formats.
Attributes require constant expressions, so use the named CLR constants
for NaN and infinities there. A unary sign preserves a float or double
without a conversion. Preserve explicit conversions and rounding.

| Selection | C# implementation |
| --- | --- |
| Positive, Negate, Complement | `+x`, `-x`, `~x` at the selected width |
| Add, Subtract, Multiply, Divide, Remainder, Power | `+ - * / %` with guards below, integer squaring or floating platform power |
| BitAnd, BitOr, BitXor, ShiftLeft, ShiftRight, ShiftRightUnsigned | `&`, bitwise OR, `^`, `<<`, `>>`, zero-fill at the operand width |
| Exact, Target, Wrapping, IEEE | Exact, native overflow behavior, low bits at width or one rounding at the selected precision |
| Preserve, IntegerModulo, RoundInteger, TruncateOrFault, RoundFloat | Identity, policy cast, one integer-to-float rounding, guarded integer conversion, one float rounding |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | `== != < <= > >=` on numbers. Use IEEE operators even for NaN. |
| Truth, Text, Identity, ExternalValue | Only equality or inequality. Compare truth values, text contents, reference identity or the specified external value semantics at the selected closed type. |

* For [ordinary integer arithmetic](../../../../docs/language/VALUES.md#integer-overflow)
  write C# addition, subtraction, multiplication and negation in the
  build's normal overflow context. Restore the declared width after
  promotion. Unsigned negation can use a typed zero minus the operand.
  Shared rejects overflowing constant operands. Keep further native
  diagnostics. No arithmetic setting or language error edge is added.
* Explicit wrapping uses `unchecked` around that operation including
  any narrowing. It never changes the context of an ordinary operand.
  Keep a nested ordinary calculation outside that scope, evaluating
  earlier operands first. Apply this also inside a modular conversion.
* Integer powers use a uint exponent and repeated squaring with the
  selected multiplication at every step. Return one at exponent zero
  and omit an unused final square. Avoid floating intermediates.
* Test division by
  zero first. Return the minimum for signed minimum divided by −1 and
  zero for its remainder without executing a trapping CLR instruction.
* A shift count is `uint32`. Test below the actual width before a shift.
  Arithmetic right shift extends the sign of a signed input. Logical right
  shift uses its unsigned bit pattern at that width, then restores the
  original type. Never allow the CLR to mask an invalid count.
* Preserve each floating result at its requested precision. Use ordered
  comparisons, IEEE equality and truncated-quotient remainder. Keep the
  native result of floating power where the language leaves it open. Never
  fuse two separately rounded operations into one.
* Round conversions once from the original source, ties to even. For a
  small float where an SDK conversion would introduce another rounding,
  decompose sign, significand and exponent, normalize subnormals, then round
  from the discarded bits with the original remainder. Propagate exceptional
  classes. Verify widened arithmetic against exact boundary cases,
  including division at a midpoint. Truncate floats toward zero for integer
  conversion. Test the truncated value against exact bounds and reject
  nonfinite inputs. Integer casts reduce to the destination width.
* Only a possibly zero integer divisor, an invalid shift count or
  TruncateOrFault can require a numeric failure branch. Respect the
  published proof for that operation. Preserve signed-minimum semantics
  even where the proof removes the branch.

An integer quotient or remainder by a nonzero literal other than signed
minus one uses the CLR operator at the selected width. Keep the runtime
zero and signed-minimum rules for every unproven divisor.

### 128-bit integers

Use the platform value types throughout storage, generic instantiation,
calls, native signatures and results. The SDK reader and the publication
path use the same CLR identities.
Plain pointer elements have width and natural alignment 16. Keep the
shared exclusion of 128-bit atomic payloads and CLR attribute restrictions.

Apply the selected arithmetic policy and generic integer
operations at the full width. Test all words for zero and signed minus
one before choosing direct division. A cast to a smaller integer follows
the selected modulo conversion. For conversion to a float, extract the
unsigned magnitude including the signed minimum. If it needs more than
64 bits, retain its top 64 and fold all discarded nonzero bits into the
low bit. The retained precision exceeds each result precision by at
least eleven bits. Round once, ties to even, then apply the power of two
and sign. Keep the destination overflow and infinity rules.

Keep both halves in mixed joins. Exercise extrema, high-word division,
remainder, wraparound, midpoint rounding, printed output and SDK
signatures with both signed and unsigned values.

## Operators in emitted source

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| NumericOperator.Add | `x+y` | Arithmetic or Unary, domain and policy | `x+y` |
| NumericOperator.Subtract | `x-y` | Arithmetic or Unary, domain and policy | `x-y` |
| NumericOperator.Multiply | `x*y` | Arithmetic or Unary, domain and policy | `x*y` |
| NumericOperator.Divide | `x/y` | domain and policy | Test zero as required. Return the signed minimum for minimum divided by −1. |
| NumericOperator.Remainder | `x%y` | domain and policy | Test zero as required. Return zero for signed minimum modulo −1. |
| NumericOperator.Power | `x**n` | domain and policy | Use matching floating power or integer squaring with uint32 exponent and the selected product policy. |
| NumericOperator.BitAnd | `x&y` | Arithmetic or Unary, domain and policy | `x&y` |
| NumericOperator.BitOr | `x\|y` | Arithmetic or Unary, domain and policy | `x\&#124;y` |
| NumericOperator.BitXor | `x^y` | Arithmetic or Unary, domain and policy | `x^y` |
| NumericOperator.ShiftLeft | `x<<n` | Arithmetic or Unary, domain and policy | Check the shift count when required before `x<<n`. C# masks counts. |
| NumericOperator.ShiftRight | `x>>n` | Arithmetic or Unary, domain and policy | Check the count before signed `x>>n` and restore the width. |
| NumericOperator.ShiftRightUnsigned | `x>>>n` | Arithmetic or Unary, domain and policy | Use `x>>>n` on the correct width after the count check. |
| NumericOperator.Positive | `+x` | Arithmetic or Unary, domain and policy | `+x` |
| NumericOperator.Negate | `-x` | Arithmetic or Unary, domain and policy | `-x` |
| NumericOperator.Complement | `~x` | Arithmetic or Unary, domain and policy | `~x` |
| ArithmeticPolicy.Target | `x+y` | Policy and selected width | Use native addition with the required result cast. |
| ArithmeticPolicy.Exact | `x&y` | Policy and selected width | Use exact width arithmetic. Narrow promoted operands only where permitted. |
| ArithmeticPolicy.Wrapping | `wrappingAdd(x,y)` | Policy and selected width | Use unchecked at the target width, including after C# integer promotion. |
| ArithmeticPolicy.IEEE | `x/y` | Policy and selected width | Keep IEEE results including signed zero and infinities. |
| ConversionRule.Preserve | `int32(i)` | Convert.from, to and policy | Use a value-preserving cast or no conversion. |
| ConversionRule.IntegerModulo | `uint8(i)` | Convert.from, to and policy | Use unchecked at the destination width. |
| ConversionRule.RoundInteger | `float32(i)` | Convert.from, to and policy | Round the integer directly to the required precision. |
| ConversionRule.TruncateOrFault | `int32(f)` | Convert.from, to and policy | Truncate toward zero and fault on a nonfinite or out-of-range result. |
| ConversionRule.RoundFloat | `float32(f)` | Convert.from, to and policy | Round once to the selected format. Avoid double rounding through float. |
| Relation.Equal | `x===y` | Compare.relation | `x==y` |
| Relation.NotEqual | `x!==y` | Compare.relation | `x!=y` |
| Relation.Less | `x<y` | Compare.relation | `x<y` |
| Relation.LessEqual | `x<=y` | Compare.relation | `x<=y` |
| Relation.Greater | `x>y` | Compare.relation | `x>y` |
| Relation.GreaterEqual | `x>=y` | Compare.relation | `x>=y` |
| CompareSubject.NumericDomain | `n<m` | Compare.subject | `n<m` |
| CompareSubject.Truth | `ok===done` | Compare.subject | `ok==done` |
| CompareSubject.Text | `s===t` | Compare.subject | Use equal UTF-16 contents for equality and inequality. Reject an ordered text relation as invalid input. The common text library owns scalar ordering. |
| CompareSubject.Identity | `a===b` | Compare.subject | ReferenceEquals on the actual identities, independent of value equality. |
| CompareSubject.ExternalValue | `x===y` | external type with value equality | Compare at that exact CLR type with its specified equality. |
