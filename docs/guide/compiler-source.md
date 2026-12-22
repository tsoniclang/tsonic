# How the compiler uses Tsonic

[Compiler guide](../README.md) / [Build it](rebuild.md) / [Verification by case](verification.md)

The compiler checks its own source. The same [type arguments](../handbook/README.md),
ownership checks and required cleanup that apply to an application also
apply to the compiler. These examples follow one operation from storage
to a public read.

## One column, two operation kinds

A `break` and a `continue` both need a jump destination. The checker stores
a common header for each operation and puts additional data in a column
for the appropriate payload type. Two columns can each have a row zero.
A row number alone cannot identify a payload.

[The kind declarations](../../src/check/action-kinds.ts) give both the
typed tags and the compile-time bounds a single source of truth.

```ts
export const codeBreak: uint32 = 5;
export const actBreak = new ActionKind(codeBreak);
export const codeContinue: uint32 = 6;
export const actContinue = new ActionKind(codeContinue);
```

[Column](../../src/check/action-columns.ts) takes one type and two
compile-time unsigned integers. Here is its storage and selection logic,
with the other methods omitted.

```ts
class Column<Value, First extends comptime<uint32>, Last extends comptime<uint32>> {
    private rows: List<Value> | null;

    constructor() { this.rows = null; }

    accepts(kind: ActionKind): boolean {
        return kind.inRange(First, Last);
    }
}
```

[Actions](../../src/check/operations.ts) creates the column with
`new Column<Jump, codeBreak, codeContinue>()`. The generated check uses
the literal endpoints 5 and 6. The only field in the generated column is
`rows`. A third kind with code 7 fails the inclusive range check.

| Step | What the checker does |
| --- | --- |
| Prepare | Check the kind and allocate the typed list on its first write. |
| Record | Append the jump payload, remember the kind in the undo history and put the row position in the header. |
| Read | Validate the header kind against the column and borrow the selected row. A write requires a separate mutable grant. |
| Rewind | Pop history back to the trial mark, removing each last payload from its original column. Earlier positions stay valid. |

Across 47 columns this removes 94 endpoint fields per owner. There are
115 operation kinds. Several share a payload shape and some have no
payload. The [storage test](../../test/check/trial-storage.test.ts)
checks a projection at the right row in the wrong column, then grows
and rewinds 4,096 rows three times.

## Look up a name once the index is proved

A successful check creates [three name tables](../../src/checked/use-kinds.ts)
for 130 syntax forms, 115 operations and 45 header roles. The tables live
on the published program. Looking up a syntax name follows this path.

```ts
const index = Fin.from<130>(form.ordinal());
if (index === null) throw new Error("Unknown syntax form");
return this.forms[index];
```

A `Fin<130>` is a valid index for `FixedArray<string, 130>`. The emitted
JavaScript checks the upper bound once and reads the element directly.
The [inventory check](../../test/architecture/seed.test.ts) independently
matches every declared ordinal to its public spelling.

The [primitive type cache](../../src/types/formation.ts) uses the same
pattern with 15 unsigned slots. Zero means the slot is vacant. A stored
value of one denotes type ID zero. Collections whose sizes depend on
the input still grow dynamically.

## Read the right answer

[Outcome](../../src/checked/outcome.ts) owns one of four result types.
The checker narrows the stored answer before it lends out a payload.

```ts
type Answer = CheckedProgram | Diagnostics | InputIssues | LimitIssue;
```

For instance, `is<CheckedProgram>(answer)` selects the accepted case.
An attempt to read a program from a rejected outcome throws. The private
receiver check happens before narrowing. A valid handle from another
program still fails the [authority check](../../src/checked/references.ts).

Reference validation returns `uint32 | ReferenceIssue`. A successful
lookup returns a number directly. A position of zero works because the
caller tests `is<ReferenceIssue>(result)` instead of relying on truthiness.

## What happens on a failed preview

The checker may visit arguments while considering an overload.
[Argument preview](../../src/check/argument-preview.ts) enters preview
mode, walks the arguments and restores established places when needed.
A `finally` block leaves preview mode on both success and failure. The
caller still decides whether to rewind changes and settle diagnostics.

## When a constant can be shared

Suppose a method returns `this.code === other.code`. A compiler that
builds a record for every use of a constant can allocate a fresh object
for each comparison. The JS target can instead emit a private constant
once per module. The following is the shape of the generated code.

```js
const comparisonTag = { code: 42 };
function matches(receiver, other) {
    return receiver.code === other.code;
}
function check(value) {
    return matches(value, comparisonTag);
}
```

The target checks a direct call with one read argument and a complete
method body consisting of a field equality or inequality. The record
must be implicitly copyable, with readonly scalar fields and no cleanup
obligation. Returning a constant to a caller or passing it through a
provider takes the ordinary path. A JavaScript caller changing a returned
object cannot change later comparisons.

See [the measurements](verification.md#costs) and the
[rebuild procedure](rebuild.md#starting-compiler).
