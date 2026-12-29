# C# measurements

The CLR trials below measure specific operations on a recorded host.
They do not establish release performance. Use [part 8](lld/08-tests.md#6-cost)
and the [shared package gates](../../../tsonic/spec/current/lld/details/package-gates.md#3-paired-costs)
for each generated candidate.

## 1. How it was measured

- **Computer.** AMD Ryzen 9 5900X, 24 threads, Linux x64. Each run could use 4 processors and 6 GB, without swap. Only the runs with eight threads had 8 processors.
- **Version.** SDK 11.0.100, NativeAOT, `OptimizationPreference` set to `Speed`, runtime async on, invariant globalization.
- **Load.** Other builds ran on the machine. The load average over one minute was between 0.8 and 10.3 of 24, and stands at each table.
- **A time** is that of one operation, or of one element where the row says so. Each case runs once to warm up and then nine times, if the section does not say otherwise. The tables have the median. Where the best run differs by more than a quarter, both are given. Differences below 15% say nothing.
- **Bytes** are what the collector gave out for one operation.
- **Programs.** Written by hand in the form that a backend would write. They are not output of a compiler. They are not in the repository.

## CLR calls with managed data

The call trials used load 8.4. Passing a managed string took 1.16 ns
for 16 units and 1.32 ns for 1,000 units. Passing 100 integers in a
managed list took 52.2 ns. A list of 100 strings took 56.6 ns. These
measurements do not include projecting a different backing representation.

## Value layouts

The isolated optional int32 result took 1.76 ns with Nullable and
1.27 ns with a struct and a boolean. Two closed integer and float
alternatives held in ordinary separate fields took 2.11 ns, compared
with 7.70 ns for an explicit CLR layout. Neither trial proves a safe
layout for a payload with a loan.

## 12. Errors and releases

Load 3.

| No failure | Exceptions | Error as a result |
| --- | ---: | ---: |
| one owner: no protection, wrong after a failure | 3.58 ns | |
| one owner: `finally` | 3.56 ns | 4.29 ns |
| one owner: `finally` with a flag, which does what a `fault` region does | 4.02 ns | |
| one owner: `catch` that throws again | 4.02 ns | |
| three owners, one given away on one way: a region for each | 8.77 ns | 10.4 ns |
| the same with one region and a number for what is filled | 10.5 ns | |
| 10 calls deep | 12.3 ns | 12.6 ns |

| A failure | Exceptions | Error as a result |
| --- | ---: | ---: |
| caught in the caller | 1,081 ns, 240 B | 3.1 ns |
| caught 10 calls away | 6,406 ns, 240 B | 14.3 ns |
| through three owners | 1,903 ns, 240 B | |
| an exception made before | 916 ns, 152 B | |

No block was left after any of the runs.

## 13. Tasks

Runtime async of .NET 11, written by the C# compiler. The innermost wait is an object of ours. Load 2.4.

**Speed**, two async functions:

| | |
| --- | --- |
| nothing waits: `Task`; `ValueTask` | 9.47 ns, 72 B; 7.03 ns, 0 B |
| one wait: our wait object; `TaskCompletionSource` | 75.0 ns, 288 B; 97.2 ns, 336 B |
| one wait, the task kept as a value that can be closed | 90.1 ns, 320 B |
| one wait: no loan; loan of a native cell; loan of a managed cell | 84.7; 80.7; 85.7 ns |
| closed at the wait, with one release | 3,878 ns, 1,000 B |
| 10,000 waiting tasks, one body; three bodies in one another | 272; 400 B for each task |

**Correctness.** Each case ran natively and gave the right order. Everything ran on the thread of the program.

| Case | Result |
| --- | --- |
| a wait in a `catch` and in a `finally` | goes on there. The C# compiler moves the wait out of the region, because the runtime allows none in it. |
| closing passes the handlers of the program | yes, with `when (e is not Closed)`. The inner release runs before the outer one. |
| closing while a handler waits | the release of the function runs |
| a task that owns a task | closing the outer one closes the inner one inside of its release |
| a release that fails during closing | A plain `throw` reaches the handlers of the program, which is wrong. If the release puts its error into the closing exception, no handler sees it, the outer releases run, and the owner gets the error. |
| 20,000 functions that wait in one another | go on, and close, without a full stack and without another thread |

**Limits of C#.** `await` is refused in an `unsafe` context. A statement with a pointer and an `await` has to be split. An async function has no pointer as an input, but a struct with a pointer is allowed, and it survives a wait.

**Generators**, for each item: loop by hand 0.42 ns, iterator of C# 4.14 ns, a struct with a state and `goto` 0.42 ns. C# refuses a `goto` into a block, so loops around a `yield` have to be written flat, with labels.

**An async sequence**, for each item. In our form the body is an async function, and `yield` is a wait for the reader. Load 8.2.

| | `IAsyncEnumerable` of C# | ours |
| --- | ---: | ---: |
| nothing else waits | 11.0 ns | 26.9 ns |
| one wait for each item | 190 ns | 154 ns |

- Leaving the loop early runs the releases of the body before the loop is left. An error in the body reaches the reader at the next item. Both were right in our form.
- `DisposeAsync` of C# gives a `NotSupportedException` while the sequence waits. The wait inside has to be closed first. Then its releases run.

**A background task**, `f();` of an async function: started, with one wait, and ended 225 ns, 320 B. An error that nobody catches was kept in both cases, before the first wait and after `main` had ended. A count of open tasks tells the loop when the program may end.

## 14. Building

A file of 96,007 lines with 3,000 functions, each with a list, a loop, checks, a `finally` region and `#line`. Load 4 to 5.7.

| C# compiler, started for each build | Time |
| --- | ---: |
| 1 line | 0.39 s |
| 9,600 lines | 0.92 s |
| 96,007 lines in one file and one class | 6.0 to 6.1 s |
| the same in 17 files with a class for each | 2.54 s |
| the same with `DOTNET_TieredPGO=0` | 1.86 s |

| | |
| --- | --- |
| the C# compiler as a server that is still running, one file | 2.9 to 3.1 s |
| native compiler; linker | 1.8 s; 0.4 s |
| size of the native program; of the program in section 2 | 3.3 MB; 1.3 MB |

**The debugger.** With `#line` a breakpoint at `main.ts:6` stops there, and the stack shows the lines of the Tsonic source. The source file has to exist when the C# compiler runs. The text of an exception in a native program has names of functions without lines.

## 16. Synchronous producer choice

One isolated .NET 11.0.0 JIT probe on Linux x64 used
SDK 11.0.100, optimization on, `runtime-async=on`, tiered compilation off,
one pinned CPU and ordinary shared machine load. Each implementation
yielded `int32` values 0 through 9,999,999. Both sums were 49,999,995,000,000.
Warm each with 10,000 items before the one measured pass. Measure elapsed
ticks with `Stopwatch` and allocated bytes on the calling thread.

| Producer | Elapsed | Managed allocation |
| --- | ---: | ---: |
| `yield return`, direct concrete `MoveNext` and `Current` | 38.892223 ms | 32 B |
| Runtime async, one reusable park awaiter, resume on each request | 448.620275 ms | 320 B |

The first loop used a dynamic method with `call` to the generated iterator
methods to exclude interface dispatch. The second loop used the backend's
`Execution`, `Gate` and `Job` with a single current item. The cursor took
11.54 times as long. The checked close and failure routes determine whether
[part 5](lld/05-tasks-and-threads.md) allows native iteration. The probe isolates the
resumption cost. It does not measure the shared cursor wrapper, generated
clients, other processors or NativeAOT. Repeat the comparison in the
scheduled cost round before drawing deployment conclusions.

## Managed storage on Linux x64

The .NET 11 JIT and NativeAOT both compile the simple forwarded store
and the direct store to the same five bytes. An unsigned guard followed
by an existing span index has one range branch. Creating the span from
a native unsigned count adds a second comparison and rejects count 2³¹.
The JIT body grows from 61 to 96 bytes and NativeAOT from 57 to 91.
Translating a CLR range exception adds another exception. Allocated
bytes per failure grew from 304 to 600 on JIT and 248 to 488 on NativeAOT.
Use the original Core check at the source site.

A 64-int managed array and a 128-unit managed string each allocate 280
managed bytes per trial. The three-int managed object allocates 32.

Use the exact [numeric rules](lld/02a-numbers.md) for the generated
arithmetic cases. Distinguish wraparound and the signed minimum from
an actual division by zero, out-of-range shift and failing float cast.
Check word widths, order pairs and transfer of managed references
with the [machine cases](lld/11-machine.md). Record the exact emitted
source, reached files and package versions with each trial.

## Inline hints on a final scalar choice

Linux x64, SDK 11.0.100, Release JIT, tiering off, CPU 7. In one
assembly compare two identical recursive C# methods with and without
AggressiveInlining. Return n for n below two. Otherwise add the results
for n−1 and n−2 as unsigned integers. After the sum, add zero, eight,
24 or 56 assignments of `x = (x ^ (x >> (i % 11 + 1))) + i + 1`
with successive constants i from zero. Return the prepared scalar in
each arm. Count assignments before duplicating the final copy.

Call each through the same delegate harness with n = 22. Double batch
size until an unhinted sample reaches 20 ms. Warm both, check equal
results, alternate order in 15 pairs and take each minimum separately.
Times are nanoseconds per batch. Sizes are JIT disassembly bytes of the
method itself including inlined calls.

| Assignments | Batch | Plain ns | Hint ns | Hint/plain | Plain bytes | Hint bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 512 | 31126951 | 26006425 | 0.8355 | 52 | 123 |
| 16 | 256 | 29689567 | 26294800 | 0.8857 | 130 | 394 |
| 32 | 64 | 23567034 | 22291483 | 0.9459 | 292 | 936 |
| 64 | 32 | 31604879 | 30778226 | 0.9738 | 609 | 2015 |

Keep the hint through sixteen assignments. Beyond that the saving in
this trial was at most 5.5% for more than three times the code. This
is a choice for the current JIT. The release test still measures a
separate generated program against handwritten C#.
