---
title: "Platform behaviour and refusals"
description: "Follow .NET asynchronous work and identify a problem with the project, metadata, native link or exported signature."
spec: ["lld/13-modules.md", "lld/09-concurrency.md", "lld/14-descriptions.md"]
---

## Handle asynchronous work

The target uses .NET async operations. A task started as a statement runs in the background. To handle its result or catch its failure, keep the task and [await it](../concurrency/tasks.md). Closing a suspended task begins at its innermost wait so that cleanup can run.

## Check the boundary

Use a public signature the reader can describe. If an imported declaration has no Tsonic form (`LINK10`), put a smaller operation in the C# library. Match each declaration to its implementation and state any failure, callback or thread requirements in its rules. A rule that conflicts with the declaration gives `EXTERNAL02`. See [compiler errors](../reference/errors.md) for the shared checks.

| Code | What to check |
| --- | --- |
| `CSHARP_VERSION` | Select the .NET 11 SDK, matching reference pack, target framework and a supported host. |
| `CSHARP_PROJECT` | Restore dependencies, rebuild stale native inputs or resolve conflicting assembly names. |
| `CSHARP_METADATA` | Restore or rebuild the assembly named in the message and check its references. |
| `CSHARP_LINK` | Check that exactly one public native member matches the declaration, including ownership, callback and result types. |
| `CSHARP_EXPORT` | Give the selected function a distinct name and a signature whose lifetimes can be expressed in C#. |
| `CSHARP_LAYOUT` | Reduce the reported extent or size to fit the runtime or address space. |
| `CSHARP_KERNEL` | The device backend cannot express a [kernel](../gpu/first.md). For example, use a loop instead of recursion in a kernel for WGSL. |
