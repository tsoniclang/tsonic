# 28. One access without a bounds check

[Design index](../README.md) · [Arrays, lists and slices](../17-arrays.md) · [Acknowledgements](../09-concurrency.md) · [Kernels](../25-kernels.md)

See [target coverage](../../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. Owners

| File | Responsibility | Excludes |
| --- | --- | --- |
| `syntax/expressions/expressions`, `syntax/grammar/precedence`, `syntax/tree/expression-data` | Read a single assignment as the body of an arrow, using the ordinary assignment node and operator | Deciding what the callee means |
| `typing/calls/externals` | Unpack a direct synchronous acknowledgement by the identity of the operation | A permission inherited by children |
| `typing/expressions/calling`, `typing/expressions/spine`, `typing/collections/arrays` | Check a read with the ordinary subscript rules | Changing the rights of the place |
| `typing/bodies/check`, `typing/statements/assignment`, `typing/rows/statements` | Check a write with the ordinary assignment rules | Making assignment a general expression |
| `typing/rows/body`, `lowering/expressions/arrays` | Associate the acknowledgement with the selected element and carry it to its bound | Proving the range |
| `core/operations/compute`, `instances/substitute`, `instances/renumber` | Own the decision on the operation and preserve it in each instance | Target-specific decisions |
| `command/arguments`, `command/run`, `command/project/plan` | Select the same test mode for the whole build | Recognizing tests by path or environment |

## 2. Source

The author can establish the range of one access that the compiler cannot prove.
The author then assumes the precondition that the index is below the current
length of that view. Violating it in an ordinary build has no defined result.
Use the operation of the language, resolved as in [part 9](../09-concurrency.md).

```ts
const value = unsafe(() => source[i]);
unsafe(() => result[i] = value);
unsafe(() => sums[i] += value);
```

The arrow has no parameters, result annotation or suspension. Its direct
body after grouping is an index, or one assignment with an index as its
target. A write stands where an assignment statement can stand and yields
no value. Compound assignment selects a single place once. Its read and
write share the same check. Keep short-circuiting of the right side.

Lists, fixed arrays and slices use this rule, including device slices
such as `at.read(buffer)[i]`. Only a writable place admits a write.
A map tests membership. A string has no byte subscript. A list returned
by `toBytes()` already has the ordinary list rules. A native operation
with its own condition still uses the contract of [part 14](../14-descriptions.md).

Reject an ineligible acknowledgement with UNSAFE02 at the invalid site.
For an access say “Write one index or one assignment to an index.”
The rules for an external call, construction or barrier still apply.
An ordinary function named `unsafe` grants no permission. An assignment
as the direct expression body of an arrow outside this form is invalid.

## 3. Evaluation and operations

Type and evaluate the place as usual. There is no closure, extra call
or temporary copy. In `unsafe(() => rows[j][i] = other[k])` only the
access at `i` is acknowledged. Evaluate the receiver, its checked access
at `j`, the index and then the right side in ordinary order. Keep the
check at `k`, the pin, the release of the old value and all loan,
initialization, overflow and failure rules. A check that fails before the
right side prevents its evaluation. Keep static errors even in an instance.

The acknowledgement belongs to the expression ID of that element in
`TypedRows`. Discard it with speculative rows. Lower the access once.
An already proved place needs no new operation. Otherwise its
`ElementStep.bound` identifies the [`Bound` operation](../program/checked-program.md#3-operations)
in part 0. Its `OperationRow.origin` gives the source site.
Substitution may prove the index and clear `fails`. Renumbering remaps the
step and preserves the acknowledgement. Neither proof nor verification
depends on the build mode. Compile-time evaluation keeps the check.

`Bound.check(test)` returns `fails && (test || !acknowledged)`. A target
uses that decision once at its normal bound emission site. Test mode is
an explicit option of emission, false by default, supplied by `Plan.test`
for [the command](../../../../../../cli/command/design/21-command.md). It keeps the same failure, source,
handler and cleanup as for ordinary indexing, including device fault
reporting and suppression of an invalid store.

For Rust and Mojo, `core/bodies/element-uses.ElementUses.following`
identifies the sole reached access naming this exact bound on the normal path in
the same block. Only inert pins and nonfailing pure computations may
intervene. Never cross a write, call, check, release or control edge.
A native checked selection may supply that element once, including a
single mutable loan for a compound update. Preserve the failure site,
handler and cleanup at the bound. With multiple uses, an intervening
effect or a loan that prevents native selection, keep the separate check.
An absent, proved or suppressed check cannot be fused. C# retains its
separate bound.

## 4. Tests

Exercise both build modes with identical sources. Check valid reads,
writes, compound assignments, generic instances and direct device views.
Inspect the emitted guard for the selected operation and for the other
indices of a nested access. Run invalid acknowledged indices only with
test checks. Check recovery after a fault and the order of side effects
and cleanup. Refuse wrong forms, maps, static contradictions and invalid
loans in both modes. Compare equal work against handwritten loops.

## 5. Scope of an acknowledgement

An acknowledgement can cover a single subscript. The default access
continues to be checked.
