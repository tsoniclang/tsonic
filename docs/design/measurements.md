# Measurements

What was run and measured with Mojo. The other parts refer to the ids.

## 1. How it was measured

- Use Mojo 1.3.0 (build 421b1046).
- The machine runs Linux x64 with 24 logical processors. The probe reruns used one or two logical processors, up to 12 GiB of memory and no swap. Section 4 gives the conditions for the client builds.
- Times without a unit are nanoseconds per operation at `-O3`. Other work ran on the same machine. Small differences in these samples do not establish an advantage.
- The [probes](../../test/cost/probes) are small hand-written programs. They test particular operations in isolation. P35 uses the backend and the current runtime.
- To run P8 from the repository root use `mojo build -O3 test/cost/probes/values/P8.mojo -o .temp/p8` and `.temp/p8`. For other probes substitute the source in its subject folder. For an address or thread check use `-O1 --sanitize address` or `-O1 --sanitize thread`.
- For P12 and P13, generate the source with `python3 test/cost/probes/build/P12.py c 800 > .temp/probe.mojo` or `python3 test/cost/probes/build/P13.py 2500 > .temp/probe.mojo`. Run `/usr/bin/time -f '%e s %M KiB' mojo build -O3 .temp/probe.mojo -o .temp/probe`. The code size is the first column of `size .temp/probe`. Each compile time is one sample.

## 2. Results

| Id | What | Result | Program |
| --- | --- | --- | --- |
| P1 | releases | `P1_plan` reports the releases after a commit and after a failure. `P1_flag` takes a value only while the flag is set. `P1_scope` shows Mojo freeing a value after its last use. These examples do not test every possible missing release. | `P1_plan`, `P1_flag`, `P1_scope` |
| P2 | loans | Mojo refuses `two(l[0], l[1])` with two `mut` inputs in `P2_excl2`. The wildcard form in `P2_excl` runs. `P2_views` prints the release after the read for the wildcard and before the read for the untracked origin. | `P2_views`, `P2_excl`, `P2_excl2` |
| P3 | order | `a + bump(a)` = 12 where Tsonic requires 2; the same for inputs, fields and texts. `(a + 0) + bump(a)` and `Int32(a) + bump(a)` = 2. `o.inner.value + replace(o)` = 51, required 6. `a[0] + set(…)` through another loan = 71, required 11. `a[Int(i)] + bump(i)` = 11 as required: the index is a call and is read in time. A loan as a name is read late. | `P3_order`, `P3_late` |
| P4 | numbers and text | `-7 // 2` = -4. Addition and negation wrap. `Int32(3e10)` = 0, `Int32(nan)` arbitrary, `UInt8(300.0)` = 48. `5.5 % -2.0` = -0.5. `1e20` prints as `1e+20`, `1e-7` as `1e-07`, `100.0` as `100.0`. `"ΑΣ".lower()` = `ασ`. `strip` leaves U+00A0 and U+2003. `"ß".upper()` = `SS`. Division: see [part 4](lld/04-functions.md#12-numbers). | `P4_conv`, `P4_text`, `P4_div`, `P4_div2`, `P4_div3` |
| P5 | arithmetic | For `a = 1 + 2⁻²⁷`, the product and addition in `f(a, a, -(a * a))` round together and leave 5.55e-17. Separate rounding gives zero. Both results are valid. A chain of 50 million multiply-adds took 42.85 ms with native rounding, 0.86 ns per step. | `build/P5` |
| P6 | blocks | Link the counter as an object file. At both `-O0` and `-O3`, the list and text hold two blocks, then zero. The final allocation leaves one block at `-O0` and zero at `-O3`. With a shared counter loaded after the Mojo runtime even the first count is zero. | `cc -fPIC -c test/cost/probes/storage/P6.c -o .temp/probe.o` then add `-Xlinker .temp/probe.o` to the build of `storage/P6_blocks.mojo` |
| P7 | modules | circles of imports, also with classes that refer to each other; folders without `__init__.mojo`; a start file outside of the package; a native file through a link to its folder, with a relative import in it, and a folder name in backticks. Built with `-I test/cost/probes/build/P7` and `app/main_.mojo`, and with `-I test/cost/probes/build/P7/native/output` and `start.mojo` there. | `P7/app`, `P7/native` |
| P8 | access | All three forms of the sum take about 0.00002 per element. The compiler can eliminate the loop. `a[i] += b[i]` takes 0.264 with the explicit check and 0.263 by hand. An unknown function value takes 1.08 and an inlined callee 0.22. | `P8` |
| P9 | layout | own union with a tag 32 bytes, `Variant[String, Int32]` 32, `Optional[String]` 24, `Optional[Int32]` 8, `Optional` of our box 16. An arm that cannot be copied cannot be moved out of `union` by `case`. Table of functions in static memory works. Constructor that fails after each field: right releases. Array of owners taken apart works. Order of `Dict` after removing and adding again is right. Maps: see [part 2](lld/02-values.md#8-maps-and-sets). Mojo refuses `P9_un`, `P9_un3`, `P9_dict` and `P9_dict2`: they show what `union` and `Dict` cannot hold. | `P9_st`, `P9_un`, `P9_un2`, `P9_un3`, `P9_table`, `P9_ctor`, `P9_rec`, `P9_owners`, `P9_owners2`, `P9_dict`, `P9_dict2`, `P9_s5`, `P9_s6` |
| P10 | errors and counts | With alternate calls failing, a typed failure takes 1.52 per call and `Error` takes 3.65. Without a failure the two forms, raising and nonraising, take 1.29 and 1.10. Atomic increment and decrement take 3.15, `ArcPointer` copy and drop 3.03, long `String` copy and drop 3.07. The literal string gives no measurable time per copy. | `P10_s4`, `P10_nested` |
| P11 | suspension | See the [generator table](lld/05-tasks-and-threads.md#2-the-frame). For five nested calls without a loop, frames in place take 2.41 when ready, 2.07 with one wait and 7.76 when moving the waiting frame. One block per frame takes 14.91 when ready and 183.64 with one wait. The address checker runs cover end, break, failure, close before starting, close during a wait, an untaken item and 100,000 ready items. | `P11_s2`, `P11_s2b`, `P11_s2c`, `P11_s2d`, `P11_gen`, `P11_agen`, `P11_agen2`, `P11_poll`, `P11_s3` |
| P12 | instances | With 800 closed functions, the build takes 13.92 s, peaks at 815,936 KiB and emits 243,966 bytes of code. The parameterized form takes 5.79 s, 688,364 KiB and 128,906 bytes. With 100 functions the times are 3.40 s and 2.61 s. The closed form uses types with different field names. | `P12.py` with `c 800` or `g 800`, then `c 100` or `g 100` |
| P13 | compile time | For 41,248 lines in 2,500 functions with owners, failures and loops, `-O0` takes 74.54 s and 2,738,588 KiB, `-O1` takes 60.89 s and 829,604 KiB and `-O3` takes 31.63 s and 830,004 KiB. The small `P13` takes 2.06 s at `-O3`. | `P13.py 2500`, `P13` |
| P14 | stack | `down(100000)` returns 50,000. This does not measure the number of native stack frames after optimization. | `P14` |
| P15 | threads | `pthread_create` with a function of Mojo works. 1,000 results from new threads that wake a waiting thread: 21.2 µs each. Lock with its owner: taken twice is noticed; take and give 3.55. | `P15_th`, `P15_wake` |
| P16 | libraries | `mojo doc` takes about 0.6 s for `shapes` from source or from a compiled package. An exact function type chooses the matching overload. `P16_misc` checks a closure and the text of two errors. `P16_ver` finds the first package on its search path. | `P16_link`, `P16_link2`, `P16_misc`, `P16_ver` with `-I test/cost/probes/libraries/P16 -I test/cost/probes/libraries/P16/one`. Use `mojo doc test/cost/probes/libraries/P16/shapes`. |
| P17 | loop | A signals and B continues while the caller awaits B alone. One run of 20,000 closes against sends gave 4,579 items taken, 2,274 closes with queued wakes, 6,627 late items and 6,520 after loop shutdown. All three runs, optimized, address and thread checks, released all 20,001 items. `P17_hop` took 0.43 per step with a list and with a ring. In `P17_ready` the initial recursive calls can exhaust the native stack at depth 100,000. | `P17_loop`, `P17_chain`, `P17_chain2`, `P17_ready`, `P17_hop` |
| P18 | loans with two accesses | With `-O0`, `-O3` and the address checker at `-O1` and `-O3`, equal results for all cases listed in [part 3](lld/03-loans-and-releases.md#5-rules-for-loans), section 5. Mojo refuses a write through a pointer for reading and a pointer for reading where one for change is needed. It accepts a pointer for change where one for reading is needed, and two overlapping inputs with the wildcard. An input `x: T` with a number or another `TrivialRegisterPassable` type has another address than the variable of the caller; with `ref x: T` it is the same. A pointer to such an input that was returned gave a wrong value with `-O3` and the right one with `-O0`; the address checker reported nothing. | `P18_loans`, `P18_byvalue`, `P18_args` |
| P19 | deep releases | For 524,287 nodes, recursion takes 21.70 per node and a work list takes 21.92. With one failure per thousand the times are 21.51 and 21.25. Both orders and last errors agree. The list reaches 19 entries. A million nodes through the last field take 19.49 with one entry, through the first field 35.76 with a million entries. | `P19_tree2` keeps the last error. `P19_tree` keeps the first. |
| P20 | checks in Mojo's library | 20 calls at their limits with `-O0`, `-O3` and `-O3 -D ASSERT=none`. Subscripts of `List`, `Span`, `Array` and `String`, a part of a list and `pop` are checked in the first two and not in the third: `list[5]` gave 0, `array[5]` an address, `list[1:9]` a length of 8. `Optional.value()` ends the program in all three. `atof` raises in all three. `Int.MIN // -1` ended the program with `-O0` and gave an arbitrary number with `-O3`; `1 << 64` gave 1 and arbitrary numbers. `factorial(25)` gave another arbitrary number in each build and no error; its documentation is "Computes the factorial of the integer." `x // 0` and `x % 0` gave 0. The output of `mojo doc` on `std.mojoc` has 435 module-level overloads. Counting every entry in `functions[].overloads` recursively under modules, packages, structs and traits gives 2,449. | `P20_limits`, `P20_fact`, with the name of a case or a number as the argument |
| P21 | errors in releases | The body fails with E, two releases then throw A and B. In a function and in a frame that is closed: trace `E A B`, error B. A replacement whose release fails: the error of the release goes on, and the new value is in the place. Also with the address checker. | `P21` |
| P22 | tokens | A wake for an earlier wait of the same live task, a second wake for the same wait, and a wake after a close do nothing. The right one goes on once. One thread only. | `P22` |
| P23 | `Shared` and `Weak` | A hook that upgrades a `Weak` to its own block gets nothing, and the block lives until the hook and the fields have ended, also if that `Weak` is the last one. 20,000 rounds with an upgrade on another thread during the last step down: 20,001 cleanups, 20,001 blocks freed, no value came back from inside a hook. With `-O3`, the address checker and the thread checker, no report. | `P23` |
| P24 | a pattern as a constant | A function computes a list of steps from the text `ab+c` at compile time. The list is in static memory through `global_constant`, and a struct with a pointer of the origin `ImmStaticOrigin` refers to it. Two calls give the same address. The same with `-O0` and `-O3`. Mojo refuses a field with a wildcard origin and accepts `ImmStaticOrigin`. | `P24` |
| P25 | a closure for a library around a function value | Capturing the function value itself gives the warning that the closure does not track a wildcard origin. A copy of its two pointers with an untracked origin gives none. If the function value is used once more after the call, the text in its environment lives until then: the result is 50 with `-O3`, and with the address checker, which reports nothing. Without this use the text is destroyed before the call: what it reads is arbitrary, 3 in one run, and the address checker reported nothing. Mojo refuses the first program, because it writes `read` where Mojo now wants `imm`. When the last one, without the use after the call, ran again, it ended with a failed allocation. The closure can capture the loop for change beside it. | `P25_capture`, `P25_capture2`, `P25_capture3`, `P25_capture4`, `P25_capture5` |
| P26 | loans of unions | A loan of `A \| B \| int32` is a struct with a word, a tag and an origin parameter. A loan of an `A` that a function returns as such a loan, stored in a struct and used after the last mention of the owner: the text is there. `===` of two loans of one object is true, and an `Atomic` behind the union changes the object itself. Arms that are a number, and absence. A call that tests the tag and reads a field: 1.26 with a reference to the union, 1.37 with the loan, which the caller makes each time. `int32 \| null` by value 1.05, as a pointer 1.05. An input `x: T` is the place of the caller for a struct, `String`, `List`, `Array[Int32, 2]` and `Optional[String]`, and a copy for `Int32` and `Optional[Int32]`. A class that is lent as an interface, and that as an arm of a union, returned from two functions and used after the last mention of the owner. | `P26_loans`, `P26_cost`, `P26_address`, `P26_views` |
| P27 | function values | Values of one type with an environment in the frame, one in a block, and a declared function with an adapter. Each environment begins with its release function or with none. The pointer in the value has the wildcard for reading. The environment in the frame, whose last mention is before the calls, is there in each call. | `P27_values` |
| P28 | constants | A struct of numbers with an array, and an array of unions of numbers, are in static memory through `global_constant`. Mojo refuses it for a struct with a `String` (`P28_text`) and for a `List`, of which no program was kept. `P28_table`: a table with texts that is made at the first use and kept by the loop is made once, and a loan of a row leaves the function. There too: `_ = file^` at the end of the scope runs the destructor there, and not after the last use before it. | `P28_plain`, `P28_union`, `P28_text`, `P28_table` |
| P29 | `Atomic` behind a loan for reading | `store` through a pointer whose access the runtime has raised, in the same function and in one that is not inlined: every read sees the new value. | `P29` |
| P30 | small forms | `Array[Optional[Row], 3](fill_with=…)` takes a `Row` without a copy. `swap` of two different places through wildcard pointers is right, and for one place twice it was right as well, which Mojo does not promise. A type with the trait `Copyable` is not copied by `var q = p`: Mojo refuses `P30_copy`. A type can be `Copyable` and `not Deinitable`. | `P30_fill`, `P30_swap`, `P30_copy`, `P30_plan` |
| P31 | choosing a function at run time | Mojo 1.3.0 refuses the address cycle in `P31_circle`. In three runs of 100 million calls, a number with five branches takes 1.83–1.84 and an address 1.51–1.52. In `P31_moved` Mojo refuses to consume `o` after taking a reference with its exact origin while the wildcard lives. | `P31_circle`, `P31_numbers`, `P31_moved` |
| P32 | text loan in a branch | The shared case formats present and missing paths. Each pair must give one bracketed number and one empty pair of brackets. This case needs an optimized run as well as the address checker. The checker missed an earlier read after a conversion temporary ended. | `loans/choices/constant-choices:present-and-absent-paths` in the shared corpus |
| P33 | native callbacks | The generated types module imports a native trait. `mojo doc` records the bound `Tick` and the parent `Callback`. Three samples of 100 million calls each give equal results and one end, 1.06–1.07 ns per direct call and per call through the trait. | Build `test/cost/probes/libraries/P33/main.mojo` or run `mojo doc` on `timers.mojo` there. Both need `-I dist/mojo -I test/cost/probes/libraries/P33`. |
| P34 | native coroutines | With Mojo 1.3.0 `g1` completes two nested calls in about 3 ns per pair. `g5` adds a third call and the build fails on a tail call with incompatible return types. `h3` builds with `-O3` and fails with `-O0`. `h5` cannot dispose of the unawaited coroutine with its owned input. | `coroutines/g1`, `g5`, `h3`, `h5` |
| P35 | generator dispatch | For ten million indices, yielding those indivisible by three, the best of 15 runs took 14.98 ms or 1.50 ns per input index. The hand-written loop took 20.22 ms. Both versions counted zero allocations. One million runs of five nested awaits took 231.51 ms and 182.62 ms, with 5,000,001 and 5,000,000 allocations. | `node --test --test-name-pattern 'the cost of waits' test/cost.test.mjs` |

P26 to P30 gave the same output with `-O0`, `-O3`, and with the address checker at `-O1`, except for `P26_cost`, which ran only with `-O3`.

In `P17_chain` a single frame advancing immediately took 35.81 for ready results and 57.46 with waits. Queuing every outcome took 234.97 and 216.29. `P17_chain2` queued one step per outcome and took 52.52 and 52.34. The [runtime](lld/05-tasks-and-threads.md#4-await) continues immediately for a ready result and queues the waiter on completion after suspension. P35 measures the generated code.

## 3. Outside the probe comparisons

- Whole programs. Section 4 records a client build. These probe times cannot predict an application's throughput.
- The engine for patterns: how long Mojo takes to compute the steps of a literal while it builds, and the speed of the search.
- `Position` with and without its text, and the loop over a text.
- Records and unions in one module that all others import: the compile time of a large program with it.
- Closed instances against parameters for functions that are larger or used with more types.
- A mutex with several threads that wait.
- `owned` inputs of large structs: a move copies their bytes, and Mojo passes them by address inside.
- ARM and macOS.

## 4. Release runs in a fetch client

The same sources and installed libraries of the shared `fetch/request` client were built on Linux x64 with Mojo 1.3.0. Each build used up to eight processors and 14 GiB with swap off. These are individual measurements while other work ran. Peak RSS is from GNU time. The text column is from `size`. The three completed executables printed `records-request ok`.

| Form | Optimization | Seconds | Peak RSS (KiB) | Text (bytes) | File (bytes) |
| --- | --- | ---: | ---: | ---: | ---: |
| Nested release tails | -O1 | 543.53 | 10,480,548 | 19,857,182 | 20,106,648 |
| Nested release tails | default -O3 | killed by the memory limit | unavailable | unavailable | unavailable |
| Flat releases | -O1 | 15.69 | 780,872 | 796,274 | 1,047,960 |
| Flat releases | -O3 | 16.06 | 688,456 | 809,362 | 1,032,256 |

Mojo source excluding the runtime grew from 11,220 lines (464,003 bytes) to 12,313 lines (488,768 bytes). The main module grew from 3,162 lines to 4,194. Its 557 native finalizers became six, each with one store. Keeping the last failure in a variable lets Mojo generate each release once per exit. Emitted text still grows with both the number of exits and the number of live owners. The current check is `node --test --test-name-pattern 'the size of a run of releases' test/cost.test.mjs`. For 10, 20 and 40 owners it counts 331, 1,061 and 3,721 lines. It bounds the size per exit. It does not reproduce the earlier compiler.

## 5. CPU vectors

The [SIMD comparison](https://github.com/tsoniclang/libs/blob/main/simd/docs/design.md#checks)
pairs each operation with handwritten Mojo. The Linux x64 run used
Mojo 1.3.0. After one warmup, take the minimum of 15 measurements
for each side. Times below are milliseconds per batch. The ratio
divides the vector time by the handwritten time. The [limit](lld/08-tests.md#6-cost)
applies to each operation separately.

| Operation | Vector (ms) | Handwritten (ms) | Ratio |
| --- | ---: | ---: | ---: |
| Checked dot product | 0.098772 | 0.098312 | 1.0047 |
| Checked multiply-add | 0.050730 | 0.060681 | 0.8360 |
| Unchecked dot product | 0.098611 | 0.098452 | 1.0016 |
| Unchecked multiply-add | 0.050521 | 0.051060 | 0.9894 |
| Shuffle | 0.021091 | 0.044630 | 0.4726 |
| Saturating addition | 0.029770 | 0.040031 | 0.7437 |
| Masked load | 0.047001 | 0.064391 | 0.7299 |

## 6. Generator controls

Mojo 1.3.0, Linux x64, one CPU, `-O3`, shared b1a96f3e3, writer 05bb729.
Use [part 8 §6](lld/08-tests.md#6-cost). Each time is the best of 15 in milliseconds.
Ratios use the unrounded times. Blocks count native allocations in the final round.
All eight new controls checked the result and pending turns in every round.
For 100,000 inputs the sum is 3,333,266,667 or 4,166,633,334 with a second traversal.

| Function | Generated | Hand | Ratio | Blocks generated / hand | Pending turns |
| --- | ---: | ---: | ---: | ---: | ---: |
| items (10 million) | 32.42 | 11.85 | 2.735 | 1 / 0 | — |
| nested (1 million) | 148.51 | 115.25 | 1.289 | 5000001 / 5000000 | — |
| asyncReady | 2.45 | 0.14 | 17.787 | 2 / 0 | 0 |
| asyncWaiting | 1.62 | 0.29 | 5.520 | 100 / 0 | 98 |
| bodyWaiting | 0.37 | 0.16 | 2.276 | 67 / 0 | 65 |
| delegated | 1.91 | 0.13 | 14.752 | 2 / 0 | 0 |
| tree | 28.39 | 0.30 | 94.309 | 4095 / 5 | 0 |
| passed | 0.31 | 0.13 | 2.389 | 1 / 0 | 0 |
| stored | 0.31 | 0.13 | 2.312 | 1 / 0 | 0 |
| repeated | 0.46 | 0.20 | 2.251 | 2 / 0 | 0 |

The earlier items run with just one selected producer took 7.62 ms against 11.42 ms with zero blocks.
With three producers of the same item type the handle checks a frame number on next and end.
Delegation steps through each enclosing frame. The recursive case allocates a frame per branch and leaf.
Its hand control keeps pending right bounds on one stack. The six synchronous ratios over 1.1 fail the test.
