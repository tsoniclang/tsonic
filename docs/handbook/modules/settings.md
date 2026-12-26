---
title: "Project settings"
description: "Keep paths and targets in tsonic.json. Keep package versions in the file your package manager reads."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/16-our-libraries.md"]
---

## Start with the target

Put `tsonic.json` in the folder where you run the command. The only required field is `targets`. This file defines a library for both targets. Each command selects its own target. The compiler looks for its sources under `src`.

```json {file="tsonic.json" project="source"}
{ "targets": ["js", "mojo"] }
```

```ts {file="index.ts" project="source"}
export function metres(km: int32): int32 { return km * 1000; }
```

```sh {project="source" target="js"}
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="source" target="mojo"}
pixi run tsonic-mojo check
```

Each target appears once. A target name uses lower-case letters, digits and hyphens. For an installed library add a [package name](writing-libraries.md).

## Set the entry and the output folder

Give `main` the path of the entry source from the package root. Output normally goes to `out/js` or `out/mojo`. The placeholder `{target}` expands to `js` or `mojo`.

```json {file="tsonic.json" project="app"}
{
    "targets": ["js", "mojo"],
    "main": "src/orders.ts",
    "output": "build/{target}"
}
```

```ts {file="orders.ts" project="app"}
export function main(): void {}
```

```sh {project="app" target="js"}
npx tsonic-js build
node build/js/start.mjs
```

For Mojo, run these commands.

```sh {project="app" target="mojo"}
pixi run tsonic-mojo build
```

The Mojo command writes sources in `build/mojo`. To make an executable, [change the build task](../command-line/build.md#change-the-output-location) to use that folder.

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

```ts {file="preview.ts" project="preview"}
export function main(): void {}
```

```sh {project="preview" target="js"}
npx tsonic-js build
node preview/start.mjs
```

For Mojo, run these commands.

```sh {project="preview" target="mojo"}
pixi run tsonic-mojo build
```

Use `preview` as the folder in the Mojo build task for this example. The JavaScript target also accepts [`exports` for a library and `worker` for workers](embedding.md).

## Choose where files go

The following settings put the sources and output under separate folders. The source path counts from the package. The entry is written with the source folder included.

```json {file="tsonic.json" project="paths"}
{
    "targets": ["js", "mojo"],
    "source": "src/kiosk",
    "main": "src/kiosk/main.ts",
    "files": "{path}.{target}",
    "native": "{path}"
}
```

```ts {file="kiosk/main.ts" project="paths"}
export function main(): void {}
```

```sh {project="paths" target="js"}
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="paths" target="mojo"}
pixi run tsonic-mojo check
```

| Setting | Meaning when present |
| --- | --- |
| `name` | The name clients use to import a library |
| `internal` | [Modules visible only inside the package](writing-libraries.md) |
| `ambient` | [Library modules available without imports](packages.md) |
| `source` | Directory containing the modules, normally `src` |
| `files` | Pattern for a [file specific to a target](targets.md) |
| `native` | Pattern for a [native implementation](native-files.md) |
| `output` | Directory for generated files |

## Correct an invalid setting

Use UTF-8 JSON. Leave out an optional field to accept its default. The reader rejects comments, trailing commas and `null` with `SET01`. A repeated or unknown key gives `SET02`. A missing target list or a value of the wrong kind gives `SET03`. Each finding points into the file.

Write dependency versions in `package.json` for JavaScript. The Tsonic settings describe how to build the source, independently of those versions.
