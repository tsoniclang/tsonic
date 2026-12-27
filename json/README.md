# @tsonic/json

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/json`

Read and write JSON with Tsonic types. [Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use) supports `@tsonic/json` on JavaScript, Mojo, C# and Rust.

After installing the npm package, complete the native setup for your target.

- [C#](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/libraries.md) requires `dotnet add reference node_modules/@tsonic/json/json.csproj` and `dotnet restore`.
- [Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md) requires `cargo add --path node_modules/@tsonic/json` and `cargo fetch`.

## Use the package with Mojo

On Apple silicon use native arm64 Pixi, install the Xcode Command Line Tools and set `platforms = ["osx-arm64"]` in place of the Linux line below. Build with Mojo 1.3.0. Native programs can run from macOS 11 if their linked libraries support it.

On Linux x64 with glibc 2.38 or later, create
`pixi.toml` for the native packages.

```toml
[workspace]
name = "app"
channels = ["https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }]

[dependencies]
mojo = "==1.3.0"
```

Install the compiler and library with npm.

```sh
pixi install
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npm install @tsonic/json
npx tsonic new mojo
```

Replace `src/main.ts` with this program.

```ts
import { parse, stringify } from "@tsonic/json";

type Item = { id: int64, note: string | null };

export function main(): void {
    const item = parse<Item>('{"id":9007199254740993,"extra":true}');
    const compact = stringify<Item>(item);
    const indented = stringify<Item>(item, 2);
    if (compact !== '{"id":9007199254740993,"note":null}') throw new Error(compact);
    if (indented !== '{\n  "id": 9007199254740993,\n  "note": null\n}') throw new Error(indented);
}
```

Build the program and run it.

```sh
pixi run npx tsonic check
pixi run npx tsonic build
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The result keeps the integer exact and writes the absent note as null. The second argument of stringify is the number of spaces per level. Zero selects compact output. Both forms borrow their input.

## Rules

- Parsing runs at run time. The scanner checks the whole input. Duplicate decoded names, invalid escapes, unpaired surrogates, invalid numbers and trailing input fail even inside skipped values.
- Integer fields require integer tokens in range. Output rejects nonfinite floating-point values.
- Lists and fixed arrays use JSON arrays. A map with text keys uses an object. Maps with integral or boolean keys use arrays of key and value pairs. Keys must be unique.
- Missing nullable fields become null. Other fields are required. Objects can have extra names. Record output follows the layout order. Class output follows field declaration order.
- A class must expose all its fields. Reading requires a public constructor covering them all, and no finish obligation. Arguments follow constructor order and the declared ownership. The selected constructor runs once. An error from it ends conversion.
- Among matching union members, prefer a unique member that recognizes every supplied name, including names nested in objects, lists, arrays and map values. When none recognizes all names, accept only a unique match. Other combinations are ambiguous. A first member with only field a loses to a second member with a and b when both fields are present. A member with only a and another with only b tie on that object.
- Paths begin at the root dollar sign. Input positions in scanner diagnostics count UTF-16 units from zero. The current compiler reports unsupported generated constructions as CONST04 with a related location at the failing guard in src/generate.ts.

Both reading and writing allow up to 1,000 nested arrays and objects.
The root container counts as one. The limit also covers ignored fields.
Opening another container reports its path and "nested more than 1000 deep".
