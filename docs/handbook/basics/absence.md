# null and undefined

`null` means that there is no value. `undefined` is another way to write `null`. They are one value with two names, and `null === undefined` is always true.

A type allows a missing value only if it says so.

```ts run [half(8), half(7)] = [4, null]
export function half(n: int32): int32 | null {
    if (n % 2 !== 0) return null;
    return n / 2;
}
```

```ts fails BODY02
export function half(n: int32): int32 {
    if (n % 2 !== 0) return null;
    return n / 2;
}
```

```errors
if (n % 2 !== 0) return null;
                        ^ BODY02 expected int32 found null The value does not have the type that this place asks for.
```

## Testing

Compare with `null`. After the test the compiler knows which case you are in.

```ts run [next(null), next(4)] = [0, 5]
export function next(last: int32 | null): int32 {
    if (last === null) return 0;
    return last + 1;          // last is an int32 here
}
```

Without the test, the value cannot be used.

```ts fails BODY03
export function next(last: int32 | null): int32 {
    return last + 1;
}
```

```errors
return last + 1;
       ^ BODY03 expected Numeric found int32 | null An operand has an incompatible type for this operation. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

There is no `!` to skip the test and no optional chaining with `?.`.

## Fallback

`a ?? b` is `a`, or `b` if `a` is missing. `b` is only evaluated if it is needed.

```ts run [volume(null), volume(0)] = [50, 0]
export function volume(chosen: int32 | null): int32 {
    return chosen ?? 50;
}
```

`0`, `false` and `""` are values, so they are kept.

The right side can also be a call of a function that never comes back.

```ts run [volume(7), 0] = [7, 0]
function fail(text: string): never { throw new Error(text); }

export function volume(chosen: int32 | null): int32 {
    return chosen ?? fail("no volume was chosen");
}
```

`a ??= b` gives the place `a` the value `b` if it is `null`. The place is evaluated once, and `b` only if it is needed.

```ts run example() = 3
export function example(): int32 {
    let chosen: int32 | null = null;
    chosen ??= 3;
    chosen ??= 4;
    return chosen;            // chosen is an int32 here
}
```

A place that is never `null` cannot have it. For an entry of a map, write `if (!ages.has(name)) ages.set(name, 0);`.

```ts fails ASSIGN01
export function example(): int32 {
    let chosen: int32 = 1;
    chosen ??= 3;
    return chosen;
}
```

```errors
chosen ??= 3;
^ ASSIGN01 The place is never null, so the value would never be used. The place always has a value. Write = to replace it.
```

For a `boolean`, `a &&= b` is `if (a) a = b;`, and `a ||= b` is `if (!a) a = b;`.

## Fields

A field with a type that allows `null` still has to be set in the constructor. There are no optional fields.

```ts run example() = 3
class Node {
    value: int32;
    next: int32 | null;       // the position of the next node

    constructor(value: int32, next: int32 | null) {
        this.value = value;
        this.next = next;
    }
}

export function example(): int32 {
    const node = new Node(3, null);
    return node.next ?? node.value;
}
```

The test on a field holds as long as nothing can have changed the field.

```ts fails BODY03
class Slot {
    value: int32 | null;
    constructor() { this.value = null; }
    clear(this: mut<Slot>): void { this.value = null; }
}

export function example(slot: mut<Slot>): int32 {
    if (slot.value === null) return 0;
    slot.clear();
    return slot.value + 1;    // clear may have removed it
}
```

```errors
return slot.value + 1;    // clear may have removed it
       ^ BODY03 expected Numeric found int32 | null An operand has an incompatible type for this operation. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

## Lent values are never missing

`borrow<T>` and `mut<T>` cannot be part of a union. A function that lends something for reading or gives `null` has the result `borrow<T | null>`. See [A place that may be missing](../ownership/places.md#a-place-that-may-be-missing).

## Missing is not the same as empty or moved

- A variable without a value yet is not `null`. Reading it is an error.
- A variable whose value was moved away is not `null` either.
- `int32 | null` has one case for "no value". `int32 | null | null` is the same type.
