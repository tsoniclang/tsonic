# Measurements

These measurements answer three questions before the design is written: whether the backend can write C# source instead of IL, where the memory of owned values lies, and how an error leaves a function.

## 1. How it was measured

- **Computer.** AMD Ryzen 9 5900X, 24 threads, Linux x64. Each run could use 4 processors and 6 GB, without swap.
- **Version.** SDK 11.0.100, NativeAOT, `OptimizationPreference` set to `Speed`, runtime async on, invariant globalization.
- **Load.** Other builds ran on the machine. The load average over one minute was between 0.8 and 5.7 of 24, and stands at each table.
- **A time** is that of one operation, or of one element where the row says so. Each case runs once to warm up and then nine times. The tables have the median. Where the best run differs by more than a quarter, both are given. Differences below 15% say nothing.
- **Bytes** are what the collector gave out for one operation.
- **Programs.** Written by hand in the form that a backend would write. They are not output of a compiler. They are not in the repository.
- **Date.** 2026-12-26.

## 2. Loans: the three reasons for IL

The former design wrote IL, because C# refuses a reference to a value that holds references, an array in place of such values, and a returned reference that its own rules do not follow. All three compile in C# and give the right result:

| Form | In C# |
| --- | --- |
| a reference to a value that holds references | a pointer to the `ref struct`: `View*`. The warning CS8500 is switched off. A `ref struct` lies only on the stack, and the stack does not move, so the address stays right. Or a `ref byte` with `Unsafe.As`. |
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

So a plain address may point to the stack and to native memory. It must never point into an object of the collector that is not pinned.

An async function has no fixed stack. After a wait its locals have another address, and references are lost. The [specification of runtime async](https://github.com/dotnet/runtime/blob/main/docs/design/specs/runtime-async.md) says this for by-reference variables. A value that is lent across a wait needs a cell outside the function.

## 4. Where owned memory lies

Three forms of the same program:

- **managed**: arrays, strings and classes of .NET, with our own list around the array
- **malloc**: `NativeMemory.Alloc`, freed at the point that the language fixes
- **pool**: the same, with lists of free blocks by size for each thread, up to 512 bytes. 30 lines of C#.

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

## 5. Values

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

## 6. Numbers

Load 3.

| | |
| --- | --- |
| `int32` plus with a check: `checked`; computed wide and compared; no check | 2.86; 3.21; 2.87 ns |

`checked` gives an `OverflowException` for `*`, `-`, unsigned `-` and `+`, a conversion to a smaller type, and a conversion of a float that does not fit or is not a number. `min / -1` gives it too, and a division by zero a `DivideByZeroException`.

## 7. Errors and releases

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

## 8. Tasks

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

## 9. Building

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

## 10. Not measured

- The pool with many threads: blocks that one thread makes and another one frees, and memory that a program keeps after a peak.
- A program with a large heap that lives long, in the managed form.
- An async sequence.
- Maps in native memory.
- Comparison with IL. Every form of the trial can be written in C#, so there was nothing to compare.
- Other platforms than Linux x64.
