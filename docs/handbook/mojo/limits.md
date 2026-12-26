---
title: "Platform behaviour and refusals"
description: "Check when a task closes and find the cause of an unavailable Mojo operation."
spec: ["lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Wait for work and handle errors

An [await](../concurrency/waiting.md) of completed work can continue at once. A call started as a statement runs in the background. If the owner of a suspended task goes away, the task closes immediately and runs its cleanup. Leaving an async loop closes the sequence. A failure during cleanup can replace an error already in flight.

The [GPU library](../gpu/first.md) submits kernels on systems with a suitable device. Check the device and its features before choosing a computation.

## Read a refusal

| Code | What to check |
| --- | --- |
| `MOJO_VERSION` | Run `pixi run mojo --version` in this project. Match the version required by the backend. |
| `MOJO_LINK` | Check the package markers, the native function or struct, its conventions, overloads, failure rule and type bounds. |
| `MOJO_EXPORT` | Check the source path, exported name and whether a Mojo caller can use that signature. |
| `LINK10` | A library declaration needs a different signature. Expose just the operation the program can use. |
