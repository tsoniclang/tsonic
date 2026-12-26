---
title: "Call from the host"
description: "Find the exported CLR type and method in generated C# and call the managed library from a .NET project."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Include the generated C# in your SDK project and run `dotnet build` or `dotnet publish`. |

Build the [postage library](first-library.md). Reference your library project from the consuming .NET project. Find the CLR type and method for `charge` in the generated C# source. The generated library gives each selected module its own class. Recheck the source after changing the package name or selected entries.

## Match the arguments

The postage function takes a `uint` count and returns a `uint` amount in cents. Supply `4u` for four boxes. Keep the failure path for the checked calculation separate from a successful result. The method signature indicates whether an operation can fail or wait.

Respect the signature's nullability and ownership. A `ref` parameter needs writable storage. A read-only loan cannot become a mutable reference in the caller. A returned borrow needs a live source. Keep converted text separate from storage on which a loan depends.

## Check the result

For four boxes the calculation is four times 75 plus 25, or 325 cents. Include an overflow case when testing the caller. Publish the consuming application for native deployment. The selected functions themselves form a managed library. See [platform behaviour](limits.md) for the limits on a public signature.
