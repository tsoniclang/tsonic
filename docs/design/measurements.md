# Measurements

Sections 1–15 record early experiments with C# source, storage and failure.
The remaining sections record later Linux trials on other builds. The
numbers describe those trials only. Use the [current rules for measuring
generated code](lld/08-tests.md#6-cost) to check a release.

## 1. How it was measured

- **Computer.** AMD Ryzen 9 5900X, 24 threads, Linux x64. Each run could use 4 processors and 6 GB, without swap. Only the runs with eight threads had 8 processors.
- **Version.** SDK 11.0.100, NativeAOT, `OptimizationPreference` set to `Speed`, runtime async on, invariant globalization.
- **Load.** Other builds ran on the machine. The load average over one minute was between 0.8 and 10.3 of 24, and stands at each table.
- **A time** is that of one operation, or of one element where the row says so. Each case runs once to warm up and then nine times, if the section does not say otherwise. The tables have the median. Where the best run differs by more than a quarter, both are given. Differences below 15% say nothing.
- **Bytes** are what the collector gave out for one operation.
- **Programs.** Written by hand in the form that a backend would write. They are not output of a compiler. They are not in the repository.

## 2. Loans: the three reasons for IL

The former design wrote IL, because C# refuses a reference to a value that holds references, an array in place of such values, and a returned reference that its own rules do not follow. All three compile in C# and give the right result:

| Form | In C# |
| --- | --- |
| a reference to a value that holds references | a pointer to the `ref struct`: `View*`. The warning CS8500 is switched off. The sample kept the value in a live stack frame for the complete access. Or a `ref byte` with `Unsafe.As`. |
| an array in place of such values | a struct with one field for each element, and pointer arithmetic from the first |
| a returned reference that C# cannot follow | `Unsafe.AsRef` takes a `scoped` reference and gives one without this limit. A `ref struct` or a `Span` is read through its own address: `*&v`. |

In an `unsafe` context C# reports a violation of its rules for references as a warning and not as an error (CS9085 for an assignment).

Load 2.5 to 3.7.

| Form | Ordinary C# | Low-level C# |
| --- | ---: | ---: |
| loan for change, called | 1.29 ns | 1.28 ns |
| loan for change, inlined | 0.21 ns | 0.21 ns |
| slice of 64 numbers, for each | 0.24 ns | 0.24 ns |
| any element with a check of the index | 0.70 ns | 0.78 ns |
| loan of a value that has a loan | 1.07 ns | 1.28 ns |
| array in place of values with loans | 0.44 ns | 0.43 ns |
| returned loan | 1.17 ns | 1.49 ns |

The last row and the one for a value with a loan take 0.2 to 0.3 ns longer. The cause was not looked for.

## 3. The collector

A program runs 300 rounds. Each round makes garbage of changing sizes and forces compacting collections, 2,160 full ones in all. Between them it uses

- an address of a value on the stack that holds texts of the collector, with writes and reads through it,
- an address of a `ref struct` with a reference and a `Span` into an array,
- loans kept in a list as an object and a distance,
- a local of an async function across two waits.

All results were right. The array moved in all 300 rounds. A plain address into it was wrong after the collection in all 300 rounds.

A raw address needs a live, stable location through its last use. The
collector can move the referent of a stack-held reference. The experiment
gives no permission to use that address after a move, after the frame
ends or across a wait. Apply [part 3 §3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets).

An async function has no fixed stack. After a wait its locals have another address, and references are lost. The [specification of runtime async](https://github.com/dotnet/runtime/blob/main/docs/design/specs/runtime-async.md) says this for by-reference variables. A value that is lent across a wait needs a cell outside the function.

## 4. Where owned memory lies

Three forms of the same program:

- **managed**: arrays, strings and classes of .NET, with our own list around the array
- **malloc**: `NativeMemory.Alloc`, freed at the point that the language fixes
- **pool**: the same, with lists of free blocks by size for each thread, up to 512 bytes. 30 lines of C#. It is right only if each thread frees its own blocks. Section 5 has a pool without this limit, which is slower.

Load 1.0. The second number is the best run.

| Program, for each element | managed | malloc | pool |
| --- | ---: | ---: | ---: |
| list of 1,000,000 numbers, made and added up | 4.85 ns (3.64) | 4.02 ns | 3.74 ns |
| list of 3 numbers, made and dropped | 8.32 ns | 19.6 ns | 6.91 ns |
| 200,000 lists of 3 that live together | 53.7 ns (29.2) | 30.3 ns | 9.42 ns |
| 200,000 records with a text | 91.8 ns (47.5) | 34.2 ns | 13.1 ns |
| join three texts and forget the result | 12.1 ns | 14.6 ns | 9.32 ns |
| the same, then a `string` for a library | 12.1 ns | | 15.4 ns |
| tree of 524,287 nodes | 25.3 ns (17.7) | 30.1 ns | 11.6 ns (5.93) |
| trees of 63 nodes | 8.82 ns | 25.5 ns | 4.92 ns |
| make a kept loan: object and distance; address | 1.95 ns | 1.32 ns | |
| read through a kept loan | 1.44 ns | 1.01 ns | |

- The managed form was run again without the concurrent collector and with 64 MB for new objects. Kept lists then take 34.8 ns, records 47.2 ns and the tree 10.0 ns. The other rows stay as they are.
- The pool never gives a block back to the system. Its later runs use memory that is already mapped, as a program does that runs for some time.
- `List<int>` of .NET takes 4.70 ns in the first row.

**What native memory costs.**

| What | Result |
| --- | --- |
| object of .NET held by a value in native memory: `GCHandle<T>`; a table of ours | 15.8; 3.45 ns, to take, read and give back |
| public methods in the `System.*` assemblies that take a `string` | 2,191 of 21,338 |
| of these with the same form for `ReadOnlySpan<char>` | 108 |

So most calls of a library with a text need a `string` made for the call. The table has 3.3 ns more for this than the managed form, with texts of 8 to 13 units. A `Span<T>` can point into native memory without a copy. A `T[]` or a `List<T>` cannot.

**Native only for types without an object of .NET.** Its times are those of the columns above, type by type. It needs both forms of a loan, an address and an object with a distance, and a function with a loan as input needs one body for each form.

## 5. The pool with threads

The pool of section 4 is not safe if one thread frees a block of another one, and it keeps all memory. A second pool corrects both:

- A page of 64 KB has blocks of one size and belongs to one thread. The page is found from the address of a block.
- A block of another thread goes back to the heap of its own thread, in groups of up to 64. A thread has to send its last group before it sleeps or ends.
- A thread keeps 16 empty pages. The system gets the memory of further ones back (`madvise`), and any thread can take the page again.
- The heap of a thread that has ended goes to the next new thread. Our threads do this themselves. For other threads a finalizer does it, and up to 63 blocks that wait to be sent are lost.

It has 83 lines with several statements in a line. With one statement in a line these are about 200 to 250. That is more than the 150 that were the aim.

**Test.** 160 threads, 8 at a time, exchange 48,000,000 blocks at random, with a check of their contents. No block was wrong or lost.

**Many threads.** Trees of 63 nodes, for each node and thread. Median of 5. Eight threads had 8 processors. Load 7.3 to 10.3.

| | pool | malloc | managed |
| --- | ---: | ---: | ---: |
| own blocks, 1 thread | 7.14 ns | 24.4 ns | 9.63 ns |
| own blocks, 4 threads | 7.28 ns | 24.7 ns | 19.8 ns |
| own blocks, 8 threads | 10.4 ns | 44.1 ns | 30.4 ns |
| dropped by another thread, 1 pair | 25 to 31 ns | 146 ns | 9 to 13 ns |
| dropped by another thread, 2 pairs | 48 to 74 ns | 197 ns | 16 to 17 ns |

The managed form is faster where a value goes to another thread, because the other thread does nothing to drop it.

**One thread, the programs of section 4.** The machine was slower in some runs, so the table has the range of the medians. The pool of section 4 ran once, the second pool three times, with 256 spare pages twice, and the managed form once with each setting. Load 6.

| | simple pool | second pool | 256 spare pages | managed | managed, 64 MB for new objects, not concurrent |
| --- | ---: | ---: | ---: | ---: | ---: |
| list of 3 numbers, made and dropped | 6.85 | 10.7 to 17.4 | 16.7 to 17.3 | 13.8 | 9.59 |
| lists of 3 that live together | 9.94 | 18.1 to 18.9 | 19.8 to 19.9 | 59.5 | 37.2 |
| records with a text | 16.8 | 38.3 to 54.2 | 15.6 to 27.4 | 94.8 | 51.9 |
| join three texts | 12.8 | 12.2 to 19.3 | 11.7 to 18.6 | 13.8 | 13.6 |
| tree of 524,287 nodes | 16.3 | 24.9 to 33.2 | 9.97 to 13.1 | 28.6 | 10.4 |
| trees of 63 nodes | 5.14 | 8.14 to 10.8 | 8.16 to 8.67 | 8.97 | 9.59 |

- The second pool takes up to three times as long as the simple one. For small values that live shortly the second pool and the managed form are about equal. For values that live together the pool is faster than the managed form, except for the tree when the collector has 64 MB for new objects.
- Most of the time for large trees and records was the return of memory to the system and taking it again. With 256 spare pages a thread keeps up to 16 MB.

**After a peak** of 4,000,000 blocks of 96 bytes, memory of the process:

| | at the peak | after | one block of 500 stays | then as many blocks of 32 bytes |
| --- | ---: | ---: | ---: | ---: |
| pool | 401 MB | 28 MB | 401 MB | 523 MB |
| malloc | 461 MB | 4 MB | 461 MB | 461 MB |
| managed, `GC.Collect()` | 406 MB | 395 MB | | |
| managed, aggressive collection | 406 MB | 5 MB | 36 MB | 159 MB |

Native memory cannot move blocks. A few that stay hold their pages, and in the pool such a page serves only its own size.

## 6. Maps and texts

A map of ours in native memory: entries in the order of insertion and a table of `int`, 40 lines, with the second pool. A text is an address and a number of UTF-16 units. Its operations are the span functions of .NET. Load 8.9. 200,000 keys of 6 to 11 units.

| For each operation | `Dictionary`, `HashSet`, `string` | native |
| --- | ---: | ---: |
| add a text | 47.6 ns (32.8) | 22.3 ns |
| find a text | 22.9 ns | 14.1 ns |
| count 1,000,000 words, 4,096 different | 16.1 ns | 9.83 ns |
| add a number | 31.8 ns (13.5) | 14.7 ns |
| find a number | 3.83 ns | 5.69 ns |
| walk | 1.84 ns | 0.51 ns |
| set of 100 numbers, one added and one removed | 7.99 ns | 10.2 ns |
| two texts equal | 2.67 ns | 2.90 ns |
| two texts compared | 7.32 ns | 4.21 ns |
| split at spaces, for each word | 62.8 ns (15.2) | 22.7 ns |
| search, for each unit | 0.11 ns | 0.17 ns |
| `int32` to text | 9.91 ns | 10.1 ns |
| `float64` to text | 100 ns | 111 ns |
| text to `int32` | 9.86 ns | 9.22 ns |

- Length is a field in both forms. A slice as a loan is an address and a number.
- `Dictionary` does not keep the order of insertion after a removal. Our map does. The time to add a text does not have the copy of the key.
- The hash is ours, with a random start for each process. Its resistance to chosen keys was not examined.

## 7. A large heap that lives long

10,000,000 records, each with a text of about 24 units and a list of three numbers. Then 20,000,000 steps, each at a record at random: join a text, forget it, and give every fourth record a new text. One run each. Load 7 to 9. A stop is the time between two points that are 256 steps apart, so it has page faults and other programs in it.

| | make | steps | longest stop | stops over 1 ms | most memory |
| --- | ---: | ---: | ---: | ---: | ---: |
| managed | 1.8 s | 13.1 s | 99 ms | 330 | 1,747 MB |
| managed, 64 MB for new objects | 1.8 s | 9.4 s | 205 ms | 304 | 1,774 MB |
| managed, not concurrent | 1.8 s | 11.2 s | 1,350 ms | 34 | 1,763 MB |
| native | 0.65 s | 3.0 s | 0.3 ms | 0 | 1,074 MB |

In the first row the program stood still for 8.8 s in all. The release of the whole native heap takes 0.36 s and is one stop, if the program does it at once.

## 8. A mixed program

Read a text of 24 MB with 329,540 lines, split it into lines and words, make each word lower case, count it in a map with the numbers of its lines, sort 53,900 words, and write a row for each. Eleven rounds, with one run of each version in every round. A run is a new process. The time is that of the work without the start of the process. Load 7.4. All versions wrote the same file.

- **usual C#**: `Split`, `Dictionary`, a class for a word, `StringBuilder`
- **best ordinary C#**: spans instead of split texts, a search in the `Dictionary` by a span, a `StreamWriter`
- **managed, low-level** and **native, low-level**: as a backend would write them. Both make a list of texts at each split. The native one uses the second pool, `finally` for each owner, and our map.

| | best | median | worst | stopped by the collector | processor | most memory |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| usual C# | 695 ms | 721 ms | 822 ms | 154 ms | 0.73 s | 168 MB |
| best ordinary C# | 505 ms | 571 ms | 685 ms | 36 ms | 0.58 s | 99 MB |
| managed, low-level | 590 ms | 655 ms | 795 ms | 139 ms | 0.68 s | 184 MB |
| native, low-level | 386 ms | 491 ms | 655 ms | 0 | 0.48 s | 127 MB |

A second series of nine rounds with 64 MB for new objects has medians of 573, 684 and 510 ms for the last three. So native takes 25% less time than the managed form. The 11 to 14% to the best ordinary C# are within what section 1 calls no difference, and that version makes no text for a part, which a program in Tsonic reaches by loans.

## 9. The border to a library of .NET

Load 8.4. The managed form passes its own object.

| A call, with | managed | native |
| --- | ---: | ---: |
| a text of 16 units | 1.16 ns | 9.55 ns |
| the same, if the library takes a `ReadOnlySpan<char>` | | 1.14 ns |
| a text of 1,000 units | 1.32 ns | 99.1 ns |
| `Uri.EscapeDataString`, a text in and one out | 83.9 ns | 101 ns |
| a `List<int>` of 100 | 52.2 ns | 88.6 ns |
| a `List<string>` of 100 | 56.6 ns | 981 ns |
| 20 texts back in a `List<string>` | 286 ns | 560 ns |

The managed form has no cost for a list only if its list is the `List<T>` of .NET. With a list of our own it copies the elements too, but not the texts.

## 10. Values

Load 2.5 to 4.4.

| Form | Best of C# | Low-level C# |
| --- | ---: | ---: |
| union of 4, 8 and 24 bytes, made by a call and tested | 5.20 ns, 32 B, classes | 2.62 ns, shared bytes at an address |
| the same with a field for each arm, at an address | | 2.79 ns |
| the same as a returned `struct`: a field for each arm; `StructLayout.Explicit` | | 6.04; 8.52 ns |
| 1,000,000 of them in a list | 50.0 ns (22.7) | 3.58 ns |
| `int32 \| float32` in one function: a field for each; `StructLayout.Explicit` | | 2.11; 7.70 ns |
| `int32 \| null` from a call | 1.76 ns, `Nullable` | 1.27 ns, `struct` with a boolean |
| class of 24 bytes as a result | 1.33 ns | 1.33 ns, at an address |
| interface value, two bodies in turn: address and table; number and direct call | 0.65 ns | 1.66; 0.73 ns |
| function value, one long run: pointer to code; number and direct call | 1.11 ns, lambda | 1.32; 0.66 ns |
| function value, made and called once | 9.07 ns, 72 B, lambda | 2.73 ns, 0 B |
| largest of 1,000, for each: generic of .NET; a function for each type | 0.47 ns | 0.47 ns |

- A union with shared bytes is fast if it is written and read at an address. `StructLayout.Explicit` and a returned union are slow, because the compiler keeps such a value in memory and copies it whole.
- C# and the native compiler replace a call through an interface by a test and a direct call if few bodies exist. A pointer to code gets no such help. A number with direct calls gives the same speed, and only our compiler has to know the bodies.

## 11. Numbers

Load 3.

| | |
| --- | --- |
| `int32` plus with a check: `checked`; computed wide and compared; no check | 2.86; 3.21; 2.87 ns |

`checked` gives an `OverflowException` for `*`, `-`, unsigned `-` and `+`, a conversion to a smaller type, and a conversion of a float that does not fit or is not a number. `min / -1` gives it too, and a division by zero a `DivideByZeroException`.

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

## 15. Not measured

- A map that keeps its order in the managed form alone, and `OrderedDictionary` of .NET.
- The second pool with more than 8 threads at a time, and under a tool that looks for races.
- The large heap more than once for each form.
- Comparison with IL. Every form of the trial can be written in C#, so there was nothing to compare.
- Other platforms than Linux x64.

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

## C# safety and native storage, Linux x64

This section preserves the observations recorded through `726caf4`.
“Current” in its table refers to the second sample. Neither its counts
nor its self-build certify a later compiler.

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
A warmed pool allocated zero in this probe but retained the buffer after
return. Keep native ownership and synchronous spans over bounded windows.
That reader capped its window at four bytes. The current reader
uses bounded spans, retries an incomplete scalar at the next boundary
and rejects malformed input. The writer reserves the encoded byte count.

The comparison uses the archived Linux sample at a26fbfb for generated
source counts. This is a shape comparison across selections, including
repeated programs. The new run uses host 978466298 and JS ced62da.

| Selections | Programs | Earlier NullRef | Current NullRef | Multiple bindings | Binding inside a shorter block |
|---|---:|---:|---:|---:|---:|
| Called, including public projections | 3989 | 10242 | 35 | 20 | 15 |
| Additional internal roots | 5422 | 10359 | 48 | 30 | 18 |
| Compiler, first generation | 1 | unmeasured | 644 | 24 | 620 |

The emitter folds a transient reference into the operation that consumes
its address. A suppressed projection has no evaluation left between them.
A scoped ref in a branch would shorten a returned loan assigned at a join
(CS8374). Emit the projection on the original place there. Retain the
declaration before control flow when the defining block ends before use.

Roslyn counted 35 unsafe runtime types at 5704b74 and zero after narrowing.
The new runtime has 51 individual unsafe members and 143 statement blocks.
Unsafe.AsPointer fell from ten to eight. Four additional Unsafe.SizeOf
queries replace generic sizeof expressions that required unsafe contexts.
Total Unsafe calls rose from 17 to 19. SizeOf reads no storage.

The prepared Linux reader passed all shared calls and additional closed
roots, including the six separately selected public projections. The three
NativeAOT compiler generations published successfully. The second and
third generations reproduced the complete generated tree byte for byte.
The allocation probe anchors the live counter on the class declaration
and checks that it instrumented both allocators and both matching frees.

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
