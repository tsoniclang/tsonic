---
title: "Project settings"
description: "Keep paths and targets in tsonic.json. Keep package versions in the file your package manager reads."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/16-our-libraries.md"]
---

## Start with the target

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

Put `tsonic.json` in the folder where you run the command. The only required field is `targets`. This file defines a library for two targets. The launcher runs both backends in order. The compiler looks for its sources under `src`.

```json {file="tsonic.json" project="source"}
{ "targets": ["js", "mojo", "csharp", "rust"] }
```

```ts {file="index.ts" project="source"}
export function metres(km: int32): int32 { return km * 1000; }
```

```sh {project="source"}
npx tsonic check
```

Each target appears once. A target name uses lower-case letters, digits and hyphens. For an installed library add a [package name](writing-libraries.md).

## Set the entry and the output folder

Give `main` the path of the entry source from the package root. Output normally goes to `out/{target}`. The placeholder `{target}` expands to `js`, `mojo`, `csharp` or `rust`.

```json {file="tsonic.json" project="app"}
{
    "targets": ["js", "mojo", "csharp", "rust"],
    "main": "src/orders.ts",
    "output": "build/{target}"
}
```

```ts {file="orders.ts" project="app"}
export function main(): void {}
```

```sh {project="app"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="app" target="js"}
node build/js/start.mjs
```

The Mojo command writes sources in `build/mojo`. To make an executable, [change the compiler paths](../command-line/build.md#change-the-output-location) to use that folder.

On C# the output is `build/csharp`. Check that the SDK compiles that
directory once. On Rust use `path = "build/rust/main.rs"` for the
binary in `Cargo.toml`. See [changing the output location](../command-line/build.md#change-the-output-location).

Keep output separate from source. Output must stay in the package and cannot be its root. The [build command](../command-line/build.md) takes responsibility for replacing this folder.

## Give one target its own settings

Use an object in place of the list. Settings inside `js` apply only to JavaScript. Settings inside `mojo` apply only to Mojo. Each target's output path overrides the common one.

```json {file="tsonic.json" project="preview" target="js"}
{
    "targets": { "js": { "output": "preview", "worker": false } },
    "output": "build/{target}",
    "main": "src/preview.ts"
}
```

For Mojo, use this `tsonic.json`.

```json {file="tsonic.json" project="preview" target="mojo"}
{
    "targets": { "mojo": { "output": "preview" } },
    "output": "build/{target}",
    "main": "src/preview.ts"
}
```

For C#, use this `tsonic.json`.

```json {file="tsonic.json" project="preview" target="csharp"}
{
    "targets": { "csharp": { "output": "preview" } },
    "output": "build/{target}",
    "main": "src/preview.ts"
}
```

For Rust, use this `tsonic.json`.

```json {file="tsonic.json" project="preview" target="rust"}
{
    "targets": { "rust": { "output": "preview" } },
    "output": "build/{target}",
    "main": "src/preview.ts"
}
```

```ts {file="preview.ts" project="preview"}
export function main(): void {}
```

```sh {project="preview"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="preview" target="js"}
node preview/start.mjs
```

In each example only one backend writes to `preview`. With multiple targets choose a separate output directory for each. See [JavaScript](../javascript/build.md), [Mojo](../mojo/build.md), [C#](../csharp/build.md) and [Rust](../rust/build.md) for settings specific to each backend.

## Choose where files go

The following settings put the sources and output under separate folders. The source path counts from the package. The entry is written with the source folder included.

```json {file="tsonic.json" project="paths"}
{
    "targets": ["js", "mojo", "csharp", "rust"],
    "source": "src/kiosk",
    "main": "src/kiosk/main.ts",
    "files": "{path}.{target}"
}
```

```ts {file="kiosk/main.ts" project="paths"}
export function main(): void {}
```

```sh {project="paths"}
npx tsonic check
```

| Setting | Meaning when present |
| --- | --- |
| `name` | The name clients use to import a library |
| `internal` | [Modules visible only inside the package](writing-libraries.md) |
| `slash` | [Module and export](package-settings.md) that read slash literals in this package. |
| `autoImport` | [Modules available without explicit imports](packages.md#make-names-available-in-every-file). The list replaces `["lang:defaults"]`. |
| `source` | Directory containing the modules, normally `src` |
| `files` | Pattern for a [file specific to a target](targets.md) |
| `output` | Directory for generated files |

## Correct an invalid setting

Use UTF-8 JSON. Leave out an optional field to accept its default. The reader rejects comments, trailing commas and `null` with `SET01`. A repeated or unknown key gives `SET02`. A missing target list or a value of the wrong kind gives `SET03`. Each finding points into the file.

Write dependency versions in `package.json` for JavaScript. The Tsonic settings describe how to build the source, independently of those versions.
