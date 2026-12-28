# Mojo platform operations

## 1. First users

Only a common operation or a compiler provision can call this package.
Use the checked source at the demand site. Keep this package independent
of common. Pin its current version and use the private platform: prefix
for the Mojo target. Never accept a historical binding as a request.

## 2. Scalar math

[Public values §2](../common/LLD-public-values.md#2-jsmath) supplies
the caller. Use the corresponding float64 functions from the installed
std.math in src/math.ts. For atan2 preserve the argument order y, x.
One scalar result is returned without retention or a callback. Preserve
nonfinite results. A domain outside the real numbers requires a NaN
result, never an unchecked call or a caller obligation.

Check each declaration and its transitive source separately before
admitting its safety and thread facts under Mojo LLD 6 §6. Leave any
unestablished fact at its existing conservative setting. The package
needs no hand-written Mojo, wrapper rules or target-side approximation.
Do not use std.random.random_float64 for the unit sample. Mojo 1.3.0
documents a race on its global state. Leave this operation open until
an independent or synchronized source is available.
