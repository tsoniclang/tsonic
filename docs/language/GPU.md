# Functions on a device

A kernel is an ordinary synchronous function or arrow. It takes one position value and returns `void`. A library operation identifies a kernel input in its [external contract](BOUNDARIES.md). For example, the position type in `gpu:core` is `At`. Only a run supplies a position. There is no kernel keyword or special meaning for a library name.

Mojo runs kernels on supported Linux hardware. The 0.3.0 macOS arm64 distribution has no GPU execution backend. JavaScript checks the same kernels at compile time. On JavaScript, `await Gpu.first()` returns `null` and `await Gpu.all()` returns an empty list. C# and Rust reject GPU package imports at compile time. No target runs a kernel on the CPU. The [handbook](../handbook/gpu/first.md) describes device discovery and project setup.

## Threads, groups and runs

A run starts a grid of equally sized groups of threads. Each thread has its own locals. The threads of one group can share storage and wait for one another. Groups can run in any order. A group cannot wait for a different group. A wave consists of threads of a group that execute in step. Its size belongs to the device.

## Captured values

At submission the launch takes the values of the captures in the closure's capture order. A read loan can supply a value at this point. No loan or mutable access travels to the device. A later change to a host variable cannot affect this copy. A copy of a buffer handle still designates the same device storage. The provider retains that storage while work needs it.

- Numbers, booleans and device values such as buffer handles can be captured. Records, fixed arrays, value classes and alternatives can contain such values. A function contributes its own captured values under the [static rule](#functions-as-inputs).
- A capture containing a loan, a string, a growable collection, an interface value, a shared owner, host identity or a cleanup obligation gives `KERNEL01` at the use. Keep these values on the host.
- A module constant used by a kernel is stored with the device code. A constant string used to identify a feature or report an error belongs to the operation. It does not make strings available as device data.

## What runs in a kernel

Apply these checks to each operation reached from the kernel, including calls through helpers and installed libraries. A function used by the host and by a device has separate instances. The device checks apply to the latter.

| Form | Rule |
| --- | --- |
| Numbers and booleans | Use operations and conversions for the closed type, subject to [features](#features). |
| Records, value classes, fixed arrays and unions | Use a device representation for each component. A local loan or slice into device storage must obey its ordinary lifetime. |
| Branches, patterns, loops, early exits | Keep ordinary order. Check [group synchronization](#waiting-for-the-group) on every path. |
| Calls | Close type, value and function arguments before device execution. Bounds, including interface and constructor bounds, are static. Recursion requires a target that supports it. |
| External operations | Require an explicit device declaration. A platform name alone grants no access. |

A forbidden operation gives `KERNEL02` at its use, with the call that reached it. Examples include text and regular expressions, heap collections, shared ownership and host locks, runtime dispatch through an interface, file or network access, waiting on a task, generators, throwing and catching errors. Portable kernels cannot require a host heap, a host runtime or unwinding on an individual thread.

## Functions as inputs

A helper can take a function that the kernel calls. Resolve the identity at each call, following forwarded inputs and unambiguous transfers to a named function or closure build. A choice that depends on runtime information gives `KERNEL03`. A function pointer never crosses to the device. Calls that select the same function with different captured data can share code.

```ts
import { type Buffer, type Gpu } from "gpu:core";

export function map<T extends Plain & Copy, R extends Plain>(gpu: Gpu, from: Buffer<T>, to: Buffer<R>, change: (value: T) => R): void {
    gpu.each(from.count, at => at.set(to, change(at.read(from)[at.index])));
}

export function squares(gpu: Gpu, from: Buffer<float32>, to: Buffer<float32>): void {
    map(gpu, from, to, x => x * x);
}
```

## Plain types

`Plain` is a [capability](OWNERSHIP.md#capabilities) for storage where every bit pattern denotes a value. It is required of buffer elements and shared memory elements. It is independent of permission to copy, send or share.

Numbers, vectors of suitable numbers, records and fixed arrays with plain components qualify. A value class must claim `Plain` and meet the field requirements, without identity, loans or cleanup. A native class needs a plain device representation. Booleans, bounded indices and unions are not plain even when usable as locals or captures.

A function making a silent copy uses `T extends Plain & Copy`. An explicit copy needs `Clone`. A type constructor can take a plain argument through `F extends typefn<[Plain]>`. The target determines field order, alignment and size. No common binary representation for a record is implied.

## Two threads at one place

An ordinary read view promises that no thread writes that storage during the run. Reject a read and a write or cell access to the same captured storage under compatible feature choices with `KERNEL05`. When different names can refer to overlapping storage, check the handles at launch. A conflict raises an error before any thread starts.

An ordinary store racing another access to the same element leaves the observed value unspecified. It can contain parts of several writes. No other storage is affected. Use indivisible operations when the threads must agree on the update. This is one reason every bit pattern of an element must be valid.

## Waiting for the group

Every thread of a group must reach the same barrier on the same iteration. At the barrier the group's earlier writes to shared memory and buffers become visible throughout the group. A collective operation containing a barrier follows the same rule.

A constant, captured scalar, group coordinate or operation declared uniform for the group can provide an equal value to every thread. Computation from equal inputs preserves equality when its operations do. A load from device memory, thread position or wave lane may differ. A write selected by a varying condition can itself produce variation.

Check conditions, loop tests and early exits. A return can exclude later calls. A break can change the number of visits in a loop. A continue can skip a barrier in this iteration. The same check applies when a helper performs the wait. A varying input to a sum is allowed if it does not select which threads wait. Reject a potentially divergent wait with `KERNEL04`.

```ts
gpu.run(line(4, 64), at => {
    if (at.thread.x < 8) at.barrier();      // KERNEL04: threads of one group can decide differently
});
```

A direct acknowledgement such as `unsafe(() => at.barrier())` places the obligation to prove convergence on the author for this one operation. A false claim can leave the group waiting indefinitely. Use explicit full groups for cooperative kernels.

Import `Vector` and `Mask` from [`@tsonic/simd`](../../compilers/shared/design/legacy/lld/target-access/29-simd.md) for both processor and device. The CPU library can be used
without a device provider.

## Errors in a kernel

A test build restores the device check at an [acknowledged
subscript](../../compilers/shared/design/legacy/lld/target-access/28-access.md). It uses the same fault record
and suppresses an invalid store just as for an ordinary subscript.

A thread that encounters a failed device check records the error and continues so other threads can reach their barriers.

| Operation | Result after the error is recorded |
| --- | --- |
| Checked read outside a buffer or array | Zero |
| Checked write outside the storage | No write |
| Integer division by zero | Zero |
| Explicit device failure with a constant message | Continue after the call |

The next wait for that work throws the first recorded error with its source file and line. The affected run's output is unspecified. The device remains usable. Omit checks justified by proof or an explicit acknowledgement of the corresponding external precondition.

## Features

An operation or type can require a device feature. Resolve each feature test in the kernel when preparing the launch. Keep only the selected branch and its requirements. A launch requiring a missing feature raises an error naming it before starting work. Never substitute another precision or algorithm. A feature test in a kernel needs a constant name. An explicit device error needs a constant message. A nonconstant argument to either gives `KERNEL06`.

The shared compiler owns static checks and publishes closed calls and launch requirements. The backend emits device code from those selections. The provider owns device discovery, queues, storage, feature answers and reporting at a wait. See [the design index](../../compilers/shared/design/legacy/lld/README.md) for the compiler parts.
