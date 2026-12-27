---
title: "Read a compiler error"
description: "A compiler message gives the file, the location and a code. Start with the first reported problem, correct it and run the check again."
spec: ["LANGUAGE.md", "lld/21-command.md", "lld/01-source-to-signatures.md"]
---

## Locate the problem

Run [check](../command-line/check.md) in the folder that contains `tsonic.json`. The command reports the file, line and column of the problem. A code such as `BODY02` identifies the rule. In the handbook the line and a caret show the same location under the example.

```ts {file="tickets.ts" refused="BODY02"}
export function price(): int32 {
    return "250";
}
```

```errors
return "250";
       ^ BODY02 expected int32 found string The value does not have the type that this place asks for.
```

Read “expected int32 found string” from left to right. The function promises a whole number. The two quotes make the returned value text. The caret points at that text. The compiler never turns a string into a number automatically.

Remove the quotes for a number written in the source. To read a number from text supplied by a user, use [parse](../basics/string-operations.md#read-a-quantity-on-each-line).

```ts {file="tickets.ts" call="price()" gives="250"}
export function price(): int32 {
    return 250;
}
```

## Trace a name to its declaration

An error about an unknown name can indicate a spelling mistake, a missing [import](../modules/imports.md) or a variable outside its [scope](../basics/scope.md). Here the calculation uses a plural name that was never declared.

```ts {file="meals.ts" refused="BIND04"}
export function bill(): int32 {
    const meal = 450;
    return meals * 2;
}
```

```errors
return meals * 2;
       ^ BIND04 "meals" No value with this name is visible here.
```

Use the name from the declaration, with the same case.

```ts {file="meals.ts" call="bill()" gives="900"}
export function bill(): int32 {
    const meal = 450;
    return meal * 2;
}
```

## Read a size and an index

For [an array](../collections/arrays.md) the expected number in INDEX01 is its size. The other number is the position you tried to read. A three-element array has positions 0, 1 and 2.

```ts {file="floors.ts" refused="INDEX01"}
export function floor(): string {
    const floors = ["Entry", "Offices", "Roof"];
    return floors[3];
}
```

```errors
return floors[3];
              ^ INDEX01 expected 3 found 3 The index is outside the collection bounds.
```

Use index 2 for the last element.

```ts {file="floors.ts" call="floor()" gives='"Roof"'}
export function floor(): string {
    const floors = ["Entry", "Offices", "Roof"];
    return floors[2];
}
```

## Distinguish a run-time error

If the position comes from the caller, the compiler can check its type. It may only learn that a position is too large when the program runs. A caller can [catch](../errors/throwing.md) that error.

```ts {file="floors.ts" call="floor(3)" throws="The index is out of range"}
export function floor(position: uint32): string {
    const floors = ["Entry", "Offices", "Roof"];
    return floors[position];
}
```

To report a missing floor without throwing, [check the position](../collections/indexes.md) before the read.

```ts {file="floors.ts" call="[floor(2), floor(3)]" gives='["Roof", null]'}
export function floor(position: uint32): string | null {
    const floors = ["Entry", "Offices", "Roof"];
    const index = Index.from<3>(position);
    if (index === null) { return null; }
    return floors[index];
}
```

## Follow a second location

The command can print a line beginning with `related` directly after the primary message. In this example `move` gives the list to `send`. The function tries to read it again afterwards.

```ts {file="queue.ts" refused="LOCAL01"}
function send(names: owned<string[]>): void {}

export function remaining(): uint32 {
    let names: string[] = ["Lee", "Nia"];
    send(move(names));
    return names.count;
}
```

```errors
return names.count;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Here is how the command reports the two locations.

```text
src/queue.ts:6:12 LOCAL01 This binding may be uninitialized or already
consumed.
  related src/queue.ts:4:9
```

Line 6, column 12 is the invalid read. The related location points to the declaration of `names` on line 4. Between them, line 5 [transfers ownership](../ownership/ownership.md). Read the count before handing over the list.

```ts {file="queue.ts" call="sent()" gives="2"}
function send(names: owned<string[]>): void {}

export function sent(): uint32 {
    let names: string[] = ["Lee", "Nia"];
    const count = names.count;
    send(move(names));
    return count;
}
```

A related line can also point to the call that supplied a type argument. Check the [diagnostic reference](../reference/errors.md) for other causes of the same message.
