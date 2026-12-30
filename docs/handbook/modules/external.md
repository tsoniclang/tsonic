---
title: "Declaring an outside function"
description: "Import a native file and describe what its function takes, returns and does. Keep one declaration for each target."
spec: ["BOUNDARIES.md", "RESOURCES.md"]
---

## Write the signature

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

If the [platform reader](packages.md#find-the-owner-of-a-name) can describe a library operation, import it directly. Use `declare function` when you supply the implementation in another language yourself. The declaration has a signature and ends in a semicolon. The rest of the program calls it like an ordinary function.

A native file is an ordinary import. Its path includes the extension `.js`, `.mojo`, `.cs` or `.rs`. A module that imports one works only on that target, so give it the [suffix of the target](targets.md).

For a symbol in an archive, a runtime key or a raw pointer input, see [Binding a platform operation](platform-bindings.md).

This project removes space from the start and end of a label. Each target has a declaration and an implementation. An application for one target needs only the two files of that target.

`binds` names the imported function. The declaration has its own name. Callers import that name.

### JavaScript

```ts {file="label.js.ts" project="trim" target="js"}
import { trimLabel as host } from "./native/label.js";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any", requires: "nothing",
    reenters: false, fails: false
}));
export declare function trimLabel(label: string): string;
```

The JavaScript file is in a folder of its own. The import path `./label.js` next to `label.ts` would name the Tsonic module.

```js {file="src/native/label.js" project="trim" target="js"}
export function trimLabel(label) {
    return label.trim();
}
```

### Mojo

```ts {file="label.mojo.ts" project="trim" target="mojo"}
import { trimLabel as host } from "./label.mojo";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any", requires: "nothing",
    reenters: false, fails: false
}));
export declare function trimLabel(label: string): string;
```

Put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="trim" target="mojo"}
# Native files of the application.
```

```mojo {file="src/label.mojo" project="trim" target="mojo"}
def trimLabel(label: String) -> String:
    return String(label.strip())
```

### C#

Import the class and name its method in `binds`.

```ts {file="label.csharp.ts" project="trim" target="csharp"}
import { Labels } from "./label.cs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: Labels.trimLabel, thread: "any", requires: "nothing",
    reenters: false, fails: false
}));
export declare function trimLabel(label: string): string;
```

```csharp {file="src/label.cs" project="trim" target="csharp"}
public static class Labels
{
    public static string trimLabel(string text) => text.Trim();
}
```

### Rust

```ts {file="label.rust.ts" project="trim" target="rust"}
import { trimLabel as host } from "./label.rs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any", requires: "nothing",
    reenters: false, fails: false
}));
export declare function trimLabel(label: string): string;
```

```rust {file="src/label.rs" project="trim" target="rust"}
pub fn trimLabel(label: &str) -> String {
    label.trim().to_owned()
}
```

## State what the implementation does

A signature alone tells the compiler nothing about failures or [threads](../concurrency/threads.md). The attribute on `trimLabel` says that this operation works on any thread and requires no extra check by its caller. It calls no Tsonic code and cannot fail for a string.

The compiler checks that the contract fits the declaration and that each caller obeys it. The author of the [native file](native-files.md) is responsible for making the promises true.

## Test it from the program

The application imports `./label.ts` on every target. The compiler takes the file with the suffix of the target it builds for. The example checks the returned text.

```ts {file="main.ts" project="trim"}
import { trimLabel } from "./label.ts";

export function main(): void {
    const name = trimLabel("  Rice  ");
    if (name !== "Rice") {
        throw new Error("Extra space in label");
    }
}
```

```json {file="tsonic.json" project="trim"}
{ "main": "src/main.ts", "targets": ["js", "mojo", "csharp", "rust"] }
```

```sh {project="trim"}
npx tsonic check
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="trim" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="trim" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The program finishes without printing anything. A source library alone can be checked before it has an executable. Test it in a program as well so the target checks the native file.

## Read the rules for a function

State the thread for each external function. If you omit `requires` on an ordinary native declaration, callers must acknowledge the [unchecked operation](unsafe.md). Use `requires: "nothing"` only with evidence that every input in the signature is safe. Other facts have conservative defaults. For instance, omit `fails` when the operation may throw. An outside error enters the program as an [`Error`](../errors/throwing.md).

| Field | Meaning |
| --- | --- |
| `binds` | The imported function, class or method that implements the declaration |
| `thread` | `"program"` for the program thread, `"any"` for any thread, or an object naming the input that determines the thread |
| `requires` | `"nothing"` for an ordinary call, or a condition for an [unsafe call](unsafe.md) |
| `fails` | The call can throw unless this is false |
| `ends` | False for a call that never returns to its caller |
| `reenters` | The implementation can call back into the program before returning unless this is false |
| Second argument to `attr` | A map from parameter names to their `native` attributes |
| `receiver` | The same information for the object of a method |
| `result` | Callback rules for the inputs of a returned function |

If a name has several [overloads](../functions/overloads.md), each needs its own attribute immediately before it. The callers of this example pass either a number or a string. JavaScript uses one function for both declarations.

```ts {file="tag.js.ts" project="tags" target="js"}
import { tag as host } from "./native/tag.js";
import { attr, native } from "lang:attributes";

attr(native({ binds: host, thread: "any", requires: "nothing" }));
export declare function tag(value: string): string;

attr(native({ binds: host, thread: "any", requires: "nothing" }));
export declare function tag(value: int32): string;
```

```js {file="src/native/tag.js" project="tags" target="js"}
export function tag(value) { return "#" + value; }
```

Mojo and Rust use two functions with different names. An import of a Mojo name with two overloads of equal length would be ambiguous.

```ts {file="tag.mojo.ts" project="tags" target="mojo"}
import { tagText, tagNumber } from "./tag.mojo";
import { attr, native } from "lang:attributes";

attr(native({ binds: tagText, thread: "any", requires: "nothing" }));
export declare function tag(value: string): string;

attr(native({ binds: tagNumber, thread: "any", requires: "nothing" }));
export declare function tag(value: int32): string;
```

```mojo {file="src/__init__.mojo" project="tags" target="mojo"}
# Native files of the application.
```

```mojo {file="src/tag.mojo" project="tags" target="mojo"}
def tagText(value: String) -> String:
    return "#" + value

def tagNumber(value: Int32) -> String:
    return "#" + String(value)
```

```ts {file="tag.rust.ts" project="tags" target="rust"}
import { tagText, tagNumber } from "./tag.rs";
import { attr, native } from "lang:attributes";

attr(native({ binds: tagText, thread: "any", requires: "nothing" }));
export declare function tag(value: string): string;

attr(native({ binds: tagNumber, thread: "any", requires: "nothing" }));
export declare function tag(value: int32): string;
```

```rust {file="src/tag.rs" project="tags" target="rust"}
pub fn tagText(text: &str) -> String { format!("#{text}") }

pub fn tagNumber(n: i32) -> String { format!("#{n}") }
```

A C# class can have both overloads under one name. The compiler chooses by the parameter types of the declaration.

```ts {file="tag.csharp.ts" project="tags" target="csharp"}
import { Tags } from "./tag.cs";
import { attr, native } from "lang:attributes";

attr(native({ binds: Tags.tag, thread: "any", requires: "nothing" }));
export declare function tag(value: string): string;

attr(native({ binds: Tags.tag, thread: "any", requires: "nothing" }));
export declare function tag(value: int32): string;
```

```csharp {file="src/tag.cs" project="tags" target="csharp"}
using System.Globalization;

public static class Tags
{
    public static string tag(string text) => "#" + text;

    public static string tag(int value) =>
        "#" + value.ToString(CultureInfo.InvariantCulture);
}
```

```ts {file="main.ts" project="tags"}
import { tag } from "./tag.ts";

export function main(): void {
    if (tag(4) !== "#4") {
        throw new Error("Number label");
    }
    if (tag("rice") !== "#rice") {
        throw new Error("Text label");
    }
}
```

List the targets you have written the files for.

```json {file="tsonic.json" project="tags"}
{ "main": "src/main.ts", "targets": ["js", "mojo", "csharp", "rust"] }
```

```sh {project="tags"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="tags" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="tags" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

## Describe what crosses the boundary

A library that requires `takes: plain` accepts numbers, truth values, texts, handles, functions and unions of these. It cannot take a record yet. For example, a .NET `List<int32>` can store a number, but `List<{ x: int32 }>` cannot yet store the record. Each side needs its own copy of the record, including its nested fields.

| Field of an input | Meaning |
| --- | --- |
| `escapes` | For a [borrow](../ownership/ownership.md), `"no"` or `"result"`. The latter also needs a matching origin in the result type. |
| `writes` | Two actions on a `mut` argument, first on success, then on error. Each is `"none"`, `"contents"` or `"replace"`. |
| `keeps` | Whether the implementation can retain a copied or owned input after return |
| `requires` | `"minimum"` excludes the smallest value of a signed integer type |
| `values` | Allowed constant texts, numbers or booleans |
| `calls` | When a callback can run and whether it can run repeatedly or overlap itself |
| `accepts` | How errors thrown by the callback are handled |

A missing fact about a write means the entire value could change. A missing fact about keeping an owned value means the call may keep it. If the compiler lacks a required fact, such as where a borrow goes, it refuses the declaration. Use [a native file](native-files.md) to see a callback contract in action.
