---
title: "Platform behaviour and refusals"
description: "Keep a crate panic distinct from a recoverable error. Check versions, type bounds and enabled features."
spec: ["lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Return a value or a failure

A borrowed result in Rust must carry the lifetime of the input it borrows. A `mut<T>` parameter permits a mutable borrow and an `owned<T>` parameter takes the value. Return a `Result` for a failure the caller can handle. A panic crossing a crate boundary ends the program. A Tsonic error handler cannot catch it.

The Rust target uses async functions. A call written as a statement gives the task to
the current thread's loop as [background work](../concurrency/tasks.md#run-work-in-the-background).
When a suspended task closes, cleanup runs through the current wait. A failure while closing a sequence goes to its caller. A very deep chain of closing tasks can exhaust the native stack. Use an explicit [await](../concurrency/waiting.md) when later operations need the result.

## Read a refusal

| Code | What to check |
| --- | --- |
| `RUST_VERSION` | Check the compiler, edition, runtime version and the format of the reader's input. |
| `RUST_EXPORT` | Select at least one function and avoid repeated public names in a module. |
| `RUST_LINK` | Check the native file and its signature, the enabled features and the bounds on actual type arguments. |
| `LINK10` | Supply a smaller interface for an imported declaration with no Tsonic form. |
| `RUST_KERNEL` | A [kernel](../gpu/first.md) cannot be expressed in WGSL. Remove recursive calls. A group barrier cannot replace the cross-group ordering of `at.fence()`. |
