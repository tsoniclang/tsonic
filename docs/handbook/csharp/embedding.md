---
title: "Call from the host"
description: "Reference a generated class library, use its public type and method and check the failure path."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

Build the [postage library](first-library.md). From the `postage` folder
create a second SDK project alongside it. The library project should
never compile the caller’s `Program.cs`.

```sh
dotnet new console -n caller -o ../caller -f net11.0
cd ../caller
dotnet add reference ../postage/postage.csproj
```

Read the type and method from the library manifest. This command writes
a C# alias for the type so you can call `Fees.charge` in the example.

```sh
node -e '
const m = require("../postage/out/csharp/manifest.json");
const row = m.exports.find(x => x.name === "charge");
if (row.method !== "charge") { throw Error(row.method); }
console.log("global using Fees = global::" + row.type + ";");
' > Fees.cs
```

Run it again if the library identity or the exports change. For several
files with a function of the same name, also match the `module` field.
The complete signatures are in `out/csharp/generated/Exports.cs`.

## Match the arguments

The Tsonic `uint32` input becomes a C# `uint`. A synchronous operation
that can fail can throw an exception in C#. Replace the caller’s
`Program.cs` with the following code.

```csharp
Console.WriteLine(Fees.charge(4u));
try
{
    Fees.charge(uint.MaxValue);
}
catch (Exception)
{
    Console.WriteLine("overflow");
    return;
}
throw new Exception("Expected an overflow");
```

## Check the result

```sh
dotnet run -c Release
```

The first call returns 325 cents. The second call overflows during
multiplication. The caller prints these lines.

```text
325
overflow
```

## Call a library with tasks

When `host` in the manifest names a type, call its static `Run` method
with a function returning `Task`. Make the library calls inside that
function. The host runs the dispatcher for the duration of the call.
Await methods marked `waits`. Blocking the dispatcher on `.Result`
can prevent completion.

Add this function to `postage/src/postage.ts`.

```ts sketch
export async function quote(boxes: uint32): Task<uint32> {
    return charge(boxes);
}
```

Change the selection in `postage/tsonic.json` to
`"exports": { "src/postage.ts": ["charge", "quote"] }`. Rebuild the
library. The new row has `waits` set to `true`. From `caller`, update
`Fees.cs` to include the type named by `host`.

```sh
node -e '
const m = require("../postage/out/csharp/manifest.json");
const row = m.exports.find(x => x.name === "quote");
console.log("global using Fees = global::" + row.type + ";");
console.log("global using Driver = global::" + m.host + ";");
' > Fees.cs
```

Replace `Program.cs` with this caller.

```csharp
Driver.Run(async () =>
{
    Console.WriteLine(await Fees.quote(4u));
});
```

Run `dotnet run -c Release` again. The program prints `325`.

Use the public parameter types in `Exports.cs`. Pass a writable
variable for a `ref` parameter. A method returning a task cannot keep
a CLR `ref` input across a wait. If a Tsonic function returns borrowed
text, the caller receives a copy as a .NET `string`.
See [platform limits](limits.md#check-the-boundary).
