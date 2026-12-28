---
title: "Values with an unknown type"
description: "Read a value from a library that cannot tell you its type in advance. Ask for the kind you need and handle a mismatch explicitly."
spec: ["lld/15-iteration-and-async.md", "lld/14-descriptions.md"]
---

## Ask for a string or a boolean

A platform library may supply a value whose type is known only at runtime. Use `Unknown` to represent it. Ask what the value contains before you use it. Here `Unknown.from` supplies sample values without an outside library.

```ts {file="title.ts" call="title()" gives='"Lunch"'}
import { Unknown } from "common:interop";

function readTitle(value: Unknown): string {
    return value.asString() ?? "Untitled";
}

export function title(): string {
    return readTitle(Unknown.from("Lunch"));
}
```

`asString` returns a string or `null`. `asBoolean` does the same for a boolean. Neither interprets the contents of a string as another type.

```ts {file="enabled.ts" call="enabled()" gives="false"}
import { Unknown } from "common:interop";

export function enabled(): boolean {
    const setting = Unknown.from("true");
    return setting.asBoolean() ?? false;
}
```

Unlike TypeScript's `any`, this value does not give you access to arbitrary fields or methods. The program can keep it, copy it and give it to a library. It cannot use `===` to compare two unknowns.

## Ask for an exact number

`asNumber` needs one numeric type argument. A number must fit that type exactly. A fraction cannot become an integer and a string of digits stays a string.

```ts {file="count.ts" call="counts()" gives='"12, -1, -1"'}
import { Unknown } from "common:interop";

function count(value: Unknown): int32 {
    return value.asNumber<int32>() ?? -1;
}

export function counts(): string {
    const whole = count(Unknown.from(12));
    const fraction = count(Unknown.from(1.5));
    const text = count(Unknown.from("12"));
    return `${whole}, ${fraction}, ${text}`;
}
```

A negative zero, infinity or `NaN` fits only a floating point type.

## Tell absence from a type mismatch

An unknown can contain no value. `isAbsent` answers that question. In `Unknown | null` there are two different cases. There may be no result at all, or a result containing no value.

```ts {file="name.ts" call="names()" gives='"Missing, Empty, Tea"'}
import { Unknown } from "common:interop";

function name(value: Unknown | null): string {
    if (value === null) { return "Missing"; }
    if (value.isAbsent()) { return "Empty"; }
    return value.asString() ?? "Wrong type";
}

export function names(): string {
    const empty = Unknown.from(null);
    return name(null) + ", " +
        name(empty) + ", " + name(Unknown.from("Tea"));
}
```

## Give the library one known type

`Unknown.from` takes a string, a boolean, a number, `null` or a [shareable library handle](external-classes.md). It cannot take a union of those types directly.

```ts {file="choice.ts" refused="UNKNOWN01"}
import { Unknown } from "common:interop";

export function setting(text: string | null): Unknown {
    return Unknown.from(text);
}
```

```errors
return Unknown.from(text);
                    ^ UNKNOWN01 Only a text, a truth value, a number, null or a handle of a library that is Sync can become an Unknown. Test a value that can be null first.
```

Check which value you have first. An ordinary object of the program, a list or a function cannot go in. A library could retain it after returning. `Unknown` itself cannot be sent to another thread.

## Read optional preferences

Give defaults to absent preferences and reject malformed ones. This reader distinguishes a missing page size from a size that does not fit. It also narrows the optional caption before passing it on.

```ts {file="preferences.ts" call='[settings(true), settings(false)]' gives='["Tea 20", "Menu 10"]'}
import { Unknown } from "common:interop";

function title(text: string | null): Unknown {
    if (text === null) {
        return Unknown.from(null);
    }
    return Unknown.from(text);
}

function pageSize(input: Unknown): int32 {
    if (input.isAbsent()) { return 10; }
    const size = input.asNumber<int32>();
    if (size === null || size < 1) {
        throw new Error("Invalid size");
    }
    return size;
}

function describe(label: Unknown, size: Unknown): string {
    const name = label.asString() ?? "Menu";
    return `${name} ${pageSize(size)}`;
}

export function settings(saved: boolean): string {
    if (saved) {
        return describe(title("Tea"), Unknown.from(20));
    }
    return describe(title(null), Unknown.from(null));
}
```

Once the reader has chosen a string and an integer, the rest of the application can work with those ordinary types.
