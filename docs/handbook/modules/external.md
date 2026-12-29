---
title: "Declaring an outside function"
description: "Describe what a function takes, what it returns and what it can do. Give the implementation to the target in a separate file."
spec: ["BOUNDARIES.md", "RESOURCES.md"]
---

## Write the signature

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

If the [platform reader](packages.md#find-the-owner-of-a-name) can describe a library operation, import it directly. Use `declare function` when you supply the implementation in another language yourself. The declaration has a signature and ends in a semicolon. The rest of the program calls it like an ordinary function.

For a symbol in an archive, a runtime key or a raw pointer input, see [Binding a platform operation](platform-bindings.md).

For the C# or Rust version of each project, use the [C#](../csharp/native-files.md)
or [Rust](../rust/native-files.md) setup. Choose just that target in
`tsonic.json`. Keep the annotated Tsonic declarations and the caller.
Use the implementation for that target and the corresponding
[platform run command](../command-line/build.md).

This project removes space from the start and end of a label. Put the annotated declaration and implementation for your target together in `src`.

```ts {file="label.ts" project="trim"}
import { attr, native } from "lang:attributes";
attr(native({
    thread: "any", requires: "nothing", reenters: false, fails: false
}));
export declare function trimLabel(label: string): string;
```

```js {file="src/label.mjs" project="trim" target="js"}
export function trimLabel(label) {
    return label.trim();
}
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="trim" target="mojo"}
# Native files of the application.
```

```mojo {file="src/label.mojo" project="trim" target="mojo"}
def trimLabel(label: String) -> String:
    return String(label.strip())
```

C# file `src/label.cs`

```csharp {file="src/label.cs" project="trim" target="csharp"}
public static class label
{
    public static string trimLabel(string text) => text.Trim();
}
```

Rust file `src/label.rs`

```rust {file="src/label.rs" project="trim" target="rust"}
pub fn trimLabel(label: &str) -> String {
    label.trim().to_owned()
}
```

## State what the implementation does

A signature alone tells the compiler nothing about failures or [threads](../concurrency/threads.md). The attribute on `trimLabel` says that this operation works on any thread and requires no extra check by its caller. It calls no Tsonic code and cannot fail for a string.

The compiler checks that the contract fits the declaration and that each caller obeys it. The author of the [native file](native-files.md) is responsible for making the promises true.

## Test it from the program

The application imports the Tsonic module. JavaScript uses the export of the same name. Mojo uses the function of that name in `label.mojo`. The example checks the returned text.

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
| `thread` | `"program"` for the program thread, `"any"` for any thread, or an object naming the input that determines the thread |
| `requires` | `"nothing"` for an ordinary call, or a condition for an [unsafe call](unsafe.md) |
| `fails` | The call can throw unless this is false |
| `ends` | False for a call that never returns to its caller |
| `reenters` | The implementation can call back into the program before returning unless this is false |
| Second argument to `attr` | A map from parameter names to their `native` attributes |
| `receiver` | The same information for the object of a method |
| `result` | Callback rules for the inputs of a returned function |

If a name has several [overloads](../functions/overloads.md), each needs its own rule. Place the attribute immediately before each declaration. JavaScript uses one function for both declarations. Mojo uses two overloads. Their callers can pass either a number or a string.

```ts {file="tag.ts" project="tags"}
import { attr, native } from "lang:attributes";
attr(native({ thread: "any", requires: "nothing" }));
export declare function tag(value: string): string;
attr(native({ thread: "any", requires: "nothing" }));
export declare function tag(value: int32): string;
```

```js {file="src/tag.mjs" project="tags" target="js"}
export function tag(value) { return "#" + value; }
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="tags" target="mojo"}
# Native files of the application.
```

```mojo {file="src/tag.mojo" project="tags" target="mojo"}
def tag(value: String) -> String:
    return "#" + value

def tag(value: Int32) -> String:
    return "#" + String(value)
```

In C# a method and its containing class cannot share the same name.
Put the files of this example under `src/chapter/`, including `tag.ts` and `main.ts`. Set `main` to `src/chapter/main.ts`.
The folder makes the class name `chapter_tag`. In Rust keep the files in
`src` and number additional overloads in declaration order, starting with
`_1` for the second declaration.

C# file `src/chapter/tag.cs`

```csharp {file="src/chapter/tag.cs" project="tags" target="csharp"}
using System.Globalization;

public static class chapter_tag
{
    public static string tag(string text) => "#" + text;

    public static string tag(int value) =>
        "#" + value.ToString(CultureInfo.InvariantCulture);
}
```

Rust file `src/tag.rs`

```rust {file="src/tag.rs" project="tags" target="rust"}
pub fn tag(text: &str) -> String { format!("#{text}") }

pub fn tag_1(n: i32) -> String { format!("#{n}") }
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

The settings below apply to the JavaScript and Mojo examples. For C#
use the entry above with `"targets": ["csharp"]`. For Rust use the same
entry as below with `"targets": ["rust"]`.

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
