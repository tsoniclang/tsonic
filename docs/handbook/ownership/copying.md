# Copying and identity

## What assignment does

`const b = a` needs a value for `b`. There are three ways to get one.

| Written | Meaning | `a` afterwards |
| --- | --- | --- |
| `const b = a` | An implicit copy, if the type allows it | unchanged |
| `const b = copy(a)` | A copy that you asked for, if the type allows it | unchanged |
| `const b = move(a)` | The value itself | empty |

The result is always two independent values, or one value with a new owner. It is never two names for one object that can be changed through both.

Numbers, booleans and strings are copied implicitly. For a class, you decide.

## Implicit copies

```ts run example() = 1
class Point implements ImplicitlyCopyable {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }
}

export function example(): int32 {
    const a = new Point(1, 2);
    let b = a;
    b.x = 10;
    return a.x;               // 1
}
```

`ImplicitlyCopyable` suits small values such as points, colours and ids. All fields must be implicitly copyable too.

A plain parameter of such a type gets a copy too unless it is [an origin of the result](ownership.md#inside-one-statement), so the function does not see what the caller changes during the call:

```ts run example() = 12
function step(n: mut<int32>): int32 { n += 1; return n; }
function both(before: int32, after: int32): int32 { return before * 10 + after; }

export function example(): int32 {
    let n: int32 = 1;
    return both(n, step(n));  // 1 and 2
}
```

The compiler leaves such a copy out where nobody could notice it.

## Copies by name

`Copyable` allows `copy(x)`. It suits larger values, where a copy should be visible in the code.

```ts run example() = 1
class Style implements Copyable {
    size: int32;
    weight: int32;
    constructor(size: int32, weight: int32) { this.size = size; this.weight = weight; }
}

class Theme implements Copyable {
    title: Style;
    text: Style;
    constructor() { this.title = new Style(1, 700); this.text = new Style(2, 400); }
}

export function example(): int32 {
    let theme = new Theme();
    const old = copy(theme);
    theme.title.size = 9;
    return old.title.size;    // 1
}
```

A copy is made by copying every field. The constructor does not run, and you cannot write your own copy function for this. If you need another kind of copy, write a method with a name.

## Only moves

A class that says nothing can only be moved. This is the right choice for things that exist once: a file, a connection, a large buffer.

```ts fails BODY04
class Buffer {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

export function example(): void {
    const a = new Buffer(1024);
    const b = a;
}
```

```errors
const b = a;
          ^ BODY04 expected ImplicitlyCopyable found Buffer This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

A class with a method for [cleanup](../failure/cleanup.md), or one that [must be finished](../failure/finish.md), cannot be `Copyable`. Two copies would be cleaned up twice.

## Reading needs no copy

A plain parameter of a type without implicit copying reads the caller’s value. Even a large buffer can be lent this way.

```ts run example() = 1024
class Buffer {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

function sizeOf(buffer: Buffer): int32 { return buffer.size; }

export function example(): int32 {
    const buffer = new Buffer(1024);
    return sizeOf(buffer);
}
```

A copy happens where a new owner is needed: in an assignment, in a field, for an `owned<T>` parameter, and for the result of a function.

## Identity

Values have no identity: two points with the same fields cannot be told apart. `@reference` marks a class whose objects are individuals.

```ts run [first(), second()] = [true, false]
@reference
class Camera {
    online: boolean;
    constructor() { this.online = false; }
}

function same(a: Camera, b: Camera): boolean { return a === b; }

export function first(): boolean { const c = new Camera(); return same(c, c); }
export function second(): boolean { const c = new Camera(); const d = new Camera(); return same(c, d); }
```

- `===` asks whether two such objects are the same one.
- An object with identity is never copied, only moved. It stays the same object when it moves.
- It still has one owner. `@reference` does not make it shared. To have several owners, put it into a [`Shared`](../concurrency/shared.md).

## Restrictions

- A class says `implements Copyable` itself. Having copyable fields is not enough.
- Mutable [borrows](views.md) cannot be copied, so a class that holds one is not copyable.
- An array cannot be copied. Neither can a class that has one as a field. Move it, or copy the elements one by one.
- `===` does not work on objects without `@reference`.
