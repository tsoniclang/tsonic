# Mojo platform operations

## 1. First users

Only a common operation or a compiler provision can call this package.
Use the checked source at the demand site. Keep this package independent
of common. Pin its current version and use the private platform: prefix
for the Mojo target. Never accept a historical binding as a request.

## 2. Scalar math

[Public values §2](../common/LLD-public-values.md#2-jsmath) supplies
the caller. Use the corresponding float64 functions from the installed
std.math in src/math.ts. For atan2 preserve the argument order y, x.
One scalar result is returned without retention or a callback. Preserve
nonfinite results. A domain outside the real numbers requires a NaN
result, never an unchecked call or a caller obligation.

Check each declaration and its transitive source separately before
admitting its safety and thread facts under Mojo LLD 6 §6. Leave any
unestablished fact at its existing conservative setting. The package
needs no hand-written Mojo, wrapper rules or target-side approximation.
The only random source is in common, Public values §3. No random
operation belongs to this module.

## 3. Direct observations and file operations

| Demand | Mojo 1.3.0 operation | Rule |
| --- | --- | --- |
| system/host.linux | std.sys.info.CompilationTarget.is_linux | The selected CPU target determines the OS. |
| os.targetArchitecture | std.sys.info.CompilationTarget.is_x86 | On the supported x86-64 and AArch64 hosts return x86_64 or aarch64. The common layer owns public spelling. |
| process.programArguments | std.sys.arg.argv | Copy the immutable launch span in order, including argument zero. Keep no reference to the span. |
| process.changeDirectory | std.os.chdir | Use the validated path and preserve failure. |
| process.abortProgram | std.os.abort | Mojo ends abnormally by a target trap. It does not promise SIGABRT. |
| process.finishProgram | std.sys.terminate.exit | Pass the selected signed status to the system after event delivery. |
| fs.createDirectory | std.os.mkdir | One component and one attempt with the supplied mode. Never precheck existence. |
| fs.removeFile | std.os.unlink | The library calls unlink. It cannot remove a directory. |
| fs.removeFolder | std.os.rmdir | Remove an empty directory only. |
| fs.createLink | std.os.symlink or std.os.link | Existing target first and new name second. |

Use the private selected modules with the same names as the contract
files. All paths have passed common validation. The platform borrows
strings only to call the named operation. Never retain a caller buffer.
Propagate IOError at its origin. Map its available kind and use an
absent code when the API exposes none. No caller may infer a numeric
code from text. No catch and retry through another provider. Keep the
standard evidence and three build modes open until reviewed.

The OS plus architecture pair is the target, independent of the kernel
name. Do not implement the processor allowance with num_logical_cores.
The system thread count does not account for affinity. Do not use the
fixed-buffer cwd or the unprotected environment pointer. Clock readings
require signed nanoseconds and checked failure. Host requests use the
common service review. No package here imports common, carries a
machine-local pointer or declares an unchecked system call.

For the joint run include an empty argument, quoted paths, both hosts,
existing directories, hard and symbolic links, directories passed to
unlink, nonempty directories passed to rmdir, denied operations, a
failed directory change and both termination forms in child processes.

## 4. Local runtime operations

The checked `runtime` fact in part 16 §5 chooses the operation for any
library. Keep the contract's modes, failure times and executor affinity.
Each declaration has no body. There is no second scheduler.

| Module and key | Result and responsibility |
| --- | --- |
| loop.slot | One Shared<T> per closed nominal T and executor. Call the owned factory only during first creation. Reject recursive initialization and roll back on failure. Never invoke a callback through the returned state. |
| loop.idle | Count actual time spent waiting in the same monotonic nanoseconds as the executor. Never add overlapping waits. |
| timer.start | Start one referenced or unreferenced alarm. Zero still yields. Closing cancels it. |
| diagnostics.stack | Return a list of frame strings in caller order starting at the nearest caller. Exclude the capture itself. Common formats the lines. |
| io.endpoint | One opaque shared identity, with revocation and outstanding registration lifetime under part 16. |
| io.ready | Wait for one direction. Closing cancels the interest. Stale turns cannot deliver a result. |
| io.reference | Change only whether the interest keeps the executor alive. |

Use the processor's own stack. A backtrace of the Rust service would
observe the wrong execution. The optional trace on a Mojo Error also
does not supply the requested caller frames for every build.

Service endpoints carry a slot and a turn. Only an outstanding poll
registration may borrow their descriptor. The generated provider owns
the transfer of a service endpoint and its retirement. Never turn its
slot into a RawFileDescriptor. The standard channels borrow process
descriptors. Retiring a channel cancels its registrations without
closing the process descriptor. Check descriptor reuse, retirement with
a live read, cancellation and independent executors in the joint run.
