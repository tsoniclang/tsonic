# Public numeric and calendar operations

## 1. js:number

Begin at `globals-native/src/number.ts`. The two integer entry points
share one scan. Skip ECMAScript white space and line terminators, take
one sign, and accept radix zero or 2 through 36. Infer hexadecimal only
from a leading 0x or 0X with zero or sixteen as the supplied base.
Accumulate the longest valid run of ASCII digits in an unsigned word.
Before each multiplication compare against the remaining signed range.
Return null without a digit. Throw ERR_OUT_OF_RANGE on overflow. Accept
the exact signed minimum without negating it. Do not parse via a float.

For `parseFloat` skip the same spaces, read the sign separately and
recognize Infinity. Select the longest decimal prefix. Accept a point
with digits on either side or both. Accept an exponent only with at
least one digit after its optional sign. Normalize a missing integer or
fraction before giving this valid unsigned decimal to `float64.parse`.
A valid decimal outside the finite range gives positive infinity before
applying the sign. Preserve negative zero including underflow. Invalid
prefixes return null. The built-in owns decimal rounding.

Test NaN by self-inequality. Test finiteness by excluding both infinities
and NaN. These operations require no platform function or binding rules.
Include the minimum and maximum integers, first overflow, empty input,
radix conflicts, non-ASCII spaces, incomplete exponents, a leading or
trailing point, signed infinity, overflow and underflow in the joint run.

## 2. js:math

Expose Math from `globals-native/src/math.ts`. Keep Number queries there
alongside the number functions of §1. Define the Math class and its
constants once in `common/src/numbers/math.ts`. That class owns the
only calls to `platform:math`. There is no extra forwarding function
per method. Start with part 2 operators and the part 16 rounding rule.

* Use wrapping int32 multiplication for imul, conversion through
  float32 for fround and floating exponentiation for pow. Check the
  unit bases with an infinite exponent and the NaN exponent before
  delegating. Count leading zero bits on an unsigned word, including 32
  for zero.
* Preserve NaN and signed zero in sign, truncation and rounding. Absolute
  value maps either zero to positive zero. Outside the open interval
  between minus and plus 2^52 a binary64 value has no fractional part.
  Only convert to an integer inside that interval. Return negative
  zero on truncating a value between minus one and zero. Derive floor,
  ceiling and nearest from the truncated integer. Compare the original
  fraction to one half without adding one half to the input. A negative
  tie keeps the integer nearer zero.
* Minimum and maximum start at opposite infinities, propagate NaN and
  prefer opposite signs on a zero tie. For hypot first find the largest
  magnitude. Infinity dominates NaN. Return positive zero for empty
  and all-zero inputs. Scale the finite nonzero case by the maximum,
  sum squares with compensation and undo the scale after the square
  root. No argument array is copied.
* Request only the actual elementary functions in `common/contracts/math.json`.
  Each is a direct scalar operation on the platform. Keep atan2 in y,x
  order. Use the available high-accuracy log1p and expm1 primitives.
  No call takes a loan across return, reenters or accepts a callback.
  For random use the common operation of §3.

The Mojo supplier in `platform-mojo/src/math.ts` calls the corresponding
pinned `std.math` overload on float64 inputs and returns one float64.
Keep standard-library approval, overload and threading evidence separate.
Keep the target package independent of common. Compiler gaps cannot be
worked around in a binding. For the joint run check the two zero signs,
NaN, infinities, the two sides of both half ties, the 2^52 boundary,
negative and wrapped products, tiny and huge norms, subnormal fround
and the unit sample interval.

## 3. Random bytes and Math.random

On Linux and macOS, `common/src/random.ts` takes a mutable byte slice.
For an empty destination return without opening a file. Otherwise use
`platform:fs.open` for read-only access to `/dev/urandom`. Read through
`platform:io.read` at the current offset in blocks of at most 65536.
Wait with `waitReady` on a retry. Reject premature EOF or an oversized
answer. Advance only by the count delivered. Close the endpoint once
in a finally clause. Propagate failure even after a partial fill. Never
substitute time, an uninitialized buffer or the math generator. Use
this operation directly for random bytes and unpredictable suffixes.

This requires the operating system device at that path. On Linux
[early boot](https://man7.org/linux/man-pages/man4/urandom.4.html) can
precede initialization of the entropy pool. Reading this device alone
provides no check for that case. Include short reads, retry, premature
EOF and release on every failing edge in the joint run.

Math.random is a separate, nonsecure use. Keep one SplitMix64 state per
executor in `platform:loop.slot`. Seed it once with eight system bytes
in big-endian order. All seeds, including zero, are valid. A failed
seed must leave the slot uninitialized. No entropy call occurs while
holding the state lock. Add the fixed odd increment in uint64 arithmetic
and mix the new word with the two SplitMix64 multipliers. Keep the top
53 bits and divide by 2^53. Every such integer and its scaled value
are exact in binary64. The result can be zero and cannot be one.

The joint run covers empty and interior slices, failure before slot
publication, repeated draws, independent slots, a fixed seed including
wraparound, and both ends of the output interval.
