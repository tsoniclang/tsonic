# Ownership and origins

[Compiler guide](../README.md) / Write Tsonic

**A place is a specific storage location.** Start with a binding and follow stored fields, fixed elements and existing loans. A move changes who owns a value. A borrow changes who can use a place for a time.

## Select a contract

| Written form | What the callee gets | Caller responsibility |
| --- | --- | --- |
| `item: T` | Shared read access | Keep the value available during the call and any resulting loan. |
| `item: mut<T>` | Exclusive access to initialized storage | Supply a writable place. The callee must leave it initialized, including on failure. |
| `item: owned<T>` | A mutable owner | Supply a fresh value, a permitted implicit copy, `copy(place)` or `move(place)`. |
| Result `T` | Ownership passes to the caller | Keep, transfer or release it. A returned view still carries its loans. |
| Result `borrow<T>` or `mut<T>` | Access to existing storage | Preserve its backing for the life of the result. |

Write ordinary arguments at a call site. Put the access request in the signature. `let` allows replacement and exclusive access. `const` allows reading and transfer of an owner. A read parameter cannot be moved.

## Values, identity and copies

```ts
class Point implements ImplicitlyCopyable {
    x: int32;
    constructor(x: int32) { this.x = x; }
}

@reference
class Camera {
    online: boolean;
    constructor(online: boolean) { this.online = online; }
}
```

Classes are values by default. Both declarations use `new`. Copying an eligible `Point` gives independent fields. A `Camera` has identity and a single owner by default. Moving it preserves that identity. To share ownership explicitly use [`Shared<T>`](resources.md#shared-ownership).

| Capability | Consequence |
| --- | --- |
| `Movable` | An owner can transfer responsibility. A move leaves the source unavailable until reinstalled. |
| `Copyable` | `copy(x)` constructs another value. A copy of a shared handle retains the same payload. |
| `ImplicitlyCopyable` | A binding or argument may copy without an explicit operation. Scalars qualify. Value classes opt in and must have eligible components. |

A value with an exclusive loan, custom cleanup or mandatory completion cannot gain implicit structural copying. Generic fields propagate restrictions. In [Points](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/points.ts), `Pair<T>` requires an implicitly copyable `T`. Changing the two copied coordinates leaves the input intact.

## Returned locations

```ts
function quieter(levels: mut<Levels>): mut<int32> {
    return levels.left < levels.right ? levels.left : levels.right;
}

function balance(levels: mut<Levels>, step: int32): void {
    let channel: mut<int32> = quieter(levels);
    channel += step;
}
```

For `left = 3`, `right = 8` and `step = 2`, expect `left = 5` and `right = 8`. On a tie the conditional selects the right channel. The compiler can infer the only eligible source, `levels`. The chosen field is known at runtime. [Source](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/levels.ts) · [Calling convention](javascript.md#passing-and-returning-locations)

When a result can refer to either of two inputs, spell out the set.

```ts
function select(a: mut<int32>, b: mut<int32>, first: boolean): mut<int32, a | b> {
    return first ? a : b;
}
```

Both candidates must remain valid. Named origins refer to the actual parameters, including `this` when eligible. A temporary local cannot back a result that outlives the function.

### Aliasing and reborrowing

- Two writable arguments can select disjoint direct value fields such as `p.red` and `p.green`. The same field twice, or a field and its containing owner, overlap.
- Distinct known valid constant indices into the same fixed array can establish disjointness. Two independently bounded runtime indices can still be equal.
- Passing a mutable view temporarily lends its permission. While a child loan is live, the parent cannot use the overlapping place in a conflicting way. Returning a child loan can extend that interval.
- Moving an allowed field leaves a hole. Restore it on every path that requires a complete value. The checker tracks the moved field separately from intact siblings.

## Payload or whole slot

```ts
function bump(n: mut<int32>): void { n += 1; }
function clear(n: mut<int32 | null>): void { n = null; }

function update(n: mut<int32 | null>): void {
    if (n === null) return;
    bump(n);
    clear(n);
}
```

After the test, the first call addresses the integer payload. The second addresses the original union slot and can remove the integer. Another `bump(n)` after `clear` would need a fresh presence test. A target gets both the narrowed type and the storage type.

## Stored views and replacement

```ts
class Column {
    value: mut<int32>;
    constructor(value: mut<int32>) { this.value = value; }

    add(this: mut<Column>, amount: int32): void {
        this.value += amount;
    }
}
```

Constructing `new Column(row[index])` binds a view to the checked element. Later `add` writes through the view. The element remains in the row. Replacing the *containing view* would install a different backing. That replacement must satisfy the destination's full lifetime on every path. A helper cannot store a view of its own short-lived local into a caller's longer-lived slot.

For independently borrowed fields, give each path its own source. The names on the stored fields refer to constructor inputs. The result map refers to inputs of `pair`.

```ts
class StereoView {
    left: borrow<Camera, a>;
    right: borrow<Camera, b>;
    constructor(a: Camera, b: Camera) {
        this.left = a;
        this.right = b;
    }
}

function pair(a: Camera, b: Camera): origins<StereoView, { left: a; right: b }> {
    return new StereoView(a, b);
}
```

Origins are compile-time facts. They survive nesting, generic applications and movement of the view. [Column source](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/column.ts) · [Storage rules](../../spec/current/OWNERSHIP.md#views-and-generic-storage)

When a generic `Pair<A, B>` could borrow from either constructor input,
declare the field origins explicitly, for example `origins<A, a>` and
`origins<B, b>`. Transferring a value into a field still preserves the
actual backing of its loans.

## Closures

```ts
function reader(pixel: Pixel): () => int32 {
    return () => pixel.red;
}

function snapshot(value: owned<int32>): () => int32 {
    return move(() => value);
}
```

`reader` carries a loan of its input. `snapshot` transfers its capture when the closure is created. A moved closure consumes captured owners in first lexical use order, once per capture. Moving a captured view preserves its origin restrictions. A closure that owns cleanup needs a final release at a JavaScript boundary.

[Callback and scale](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/transform.ts) · [Owned capture](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/reader.ts) · [Next · Resources and suspension →](resources.md)
