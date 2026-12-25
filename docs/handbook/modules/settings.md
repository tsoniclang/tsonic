---
title: "Project settings"
description: "Keep paths and targets in tsonic.json. Keep package versions in the file your package manager reads."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/16-our-libraries.md"]
---

## Start with the target

Put `tsonic.json` in the folder where you run the command. The only required field is `targets`. This file defines a library for JavaScript. The compiler looks for its sources under `src`.

```json {file="tsonic.json" project="source"}
{ "targets": ["js"] }
```

```ts {file="index.ts" project="source"}
export function metres(km: int32): int32 { return km * 1000; }
```

```sh {project="source"}
npx tsonic-js check
```

Each target appears once. A target name uses lower-case letters, digits and hyphens. For an installed library add a [package name](writing-libraries.md).

## Set the entry and the output folder

Give `main` the path of the entry source from the package root. Output normally goes to `out/js`. The placeholder `{target}` expands to `js` for this command.

```json {file="tsonic.json" project="app"}
{
    "targets": ["js"],
    "main": "src/orders.ts",
    "output": "build/{target}"
}
```

```ts {file="orders.ts" project="app"}
export function main(): void {}
```

```sh {project="app"}
npx tsonic-js build
node build/js/start.mjs
```

Keep output separate from source. Output must stay in the package and cannot be its root. The [build command](../command-line/build.md) takes responsibility for replacing this folder.

## Give one target its own settings

Use an object in place of the list. Settings inside `js` apply to the JavaScript target alone. Its output path overrides the common one.

```json {file="tsonic.json" project="preview"}
{
    "targets": { "js": { "output": "preview", "worker": false } },
    "output": "build/{target}",
    "main": "src/preview.ts"
}
```

```ts {file="preview.ts" project="preview"}
export function main(): void {}
```

```sh {project="preview"}
npx tsonic-js build
node preview/start.mjs
```

The JavaScript target also accepts [`exports` for a library and `worker` for workers](embedding.md).

## Choose where files go

The following settings put the sources and output under separate folders. The source path counts from the package. The entry is written with the source folder included.

```json {file="tsonic.json" project="paths"}
{
    "targets": ["js"],
    "source": "src/kiosk",
    "main": "src/kiosk/main.ts",
    "files": "{path}.{target}",
    "native": "{path}"
}
```

```ts {file="kiosk/main.ts" project="paths"}
export function main(): void {}
```

```sh {project="paths"}
npx tsonic-js check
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
