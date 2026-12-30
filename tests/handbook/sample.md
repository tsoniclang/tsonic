# Sample for the handbook tool

One example for each kind of block. It is no page of the handbook.

```ts {file="price.ts" call='[price("pear"), price("fig")]' gives="[95, null]"}
export function price(name: string): int32 | null {
    return name === "pear" ? 95 : null;
}
```

```ts {file="share.ts" call="share(48, 0)" throws="Division by zero"}
export function share(total: int32, count: int32): int32 {
    return total / count;
}
```

```ts {file="steps.ts" call="[...steps()]" gives="[1, 2, 3]"}
import { Sequence } from "lang:sequences";

export function* steps(): Sequence<int32> {
    yield 1;
    yield 2;
    yield 3;
}
```

```ts {file="later.ts" call="await later(4)" gives="8"}
export async function later(value: int32): Task<int32> {
    return value * 2;
}
```

```ts {file="hello.ts" prints="Hello\n"}
import { console } from "js:console";

export function main(): void {
    console.log("Hello");
}
```

```ts {file="unused.ts" result="compiles"}
export function twice(value: int32): int32 {
    return value + value;
}
```

```ts {file="count.ts" refused="BODY02"}
export function count(): int32 {
    const size: uint32 = 3;
    return size;
}
```

```errors
return size;
       ^ BODY02 expected int32 found uint32 The value does not have the type that this place asks for.
```

```ts {file="scale/unit.ts" project="scale"}
export declare function unit(): string;
```

```ts {file="scale/unit.js.ts" project="scale" target="js"}
export function unit(): string {
    return "m";
}
```

```ts {file="scale/unit.mojo.ts" project="scale" target="mojo"}
export function unit(): string {
    return "m";
}
```

```ts {file="scale/unit.csharp.ts" project="scale" target="csharp"}
export function unit(): string {
    return "m";
}
```

```ts {file="scale/unit.rust.ts" project="scale" target="rust"}
export function unit(): string {
    return "m";
}
```

```ts {file="label.ts" project="scale" call="label(3)" gives="'3 m'"}
import { unit } from "./scale/unit.ts";

export function label(size: int32): string {
    return `${size} ${unit()}`;
}
```

```json {file="tsonic.json" project="shop"}
{ "main": "src/main.ts", "targets": ["js", "mojo", "csharp", "rust"] }
```

```ts {file="main.ts" project="shop"}
export function main(): void {}
```

```sh {project="shop"}
npx tsonic check
npx tsonic build
```

```sh {project="fresh"}
npx tsonic new
npx tsonic build
```
