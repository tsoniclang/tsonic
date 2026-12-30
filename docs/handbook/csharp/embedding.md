---
title: "Call from the host"
description: "Reference a generated class library, use its public type and method and check the failure path."
spec: ["BOUNDARIES.md", "LANGUAGE.md", "OWNERSHIP.md"]
---

## Find the function

Build the [postage library](first-library.md). Create a console project
alongside it. From the `postage` folder run these commands.

```sh
dotnet new console -n caller -o ../caller -f net11.0
cd ../caller
dotnet add reference ../postage/postage.csproj
```

The generated method is `main.weigh`. Its full namespace depends on the
library identity. This script reads it from `manifest.json` and writes
three C# aliases in `Fees.cs`. The name `Fees` stands for `main`, `Row`
for the generated record and `Driver` for the dispatcher host.

```sh
node -e '
const m = require("../postage/out/csharp/manifest.json");
const owner = m.exports.find(e => e.name === "weigh").type;
const space = owner.slice(0, owner.lastIndexOf("."));
console.log("global let Fees = global::" + owner + ";");
console.log("global let Row = global::" + space + ".Row;");
console.log("global let Driver = global::" + m.host + ";");
' > Fees.cs
```

Run the script again after changing the package identity or exports.
If several modules export `weigh`, also match `module` to `main.ts`.
Use the `type` and `method` from that row. A collision can make the
compiler qualify the module name with its path. Check the public
signatures in `out/csharp/generated/Exports.cs`.

## Match the arguments

The declaration `export type Row = { grams: uint32 }` gives the public
struct its name. Set its `grams` field with a C# `uint`. Replace
`Program.cs` with this caller.

```csharp
using System;

Driver.Run(async () =>
{
    var parcel = new Row { grams = 31u };
    Console.WriteLine(Fees.weigh(parcel));
    Console.WriteLine(await Fees.quote(4u));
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
});
```

## Check the result

Run the `dotnet build` line that Tsonic printed, then start the program.

```sh
dotnet run -c Release --no-build
```

The parcel weighs 31 grams. Four boxes cost 325 cents. The last count
overflows during multiplication, so the synchronous method throws.

```text
31
325
overflow
```

## Call a library with tasks

Use the `host` from the manifest for a library that needs the dispatcher.
`Driver.Run` keeps it running while the delegate awaits `Fees.quote`.
A row with `waits` set to `true` returns a task. Even when `fails` is
`false` for the call itself, the task can fail when awaited. Blocking
on `.Result` can prevent completion.

See the [managed boundary](limits.md#check-the-boundary) for spans,
copied results, collections and handles that require disposal.
