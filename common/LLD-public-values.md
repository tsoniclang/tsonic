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
