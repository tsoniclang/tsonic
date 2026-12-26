# Work

What is to be written, in which order, and how it is checked. The design does not depend on this page, which goes away when the work ends.

Implementation proceeds in the order below. Tests accompany each slice and run after approval.

## 1. How the work goes on

1. Take the next slice of [section 2](#2-slices). Its files are those of the list in [part 1](design/lld/01-output.md#1-directory-structure).
2. Obtain design approval for changes. Update the HLD, LLD and handbook before dependent code.
3. Write the whole slice. Test after a large piece of work, not after each change.
4. Collect all failures of a run and correct them by their cause.
5. Take the names of the cases that work now out of the list `pending`, and commit this with the code.

`src`, `libraries` and `command` are written in the language that the released compiler knows. The JavaScript target compiles them for Node until the command builds itself.

**Progress.** The initial estimate used 5,728 calls in 3,813 cases. Read the actual corpus from the shared runner at each slice, including new groups. The table below records this original estimate. While the target is being built, a case that needs a missing part ends with RUST_UNSUPPORTED, and its name is in `pending`. The runner compares the list with what happens, in both directions. Track finished cases against the current total. There is one shared expectation per case. The temporary pending list must be empty at release.

## 2. Slices

| | Contents | Lines of the product | Cases with calls | Together | Needs |
| --- | --- | ---: | ---: | ---: | --- |
| 1 | the way from the command to a program that runs | 10,340 | 569 | 569 | |
| 2 | records, loans in every place, finalizers, handlers, external functions | 1,150 | 304 | 873 | 1 |
| 3 | unions, absence, fixed arrays, `switch`, constants, deep structures | 1,870 | 922 | 1,795 | 2 |
| 4 | lists, slices, maps, sets, positions, all of text, floats as text, `for…of` | 1,820 | 713 | 2,508 | 3 |
| 5 | function values, interfaces, `Shared`, `Weak`, `Atomic`, `Mutex` | 1,340 | 1,054 | 3,562 | 4 |
| 6 | tasks, sequences, background, the loop | 1,850 | 169 | 3,731 | 5 |
| 7 | patterns | 1,480 | 38 | 3,769 | 4 |
| 8 | the reader of crates, native files, `Unknown` | 4,500 | 44 | 3,813 | 6 |
| 9 | the compiler builds itself | 910 | | | 1 to 5, 7, 8 |
| 10 | distribution and libraries | in their repositories | | | 8, 9 |
| 11 | GPU program selection, storage and shader, native provider, hardware proof | estimate during slice 11 | | | 1–6, 8, GPU package |

- **The lines** are planning estimates ([section 4](#4-sources-and-estimates)), without tests.
- **The cases** were counted by looking for the words of each part in the sources of the cases, and each case counts for the last slice that it needs. The exact lists come from the run at the end of a slice. A slice ends when nothing waits that belongs to it, not at a number.

**Groups of shared cases.** The number of cases with calls that a slice adds to each group:

| Group | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| arrays | | | 54 | 20 | 2 | | | 1 |
| ast | 1 | 2 | 15 | 35 | 16 | 3 | | |
| classes | 52 | 35 | 25 | 4 | 14 | 1 | | |
| closures | | | | | 266 | 4 | | |
| code | 2 | 1 | 1 | | 83 | | | 1 |
| concurrency | 3 | 1 | 2 | | 41 | 86 | | |
| constants | 51 | 33 | 202 | 72 | 102 | 2 | 3 | |
| failure | 3 | 31 | 10 | 4 | 18 | 18 | | |
| functions | 53 | 15 | 39 | 30 | 32 | 1 | | 1 |
| generics | 34 | 6 | 197 | 128 | 166 | 2 | 1 | |
| interfaces | 1 | | 4 | 2 | 72 | 1 | | |
| lists | | 8 | 20 | 83 | 15 | | | |
| loans | 35 | 56 | 108 | 37 | 71 | 5 | 1 | |
| loops | 18 | 4 | 3 | 17 | 8 | 38 | | |
| maps | | | | 53 | 4 | | | |
| modules | 67 | 9 | 4 | 2 | 17 | | 1 | 28 |
| numbers | 83 | 6 | 6 | 30 | | | | |
| ownership | 52 | 40 | 52 | 9 | 57 | 4 | | |
| patterns | 1 | | | 3 | 2 | | 32 | |
| records | 37 | 45 | 65 | 40 | 38 | 1 | | |
| results | 23 | 4 | 8 | | 11 | | | |
| slices | | | | 82 | 1 | | | |
| syntax | 19 | 1 | 3 | 1 | 4 | 1 | | |
| text | 30 | 4 | 4 | 42 | 2 | | | |
| unions | 4 | 3 | 100 | 19 | 12 | 2 | | |
| unknown | | | | | | | | 13 |

### Work after the first synchronous pass

The first Linux x64 pass selected 3,730 of 3,953 shared cases with calls.
All 146 numeric and 3,584 other selected cases passed in debug after
targeted retries. The [first round](#first-linux-round-closed-synchronous-programs)
lists the initial operation and interface gaps. The 223 unrun cases are
listed separately by group. Keep the full shared runner authoritative.
An untested case can still succeed or fail. Only an observed temporary
refusal belongs in the pending list.

| Slice | Still to verify or implement |
| --- | --- |
| 1 | Both entry conventions for tasks, including a synchronous main returning a task. |
| 2 | Independent public lifetimes, replaced providers and borrowed iterator frames need shared metadata. Check nested native conversions and callback retention through suspension. |
| 3 | Keep the nested constant, loan projection and explicit absence tests in every round. |
| 4 | Measure text and list extension at a write. Run the deterministic R26 distribution against Node and measure formatting costs. |
| 5 | A public parameter requiring an interface without a delivery still needs shared signatures. Check native copy contracts and cross-thread owners and guards. |
| 6 | Task start, task cancellation and background release. Synchronous and async sequences, infallible advances, protected close, waits inside handlers and finalizers. Local signals, stall detection, worker wakeups, program hooks and shutdown. Check descriptor cancellation and peer close on Linux epoll and Darwin kqueue. Verify per-loop idle time and independent loops on worker threads. |
| 7 | The staged reader ran with the selected pattern corpus. Compare the remaining generated pattern operations against Node. |
| 1 and 8 | Record alias labels and duplicate symbols across independent library roots passed. Distinct aligned record aliases still require shared identity. |
| 1 and 4 | Link staged CPU vectors and compare lane semantics, native blocks and costs on both hosts. |
| 2 and 4 | Link staged memory and pointer adapters and check selected allocators with partial release and Miri coverage. |
| 9–11 | Measurements, packaging on the supported hosts, library integration and the GPU provider and hardware tests remain separate rounds. |

### Slice 1: from the command to a program

| | |
| --- | --- |
| Language | numbers, truth values, texts with `+`, templates and comparison, functions, branches, `while` and `for (;;)`, modules, classes with a hook and constructors, loans as inputs, in variables and in fields of a class, lists with a literal, `add`, `count` and an index, `throw` and errors through calls |
| `src/tree`, `src/printer` | everything except `enum` |
| `runtime` | `Cargo.toml`, `lib.rs`, `src/runtime/catalog`, `fault`, `storage/place`, `storage/space`, `text/text`, `numbers/{number,small}`, `collections/list`, `collections/slice` with the check, `async/start` with `plain` |
| `src/layout` | `layout`, `class`, `shape`, `loan`, `raising`, `release` |
| `src/selection` | everything except `links`, `native`, `closures`, `arguments` and `kernels`. An external function is refused with RUST_UNSUPPORTED. |
| `src/emit` | `body`, `module`, `routine`; `frame`; `slots`; `control/{control,jump,part,scope}`; `operations/{build,call,compute,list,transfer}`; `releases/{ending,flags,handler,release}`; `types/{struct,typing}`; `values/{array,constant,number,place,text}` |
| `src/project`, `command` | everything. `installed` gives an empty list, and `describe` checks only the versions. |
| `scripts` | `build`, `target`, `target-sources` |
| Tests | the groups structure, output, runtime, cases, programs, memory and command, with their `support` |

It ends with this program, written with `npx tsonic new rust` and built with `npx tsonic build` followed by the printed Cargo command:

    class Entry {
      id: int32;
      log: mut<string[]>;

      constructor(id: int32, log: mut<string[]>) {
        this.id = id;
        this.log = log;
      }

      @drop
      close(this: mut<this>): void {
        this.log.add(`close ${this.id}`);
      }
    }

    function check(values: int32[], limit: int32): int32 {
      let sum = 0;
      for (let i: uint32 = 0; i < values.count; i += 1) sum += values[i];
      if (sum > limit) throw new Error(`${sum} is more than ${limit}`);
      return sum;
    }

    function store(values: int32[], log: mut<string[]>): int32 {
      let first = new Entry(1, log);
      const second = new Entry(2, first.log);
      return check(values, 10) + second.id;
    }

    export function main(): void {
      let values: int32[] = [1, 2, 3];
      let log: string[] = [];
      const sum = store(values, log);
      values.add(sum);
      if (log[0] !== "close 2" || log[1] !== "close 1") throw new Error(`${log[0]}, ${log[1]}`);
      values.add(store(values, log));
    }

It has a loan in a field and a loan of this loan, two planned releases with an order that the program checks itself, a list, and an error that goes through two calls while both owners are alive. The JavaScript target accepts it. The expected result is `Error: 14 is more than 10`, the place `src/main.ts:19:26`, and the exit code 1.

**Proof:** `cargo build` in both profiles without a warning, the same result from both, Miri with both models without a finding and without a lost block, and the cases of the first column.

Include both small formats, all conversions, checked shifts and minimum
division and remainder. Use the shared typed constants. Verify direct
rounding from large integers, halfway cases and subnormals. In slice 4
add parse and shortest formatting at each width, with independent
constant outputs. In slice 5 keep `Plain`, explicit copying and implicit
copying independent. Exercise computed extents, functions fixed at a
call and type constructor bounds through the ordinary instantiation tests.

### Slice 2: records, loans, finalizers, external functions

| | |
| --- | --- |
| Files | `emit/control/finalizer`, `emit/operations/parts`, `emit/adapters/{apply,foreign}`; `selection/{links,arguments}` for links that a caller gives; loans in results, in records and of loans |
| Proof | cases; the programs `lent` and `holes`; one program for each of the rules G1 to G8, in Miri; the cost of releases and calls against programs by hand |

The links come from the test support, as the shared adapter gives them. The reader is not needed for them.

### Slice 3: unions, absence, arrays, constants

| | |
| --- | --- |
| Files | `printer/enum`; `layout/{union,box,step,constant}`; `emit/types/variant`; `emit/values/{union,arm}`; `emit/releases/{step,stepped}`; `runtime/sharing/{block,releases}` |
| Proof | cases; the program `deep` for the forms that exist; two loans inside of one arm in Miri; the steps of a release with 1,000,000 nodes |

### Slice 4: lists, slices, maps, text

| | |
| --- | --- |
| Files | `emit/operations/map`; `runtime/collections/map`; `runtime/text/{position,split,words,unicode}`; `runtime/numbers/number_text`; the rest of `list`, `slice`, `text`; `scripts/unicode` |
| Proof | cases; 299,948 numbers with the R26 distribution as a test of `number_text`; the shared tables of text and maps; the cost of lists, texts and maps against programs by hand |

### Slice 5: function values, interfaces, shared owners

| | |
| --- | --- |
| Files | `layout/{environment,thread,view}`; `selection/closures`; `emit/operations/closure`; `emit/types/{arrow,environment,interface}`; `emit/values/{shared,view}`; `emit/adapters/plain`; `runtime/storage/function`; `runtime/sharing/{count,shared,mutex}` |
| Proof | cases; the programs `weak` and `deep`; the generated sets for closures and releases; owners and locks on eight threads, with the thread checker |

**Measurement of the compiler.** After this slice the backend can emit the shared compiler, which has no tasks. Its output is built with the settings of R25. Section 3 says what follows from the result.

### Slice 6: tasks and sequences

| | |
| --- | --- |
| Files | `runtime/async`; `layout/size`; `emit/control/suspend`; `selection/exports` for functions that need a loop |
| Proof | the proofs of [part 5](design/lld/05-tasks-and-threads.md#12-tests); closing at every wait, in Miri; 10,000 background tasks; 100,000 items that are ready at once; a thread with a loop of its own |

### Slice 7: patterns

| | |
| --- | --- |
| Files | `runtime/text/{pattern,pattern_create,pattern_matches,pattern_search,pattern_steps}`; `emit/values/pattern`; `scripts/pattern-reader` |
| Proof | the shared list of patterns, texts and expected results from Node; the proofs of [part 4](design/lld/04-functions.md#14-tests) for patterns |

`pattern_reader.rs` is the first part of the shared compiler that this backend compiles. Run `node scripts/build.mjs --runtime` to stage the complete crate under
`dist/runtime`. Package that crate at `runtime/`. The checkout runtime
alone supports literals. Dynamic construction requires the generated
reader. A reader diagnostic stops staging and must block packaging.

### Slice 8: crates and native files

| | |
| --- | --- |
| Files | `libraries`; `command/{describe,links}`; `emit/adapters/callback`; `emit/values/unknown`; `runtime/storage/{guard,unknown}`; `selection/native` |
| Proof | cases of the group unknown and those with a library; the groups libraries, contract and command; the programs `foreign` and `panic`; a package that uses `std::fs`, `regex` and a native file of its own |

The reader is written in this order, and each step has a proof of its own:

1. `cargo`, `tool`: locked offline metadata and the cache of signatures. Verify the no-tool path and invalidation of stale answers.
2. `document`, `homes`: the public items of `core`, `alloc`, `std`, `regex` and `indexmap` with their public paths, compared with the paths that the documentation has.
3. `signatures`, `forms`, `lifetimes`, `bounds`: each row of the tables in [part 6](design/lld/06-libraries.md#5-forms), with a small crate.
4. `overloads`, `shapes`, `describe`: the answer to the shared compiler. A count of what is left out of `std`, with the reasons, shows which form is worth adding.
5. `links`, `native`: calls that are built and run.

### Slice 9: the compiler builds itself

The [compiler build plan](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/10-self-build.md#native-commands)
assigns the shared compiler and the JavaScript and Rust commands to Rust
after the current release. Build each command from its own entry point.
Keep the Node bootstrap for comparison. Share the host file and process
contracts and keep package interpretation in the reader
of each target. For each executable record size, peak memory and time
to compile the same input. Compare diagnostics, files and exit status
with the bootstrap before switching distribution.

| | |
| --- | --- |
| Files | `platform`; `scripts/{command-package,native-command}` |
| Proof | the output of the native command is that of the command on Node, byte for byte, over two generations; the last two rows of [part 7](design/lld/07-command.md#7-tests); nesting of 128 on the stack of an ordinary process |

### Slice 10: packaging and libraries

`scripts/binaries` with the packed launcher and native binaries, `scripts/crates` with the check of the packed crates, the handbook with `--target=rust`, and [the libraries](libraries.md). The first modules of the libraries can begin after slice 6 with native files whose links the tests give.

Add the pure JSON package after slices 4 and 8. Verify parse, stringify,
generated code and errors with its contract programs. Verify both first
hosts from installed packages including an offline second check. Retain
Linux ARM64 as a later addition to the shared table.

### Slice 11: GPU

The [device design](design/lld/09-kernels.md) belongs to this design
round. Implementation awaits Jeswin’s decision on the proposed wgpu provider with WGSL. Keep all
files in the inventory of parts 1 and 9.

1. Consume kernel instances, call sites and capture plans. Test shared
   findings, closed function parameters, host and device uses of a body,
   declaration links and refusal of unsupported device operations.
2. Consume shared WGSL shader types, packing, structured operations, source positions
   and fault notes. Prove byte layout including subranges, no crossing
   of adjacent values on writes and uniform progress after an error.
3. Link the common package. Exercise discovery with and without a device,
   feature and alias checks, transfers, queues, replay and CPU math.
4. On actual adapters check the algorithms and compare with an independent
   result. Require evidence for each claimed extension, including fault
   recovery. A machine without an adapter cannot close this slice.

## 3. Building the compiler for distribution

Build the native executable for the npm packages on each supported host. The current estimate is about 277,000 generated lines. A generated program of 267,000 lines needs 45 s and 2.3 GB in one crate with the defaults of Cargo (R25). The limit that we set is 4 GB.

- **One crate is the design**, because it needs nothing beside what the output has already.
- **When it is measured again:** with the output of the shared compiler after slice 5, and with the whole command in slice 9. Time, the largest process and all processes together are recorded, with 4 processors and with 16.
- **What does not help:** the number of units, the level of optimization and leaving out debug information change the memory by less than 15 percent.
- **What follows above 4 GB,** in this order:
  1. The output is looked at first. If one form of generated code causes the memory, this form is changed, for every program.
  2. The command becomes several crates. Eight crates need 0.62 GB and 34 s (R25). The files of the shared compiler do not import each other in a circle, so their folders can be crates. An instance of a generic function, a record or a union can name types of several crates, and then belongs to the last of them. This would be a mode of `selection/modules`, and only `scripts/native-command` would use it. It needs a change of the design in part 1, sections 6 and 9, before it is written.


## 4. Sources and estimates

Implement the Rust backend against the shared Tsonic specification, the
checked program and the Rust platform contracts. Use the shared compiler
and JavaScript project conventions where a platform choice is unnecessary.
Write the native runtime, client programs and platform bindings in Rust.
Use W3C WebGPU and WGSL specifications for the device contract. Exclude
Modular material, including Mojo sources, libraries, documentation and
generated output, from implementation inputs.

Use our own Tsonic backend sources, including the TypeScript in
tsonic-mojo, for structure, pass order, names and test drivers.
The original line estimates below were counted at a2e74e9.
They measure scope only. Write the native runtime from the specification,
the JavaScript runtime and Rust sources. Exclude .mojo runtime files.

| Part | Reference lines | Similar structure | Adapted | Platform specific | Rust estimate |
| --- | ---: | ---: | ---: | ---: | ---: |
| `src/tree` | 853 | 64 | 789 | | 900 |
| `src/printer` | 901 | 246 | 655 | | 1,050 |
| `src/layout` | 961 | 369 | 592 | | 1,000 |
| `src/selection` | 1,555 | 395 | 904 | 256 | 1,250 |
| `src/emit` | 10,874 | 1,402 | 7,779 | 1,693 | 9,100 |
| `src/project`, `src/index` | 359 | 12 | 347 | | 340 |
| `src/runtime`, TypeScript | 326 | | 326 | | 330 |
| `runtime`, native | 5,780 | | 5,780 | | 5,750 |
| `libraries` | 1,595 | | 700 | 895 | 3,800 |
| `command` | 466 | 210 | 256 | | 480 |
| `platform` | 720 | 280 | 440 | | 660 |
| `scripts` | 658 | 200 | 293 | 165 | 600 |
| **Together** | **25,048** | **3,178** | **18,861** | **3,009** | **25,260** |

The initial estimates in section 2 cover product code. Recount the Rust
files at the end of each slice. Track case coverage independently. Some
of the original Rust-specific estimates follow.

| File | Lines |
| --- | ---: |
| `libraries` without `json`, `native`, `tool`, `bytes`, `links` | 2,900 |
| `emit/types/interface`, `emit/control/jump`, `emit/adapters/{callback,plain}` | 420 |
| `printer/enum`, `printer/statement` | 250 |
| `runtime/storage/guard`, `runtime/sharing/releases`, `runtime/text/split` | 310 |
| `layout/size`, `project/start` | 180 |
| `scripts/crates` | 120 |

**Tests.** Use the shared Tsonic cases and comparison functions. Keep
the Rust clients, boundary checks, memory tests and cost references here.
The runtime has unit tests alongside its modules.

## 5. Mistakes in Rust and the right form

| Wrong | Right | Why |
| --- | --- | --- |
| a `Result` as the value of the labelled block, and `if let Err(…)` behind it | two labels, one for each way (R5) | Rust does not connect the value with the way, and refuses the use of variables that were filled (E0381, E0382) |
| `*p = v` for a place whose value was taken | `fill(p, v)` | `=` releases the old value again |
| `&mut (*p).a` that is kept in a variable | `&raw mut (*p).a` | a reference that is kept is a promise about every other access (R2) |
| `&mut list[i]` while a loan of another element lives | the address of the elements and an index | the method takes a reference to the whole list (R2) |
| `Box<T>` for an object that has loans into it | `Block<T>` | moving a `Box` ends the loans (R2) |
| the address of a value that has no variable | a variable in the block that contains every use | the temporary ends with its statement (E0745) |
| two loans for change inside of an enum with `if let Some(x) = &mut *p` | the function that gives the address of the content | the pattern makes a reference to the whole enum (R19) |
| `match &x { … }` with a release in an arm | the value into a name before | a temporary in the head of a `match` lives through all arms |
| `static` for a constant with a raw pointer | `Fixed<T>` | a `static` has to be `Sync` |
| `str::parse::<f64>` alone | the check of the text before it | it accepts `inf`, `nan`, `.5`, `5.` (R26) |
| `{:e}` alone for the digits of a float | the correction for two equally near texts | Rust does not always take the even one (R26) |
| `a + b` for integers | `a.wrapping_add(b)` | a profile with overflow checks ends the program |
| `method.await` in a function that awaits itself | a task at the call that closes the circle | a future cannot contain itself |

## 6. Risks

| Risk | What limits it |
| --- | --- |
| The format of `rustdoc` changes with versions of Rust, and the option is not stable. | `document` knows certain numbers. A program with no Rust imports and no native files does not need it. |
| The model of references in Rust is not finished. Miri has two, and they differ. | References are only inputs of a call. Every test in Miri runs with both models. |
| Miri sees only ways that a test takes. | the generated sets run in Miri completely with `TSONIC_FULL=1`; the rules G1 to G8 each have one owner in the code and are checked by reading |
| The compiler needs more memory than the generated program of R25. | [section 3](#3-building-the-compiler-for-distribution), measured after slice 5 |
| Futures inside of futures become large, or their types make `rustc` slow. | `layout/size`; the time for one module with 3,000 async functions is known (R17); the frames are compared with those by hand in slice 6 |
| Importing `std` costs 24 s once for each version of Rust. | It is only needed by a program that imports it, and the answer stays in `target/tsonic/read` for that toolchain and project. |
| Crates that need the loop of `tokio` | They do not work on our loop. The libraries choose others ([libraries](libraries.md)). A program can start such a loop on a thread of its own in a native file. |
| ARM and macOS were not tried. | `libc` has the types of each system. Gate distribution on both Linux x64 and macOS ARM64. Add Linux ARM64 later. |

## 7. Shared specification

Check each slice against its shared contracts before implementation. Changes
to the shared specification are reviewed in the shared repository. The Rust inspection rule of [part 6](design/lld/06-libraries.md#3-reading)
keeps the command from compiling its generated output.

## 8. Points that involve the libraries

| Point | Where it is written |
| --- | --- |
| npm resolves all Tsonic libraries. Native libraries add a Cargo path dependency with `src/native.rs` as root. Pure libraries need no Cargo entry. | [part 6, section 8](design/lld/06-libraries.md#8-native-files) |
| The native reference packages had 71 shared files at the count. They belong to `globals-rust`, and `node-rust` has a copy that a test compares, as on Mojo. | [libraries](libraries.md#1-what-exists) |
| Dependencies such as OpenSSL are features of the crate of a library. | [libraries](libraries.md#2-the-crate-of-a-library) |
| The work of a crate that blocks goes to a thread of the pool with `work`. | [part 5, section 9](design/lld/05-tasks-and-threads.md#9-results-from-outside) |

## 9. Assignments for library and test work

An easy assignment has an existing declaration, a direct platform
operation or portable body, a finished example and existing expected
results. Hard assignments require design, observable error rules,
lifetimes, mutable state, memory, timing, networking, or new evidence.
The classification covers both the module and its contract test group
unless stated separately. These are future assignments. No Rust module
has been implemented yet.

### Easy modules and cases

Use G for `globals-mojo/src` with cases under `globals-js/contract/cases`,
and N for `node-mojo/src` with `node-js/contract/cases`. Paths in the
first column point to the complete declarations, including overloads.
Use the named finished portable file for a model. Wait for the first
reviewed Rust native module before assigning further native wrappers.
Take the forms, rules and fixtures from the same pinned revisions as the
rest of the library. A portable body uses its original Tsonic operations.

| Easy declaration | Platform operation or existing body | Cases under the indicated root | Finished model |
| --- | --- | --- | --- |
| G `clone.ts`, `structuredClone<T extends Copyable>(value: T): T` | `copy(value)` | G `clone/` | G `clone.ts` |
| G `base64.ts`, `atob(data: string): string`, `btoa(data: string): string` | G `text/base64.ts`, `encodeBytes` and `decodeText`. Keep invalid character failures. | G `base64/` | G `base64.ts` |
| G `uri.ts` and `uri/component.ts`, URI, component and legacy conversions on strings | G `text/{hex,utf8,utf16}.ts`, percent escapes and scalar iteration | G `uri/` | G `uri.ts` |
| G `globals.ts`, named re-exports | forward each declaration after its owner is ready, no wrapper | G `globals/` and `core/` | G `globals.ts` |
| N `assert.ts`, `assert(value: boolean): void` and overloads | ordinary condition and Tsonic error | N `assert/` | N `assert.ts` |
| N `path.ts`, `join(...parts: Slice<string>): string` and other lexical functions | N `path/{parts,lexical,glob}.ts`, use reviewed `workingFolder` for relative resolution | N `path/` | N `path.ts` |
| N `querystring.ts`, `parse(text: string): QueryString` and overloads | existing component functions, option parsing and query entries | N `querystring/` | N `querystring.ts` |
| N `tty.ts`, `isatty(fd: int32): boolean` and re-exports | delegate to `process/native.ts`’s reviewed `isTerminal` backed by `libc::isatty`. Streams stay in process. | N `tty/` | N `tty.ts` |
| G `number.ts`, only `nativeIsFinite(value: float64): boolean` and `nativeIsNaN(value: float64): boolean` | `f64::is_finite`, `f64::is_nan` | G `number/` predicate cases | G `number.mojo`, then the first reviewed Rust wrapper |
| G `math.ts`, only `nativeAbs`, `nativeFloor`, `nativeCeil`, `nativeTrunc` and `nativeSqrt`, each `(x: float64): float64` | `f64::{abs,floor,ceil,trunc,sqrt}` | G `math/` matching cases | G `math.mojo`, then the reviewed Rust predicates |

Each assignment returns the declaration comparison, public module and
client cases, exact changed files and uncovered operations. Do not edit
expected results to fit Rust. A new conversion, cleanup, ownership or
failure decision goes back to the reviewer.

### Hard modules and cases

| Package or groups | Hard modules and test ownership |
| --- | --- |
| `globals-rust` | `abort`, `events`, `subscriptions`, `timers`, `performance` and `console` need signals, handler release, clocks or streams. |
| `globals-rust` | `math` and `number` beyond the easy rows, `date`, `text`, `url` and `intl` need special-value, parsing, encoding, calendar or ICU decisions. |
| `globals-rust` | `system`, `streams`, `network`, `fetch`, `websocket` and `crypto` need native state, lifetime, compression or protocol handling. Include `programs/`. |
| `node-rust` | `system`, `process`, `os`, `fs` including `fs/promises`, `child_process`, `worker_threads`, `readline` and `stream` own descriptors, partial operations, terminal state and waits. Include `fs-promises/`, `child/` and `threads/`. |
| `node-rust` | `events`, `timers`, `perf_hooks`, `performance`, `console`, `url`, `text`, `intl`, `streams`, `buffer`, `string_decoder` and `util` share state, bytes or timing. Include `perf/`. |
| `node-rust` | `network`, `net`, `dgram`, `dns`, `crypto`, `tls`, `https`, `http`, `http2` and `zlib` need protocol, cancellation, compression, memory and TLS review. Include `programs/`. |
| Both providers | All native support, including the implementation behind `tty` and `path`, signature comparisons, common source checks and multigroup native clients. Internal files follow their owning subject. |
| `@tsonic/json` | `index`, `generate`, `path`, `reader`, `writer`, support, cases and refusals. Generated expressions and diagnostics must agree. |
| `@tsonic/gpu` | `core`, `buffer`, `device`, `memory`, `shape`, `native`, `transfer`, `vector`, `math`, `algorithms` and each part 9 native file and group. Includes feature selection, device errors and synchronization. |

### Backend test groups

The group owner reviews the whole suite. Even when individual examples
look repetitive the following groups each establish a separate guarantee.

| Groups of part 8 | Class and reason |
| --- | --- |
| `structure` | Hard. Reads dependency edges and enforces the file plan and budgets. |
| `selection`, `output` | Hard. Closed links, evaluation order, representation, refusal codes and source locations. |
| `runtime`, `programs`, `memory` | Hard. Native code, safety proofs, traces, shutdown and both Miri models. |
| `cases` | Hard. One adapter for all corpus groups in §2, also `limits`, generated sets and new shared groups. Never specialize expectations by target. |
| `libraries`, `contract`, `command` | Hard. Crate identity, lifetimes, offline inspection, installation and write boundaries. |
| `self`, `cost`, `kernels` | Hard. Reproducibility, measurements and actual adapter evidence. |

The backend’s `libraries/` reader and every module of the native runtime
are hard. The easy work above is on library surfaces with settled cases.

## First Linux round, closed synchronous programs

The following operations and interface calls were refused on the first pass.
Keep these shared cases in the regression set.

- `closures/calls/changing-functions:retained-optional-callees`
- `closures/captures/moving-copies:union`
- `functions/control/ended-returns:never-loan-local`
- `functions/control/ended-returns:never-loan-input`
- `interfaces/selected-slot:call-with-no-implementer-and-no-return`
- `interfaces/selected-slot:call-with-no-implementer-and-an-owned-argument`
- `interfaces/selected-slot:r465-a-program-with-a-call-through-an`
- `loans/access/begun-loans:replaced-value`
- `loans/choices/absent-arms:place-without-the-payload-9`
- `loans/choices/absent-arms:place-without-the-payload-10`
- `loans/choices/absent-arms:place-without-the-payload-18`
- `loans/choices/null-loans:lend-the-absent-member-of-another-optional`
- `ownership/places/filled-places:place-in-its-own-value`
- `ownership/places/filled-places:value-that-throws`
- `ownership/transfers/choices:coalesce-absent-conditional-leaf-no-retain`
- `unions/coalesce:coalescing-binds-before-conditional-groups-1`
- `unions/owners-in-another-union:take-absence-from-a-different-optional`

### Groups outside the first round

The runner listed 223 cases with calls in 77 groups outside this
selection. The screen excluded the whole concurrency directory and any
other case whose source or module descriptions contained a word in the
last column. Some of these words occur in ordinary names or in unused
types. For example, `modules/kernels/calls` checks that a name alone
does not require a device. Run all of these cases with their original
expectations in the next appropriate round.

| Area | Cases | Check |
| --- | ---: | --- |
| concurrency/async | 25 | eager start, arrows, background work, generators, method invocation, task names |
| concurrency/guards | 19 | lock lifetime, resource grants, owners and storage operands |
| concurrency/inputs | 20 | external boundaries, captured frames, ownership and finish |
| concurrency/sequences | 13 | close at loop exit or yield, handlers, results and traversal |
| concurrency/threads | 21 | atomics, transfer, release and weak handles across threads |
| concurrency/waiting | 40 | loop progress, retained loans, optional owners, suspension and close |
| loops | 38 | suspension inside generators and ordinary loops, labelled exits and lending |
| failure | 20 | handlers, release and pending results across a suspension |
| remaining groups | 27 | callbacks, names, constants, origins, grammar and other contexts below |

| Shared group | Cases | Selection reason |
| --- | ---: | --- |
| `ast/order` | 2 | `Task` |
| `ast/types` | 1 | `Task` |
| `classes/several-methods` | 1 | `yield` |
| `closures/callbacks/storage-substitutions` | 2 | `async`, `Task`, `await`, `yield` |
| `closures/callbacks/views` | 2 | `async`, `Task`, `await`, `yield` |
| `concurrency/async/arrows` | 5 | Concurrency group |
| `concurrency/async/background` | 2 | Concurrency group |
| `concurrency/async/generator-items` | 3 | Concurrency group |
| `concurrency/async/generators` | 4 | Concurrency group |
| `concurrency/async/methods` | 3 | Concurrency group |
| `concurrency/async/names` | 1 | Concurrency group |
| `concurrency/async/reach` | 2 | Concurrency group |
| `concurrency/async/task-name` | 5 | Concurrency group |
| `concurrency/guards/guarded-values` | 4 | Concurrency group |
| `concurrency/guards/lifetime` | 3 | Concurrency group |
| `concurrency/guards/locks` | 3 | Concurrency group |
| `concurrency/guards/owners-and-guards` | 4 | Concurrency group |
| `concurrency/guards/resource-grants` | 3 | Concurrency group |
| `concurrency/guards/storage-operands` | 2 | Concurrency group |
| `concurrency/inputs/advice` | 1 | Concurrency group |
| `concurrency/inputs/boundaries` | 6 | Concurrency group |
| `concurrency/inputs/closure-frames` | 11 | Concurrency group |
| `concurrency/inputs/external-finish` | 1 | Concurrency group |
| `concurrency/inputs/own-inputs` | 1 | Concurrency group |
| `concurrency/sequences/close-at-loop` | 1 | Concurrency group |
| `concurrency/sequences/close-at-yield` | 6 | Concurrency group |
| `concurrency/sequences/handler-close` | 3 | Concurrency group |
| `concurrency/sequences/results` | 1 | Concurrency group |
| `concurrency/sequences/results-without-values` | 1 | Concurrency group |
| `concurrency/sequences/traversal` | 1 | Concurrency group |
| `concurrency/threads/atomic-domains` | 2 | Concurrency group |
| `concurrency/threads/bounds` | 4 | Concurrency group |
| `concurrency/threads/one-thread` | 2 | Concurrency group |
| `concurrency/threads/releases` | 2 | Concurrency group |
| `concurrency/threads/transfer` | 6 | Concurrency group |
| `concurrency/threads/transfer-bounds` | 1 | Concurrency group |
| `concurrency/threads/weak-after-release` | 4 | Concurrency group |
| `concurrency/waiting/loans` | 3 | Concurrency group |
| `concurrency/waiting/loops` | 21 | Concurrency group |
| `concurrency/waiting/optional-owners` | 4 | Concurrency group |
| `concurrency/waiting/sequences` | 4 | Concurrency group |
| `concurrency/waiting/suspend` | 3 | Concurrency group |
| `concurrency/waiting/suspension` | 2 | Concurrency group |
| `concurrency/waiting/wait-and-close` | 3 | Concurrency group |
| `constants/failure/cleanup/requests` | 2 | `async`, `Task`, `await` |
| `failure/handlers/numeric-origins` | 1 | `async`, `Task` |
| `failure/handlers/paths` | 2 | `async`, `Task`, `await` |
| `failure/handlers/released-handlers` | 3 | `yield` |
| `failure/releases/async-advance` | 1 | `async`, `yield`, `Task`, `await` |
| `failure/releases/automatic` | 1 | `Task` |
| `failure/releases/open-releases` | 1 | `async`, `Task`, `await` |
| `failure/releases/partial-fields` | 1 | `yield` |
| `failure/results/and-suspensions` | 3 | `async`, `Task`, `await` |
| `failure/results/replaced-values` | 1 | `async`, `Task`, `await` |
| `failure/results/returned-before-handler` | 2 | `yield` |
| `failure/results/suspended-results` | 3 | `async`, `Task`, `await`, `yield` |
| `failure/results/taken-inputs` | 1 | `Task` |
| `functions/arguments/entry` | 1 | `async`, `Task`, `await` |
| `generics/instances/origins` | 1 | `async`, `Task`, `await` |
| `generics/static/initializers` | 1 | `async`, `Task` |
| `interfaces/interfaces` | 1 | `Task` |
| `loans/choices/constant-choices` | 2 | `async`, `Task`, `await` |
| `loans/origins/kept-inputs` | 3 | `async`, `Task`, `await`, `yield` |
| `loops/form` | 3 | `async`, `Task`, `await` |
| `loops/generator-suspensions` | 13 | `async`, `Task`, `await`, `yield` |
| `loops/labels` | 1 | `yield` |
| `loops/lending` | 1 | `async`, `Task`, `await` |
| `loops/parts` | 3 | `yield` |
| `loops/sequences` | 3 | `yield` |
| `loops/suspensions` | 14 | `async`, `Task`, `await`, `yield` |
| `modules/kernels/calls` | 1 | `gpu` |
| `ownership/control/known-arms` | 2 | `async`, `Task`, `await` |
| `ownership/transfers/open-ownership` | 1 | `async`, `Task`, `await` |
| `records/inputs` | 1 | `yield` |
| `syntax/statement-operands` | 1 | `yield`, `async`, `Task`, `await` |
| `unions/never` | 1 | `Task` |
| `unions/value-cases` | 1 | `async`, `Task`, `await` |

### Additional Linux cases

The 223 cases above passed in debug after targeted retries. Of these, 152 passed first, 67 needed native test links, and four exposed Rust compilation failures. The backend now distinguishes returned task handles from future entry points, gives stored tasks a concrete type and omits unreachable arm hooks. The adapter starts a real timer for a native turn and advances a sequence before handing it back.

The targeted runtime checks covered 42 cases and a separate subprocess test for immediate exit, including reentry and failure in the listener. All 20 selected backend tests passed after updating a local rethrow to transfer the caught error. Replacing the handler branch with a return failed the assertion as intended. This round did not run Miri, frame cost comparisons or the additional 223 in release mode.
