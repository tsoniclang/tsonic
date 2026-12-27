---
title: "Call from the host"
description: "Find a public symbol in the Mojo output and pass a value with the expected width and ownership."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

Build the [postage library](first-library.md). In `out/mojo/manifest.json`,
find `weigh` under `exports`. Its `module` is `tsonic_program.project.main`
and its `symbol` is `weigh`. The `types` row for `Row` names a different
module, `tsonic_types`. Import the function and record separately.

## Match the arguments

`weigh()` returns a `Row` with a `UInt32` field. The declaration
`export type Label = Row` lets the caller move the record into a
variable of type `Label`. Save this program as `caller.mojo` in the
`postage` directory.

```text
from tsonic_frames import newloop
from tsonic_program.project.main import charge, quote, weigh
from tsonic_runtime.frame import finish
from tsonic_types import Row, Label


def main() raises:
    var parcel: Row = weigh()
    var label: Label = parcel^
    print(label.grams)
    var loop = newloop()
    try:
        try:
            print(finish(quote(loop, 4), loop, "caller.mojo"))
        finally:
            loop^.end()
    except failure:
        raise Error(failure.text)
    try:
        _ = charge(UInt32.max)
    except:
        print("overflow")
        return
    raise Error("Expected an overflow")
```

## Check the result

Add the output folder to the import path. Keep its generated modules,
runtime and links to native files together.

```sh
pixi run mojo run -I out/mojo caller.mojo
```

The caller prints the weight, the price of four boxes and the outcome
of the checked multiplication with the largest `UInt32`.

```text
31
325
overflow
```

## Call a library with tasks

In the manifest, `charge` has `fails` set to `true`. Its synchronous
failure reaches the caller directly. For `quote`, `waits` is `true` and
`fails` is `false`. The call creates a task that can still fail when
`finish` drives it to completion. Use the same loop for both operations
and end it in `finally`. See [platform behaviour](limits.md) for
borrowing, transfer and cleanup.
