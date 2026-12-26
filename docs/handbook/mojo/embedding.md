---
title: "Call from the host"
description: "Find a public symbol in the Mojo output and pass a value with the expected width and ownership."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Compile the generated source with `mojo build`. |

Build the [postage library](first-library.md). Open `out/mojo/manifest.json` and look in `exports` for the row whose `name` is `charge`. Use the generated `module` and `symbol` from that row. The two flags `fails` and `waits` tell you whether the call can fail or returns a task.

Add the output directory to the import search path with `-I out/mojo` when compiling the caller. Keep the runtime directory and the links to native modules together with the generated modules.

## Match the arguments

The postage function takes one `UInt32`. Supply the count as an unsigned integer. The result has the same width. Handle a failure from the checked arithmetic before using the result.

For a mutable parameter supply writable storage. Respect a read loan until the function finishes using it. A returned loan can keep its source in use beyond the call. Use the [declared origin](../ownership/origins.md) to determine how long that source must stay alive. Give up access to a value when handing over ownership.

## Check the result

For four boxes the calculation is four times 75 plus 25, or 325 cents. Repeat the call with a count large enough to overflow `uint32` to test the host's failure path. See [platform behaviour](limits.md) for tasks and cleanup.
