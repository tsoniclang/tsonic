# How the compiler uses Tsonic

[Documentation](../README.md) / [Rebuilding](rebuild.md) / [Design](../../compilers/shared/design/HLD.md)

The compiler is a Tsonic program. The released compiler, version 0.2.0, checks and compiles it, so its source follows the ownership and type rules of that version. This page shows which features of the language the source uses, and for what. Section 2 of the [high-level design](../../compilers/shared/design/HLD.md) lists the folders, and the [low-level design](../../compilers/shared/design/legacy/lld/README.md) lists the files.

## Stages

| Stage | Folder | Result |
| --- | --- | --- |
| Read | `syntax` | the tree of each module |
| Resolve | `names` | what each name refers to |
| Declare | `types`, `signatures` | the types of all declarations |
| Type | `typing` | the meaning of each expression in one body |
| Lower | `lowering`, `core` | the operations of the body, in the order in which they run |
| Verify | `flow`, `verify` | the ownership rules hold, and each release has its place |
| Close | `instances`, `evaluate`, `program` | functions with their type arguments, and constants |

`project` takes the input and runs the stages. `public` gives the result to a caller in JavaScript. A backend asks the shared compiler for a [selection](../../compilers/shared/design/legacy/lld/24-native-targets.md#2-selection) from the checked program.

A file imports only from its own folder and from the folders before it in the list of the design. `test/architecture` checks this. The rules are in `rules.ts` there, and a backend checks its own folders with them.

## An id knows its table

All rows are in tables, and a row refers to another one by its position. The type of the row is part of the type of the id. Here is [`Id`](../../compilers/shared/src/base/identity/id.ts) as used by the compiler. The compiler calls its internal type for automatic copying `ImplicitlyCopyable`. In a Tsonic program, import `Copy` from `lang:capabilities`.

```ts
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

// The row type distinguishes equal positions in unrelated tables at compile time.
export class Id<Row> implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }

    same(other: Id<Row>): boolean {
        return this.position === other.position;
    }
}
```

`Id<Slot>` and `Id<Place>` hold the same number and are different types, so the position of a slot cannot be used in the table of places. The type argument has no field and costs nothing in the output.

[`Arena`](../../compilers/shared/src/base/identity/arena.ts) gives a new id to each row that it stores. [`Table`](../../compilers/shared/src/base/identity/table.ts) holds further facts about rows of an arena. Its `at` lends the value. Its `exchange` installs a new value and returns the old one.

```ts
export class Table<Key, Value> {
    private facts: List<Value>;

    constructor() {
        this.facts = createList<Value>();
    }

    count(): uint32 {
        return rowCount(this.facts);
    }

    append(this: mut<Table<Key, Value>>, value: owned<Value>): void {
        appendRow(this.facts, move(value));
    }

    // Only the unpublished suffix of a speculative pass may be discarded.
    pop(this: mut<Table<Key, Value>>): origins<Value, this> {
        return popRow(this.facts);
    }

    at(key: Id<Key>): borrow<Value, this> {
        return rowAt(this.facts, key.position);
    }

    exchange(this: mut<Table<Key, Value>>, key: Id<Key>, value: owned<Value>): origins<Value, this> {
        return exchangeRow(this.facts, key.position, move(value));
    }
}
```

## A union for each kind of row

The [operations of a body](../../compilers/shared/src/core/operations/operation.ts) form a union of classes in six groups.

```ts
export type Operation = Transfer | Compute | Build | Parts | Call | Control;
```

`is<T>` selects a class. The [body walk](../../compilers/shared/src/core/bodies/walk.ts) handles each control operation that affects the walk and passes the rest to `ordinary`.

```ts
export function control(operation: Operation): Scope | Choose | Loop | Protect | Leave | Advance | Sequential {
    if (is<Scope>(operation)) {
        return operation;
    }
    if (is<Choose>(operation)) {
        return operation;
    }
    if (is<Loop>(operation)) {
        return operation;
    }
    if (is<Protect>(operation)) {
        return operation;
    }
    if (is<Leave>(operation)) {
        return operation;
    }
    if (is<Advance>(operation)) {
        return operation;
    }
    return ordinary(operation);
}
```

The parameter of `ordinary` excludes all six cases. For example, omitting the `Advance` check would leave a possible end block unhandled. The call to `ordinary` would fail to type check.

A set of names without data is a class with a label and one constant for each name, for example `localSlot`, `temporarySlot` and `resultSlot` in [`SlotUse`](../../compilers/shared/src/core/storage/slot.ts). `same` compares the labels.

## Absence is a value

A function that may find nothing returns a type with `null`, and the caller has to test it. [`Facts.get`](../../compilers/shared/src/flow/facts.ts) can return a fact at position zero. The comparison in `sameFact` treats two missing facts as equal and compares positions only when both facts are present.

```ts
export function sameFact<V>(left: Id<V> | null, right: Id<V> | null): boolean {
    if (left === null) {
        return right === null;
    }
    return right !== null && left.same(right);
}
```

## One walk, several rules

Typing and verification ask what holds at a point of a body. [`Facts<K, V>`](../../compilers/shared/src/flow/facts.ts) stores this for keys of any type. It writes each change to a log. To check the second arm of a branch it goes back to the state before the first one with `undo(mark)`, and it does not copy the state.

[`Forward<K, V>`](../../compilers/shared/src/verify/checks/forward.ts) walks over a body in the order in which it runs, with its branches, loops, handlers and finalizers. What an operation does to the facts is decided by an implementation of the interface [`Rule<K, V>`](../../compilers/shared/src/verify/effects/rule.ts):

| Rule | Facts |
| --- | --- |
| [`Ownership`](../../compilers/shared/src/verify/checks/ownership.ts) | which places hold a value, and what each exit has to release |
| [`Loans`](../../compilers/shared/src/verify/checks/loans.ts) | which loans each slot holds, and which of them are broken |
| [`Suspension`](../../compilers/shared/src/verify/releases/suspension.ts) | which values live across an `await` or a `yield` |
| [`Calls`](../../compilers/shared/src/verify/checks/scan.ts) | which failures can leave the function |

A rule does not look for the next operation, and the walk does not know what a rule means.

## Ownership of a result

[`Table.append`](../../compilers/shared/src/base/identity/table.ts) borrows the table for change with `mut`. It takes the new value with `owned` and passes it to the list with `move`.

See the [table implementation](#an-id-knows-its-table) above. After `appendRow` takes the value, `append` can no longer read it.

A trial of an overload uses the same mechanism as a branch. It works on the rows and facts of the body, and what it added is removed if the overload is not chosen.

No cleanup method is needed in the source. All of its storage ends with its owner.

## Limits

The input sets limits for the size of the source, the work of the analysis and the evaluation of constants. Each part charges for the rows that it visits, before the visit or directly after it. If a limit is reached, the check ends with this limit as its result and without findings. So the cost is bounded for every input, and the unit of each charge is part of the design.

## Work that belongs to the host

Text, bytes, exact arithmetic and growing lists come from modules whose names begin with `platform/`. The [platform catalog](../../compilers/shared/src/platform/catalog.ts) declares the external operations and states which can fail, what they change and what they keep. The checks of the callers rely on these facts. [`bootstrap/declarations.mjs`](../../compilers/shared/bootstrap/declarations.mjs) reads the catalog and [`bootstrap/node.mjs`](../../compilers/shared/bootstrap/node.mjs) supplies the implementations for Node.

## The interface

[`index.ts`](../../compilers/shared/src/index.ts) exports functions that a caller in JavaScript uses to describe a project, check it and read the result. The result has one of four forms: a program, findings, a mistake in the input, or a limit that was reached. The [frontend API](frontend.md) describes them.

## A new file

A file is added to the design first, in the table of its part. Then it gets an entry in [`bootstrap/sources.mjs`](../../compilers/shared/bootstrap/sources.mjs), which is the input of the build, and in the [inventory of the tests](../../compilers/shared/test/architecture/inventory.ts). `node scripts/build.mjs` compiles the source, and `npm test` runs all tests. The [rebuild guide](rebuild.md) describes the starting compiler.
