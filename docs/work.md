# Work

What is to be written, in which order, and how it is checked. The design does not depend on this page, which goes away when the work ends.

No code exists. It begins when the design is approved.

## 1. How the work goes on

1. Take the next slice of [section 2](#2-slices). Its files are those of the list in [part 1](design/lld/01-output.md#1-directory-structure).
2. If the design needs a change, change it first.
3. Write the whole slice. Test after a large piece of work, not after each change.
4. Collect all failures of a run and correct them by their cause.
5. Take the names of the cases that work now out of the list `pending`, and commit this with the code.

`src`, `libraries` and `command` are written in the language that the released compiler knows. The JavaScript target compiles them for Node until the command builds itself.

**Progress is a count.** The shared runner compares the results of 5,728 calls in 3,813 cases. While the target is being built, a case that needs a missing part ends with RUST_UNSUPPORTED, and its name is in `pending`. The runner compares the list with what happens, in both directions. So the number of finished cases is 3,813 minus the length of the list, and a case that has worked cannot fail without being seen.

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
| 10 | release check of the crates, and the libraries | in their repositories | | | 8, 9 |

- **The lines** are estimates from the Mojo backend ([section 4](#4-what-can-be-taken-from-the-mojo-backend)), without tests.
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

### Slice 1: from the command to a program

| | |
| --- | --- |
| Language | numbers, truth values, texts with `+`, templates and comparison, functions, branches, `while` and `for (;;)`, modules, classes with a hook and constructors, loans as inputs, in variables and in fields of a class, lists with a literal, `add`, `count` and an index, `throw` and errors through calls |
| `src/tree`, `src/printer` | everything except `enum` |
| `src/runtime` | `Cargo.toml`, `lib.rs`, `catalog`, `fault`, `storage/place`, `storage/space`, `text/text`, `numbers/number`, `collections/list`, `collections/slice` with the check, `async/start` with `plain` |
| `src/layout` | `layout`, `class`, `shape`, `loan`, `raising`, `release` |
| `src/selection` | everything except `links`, `native`, `closures`, `arguments`. An external function is refused with RUST_UNSUPPORTED. |
| `src/emit` | `body`, `module`, `routine`; `frame`; `slots`; `control/{control,handler,leave,part,scope}`; `operations/{build,call,compute,list,transfer}`; `releases/{ending,flags,release}`; `types/{struct,typing}`; `values/{array,constant,number,place,text}` |
| `src/project`, `command` | everything. `installed` gives an empty list, and `describe` checks only the versions. |
| `scripts` | `build`, `target`, `target-sources` |
| Tests | the groups structure, output, runtime, cases, programs, memory and command, with their `support` |

It ends with this program, written with `tsonic-rust new` and built by the two printed commands:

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

### Slice 2: records, loans, finalizers, external functions

| | |
| --- | --- |
| Files | `emit/control/finalizer`, `emit/operations/parts`, `emit/adapters/{apply,foreign}`; `selection/{links,arguments}` for links that a caller gives; loans in results, in records and of loans |
| Proof | cases; the programs `lent` and `holes`; one program for each of the rules G1 to G8, in Miri; the cost of releases and calls against programs by hand |

The links come from the test support, as the shared adapter gives them. The reader is not needed for them.

### Slice 3: unions, absence, arrays, constants

| | |
| --- | --- |
| Files | `printer/enum`; `layout/{union,block,step,constant}`; `emit/types/variant`; `emit/values/{union,arm}`; `emit/releases/{step,stepped}`; `runtime/sharing/{block,releases}` |
| Proof | cases; the program `deep` for the forms that exist; two loans inside of one arm in Miri; the steps of a release with 1,000,000 nodes |

### Slice 4: lists, slices, maps, text

| | |
| --- | --- |
| Files | `emit/operations/map`; `runtime/collections/map`; `runtime/text/{position,split,words,unicode}`; `runtime/numbers/number_text`; the rest of `list`, `slice`, `text`; `scripts/unicode` |
| Proof | cases; the 299,948 numbers of R26 as a test of `number_text`; the shared tables of text and maps; the cost of lists, texts and maps against programs by hand |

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
| Proof | the list of patterns, texts and results of Node that the Mojo engine passes; the proofs of [part 4](design/lld/04-functions.md#14-tests) for patterns |

`pattern_reader.rs` is the first part of the shared compiler that this backend compiles. Until this slice the first pattern of a program is refused with its place.

### Slice 8: crates and native files

| | |
| --- | --- |
| Files | `libraries`; `command/{describe,links}`; `emit/adapters/callback`; `emit/values/unknown`; `runtime/storage/{guard,unknown}`; `selection/native` |
| Proof | cases of the group unknown and those with a library; the groups libraries, contract and command; the programs `foreign` and `panic`; a package that uses `std::fs`, `regex` and a native file of its own |

It is the largest part that has no model in the Mojo backend. It is written in this order, and each step has a proof of its own:

1. `cargo`, `tool`: names, versions and folders of the dependencies.
2. `document`, `homes`: the public items of `core`, `alloc`, `std`, `regex` and `indexmap` with their public paths, compared with the paths that the documentation has.
3. `types`, `forms`, `lifetimes`, `bounds`: each row of the tables in [part 6](design/lld/06-libraries.md#5-forms), with a small crate.
4. `functions`, `shapes`, `describe`: the answer to the shared compiler. A count of what is left out of `std`, with the reasons, shows which form is worth adding.
5. `links`, `native`: calls that are built and run.

### Slice 9: the compiler builds itself

| | |
| --- | --- |
| Files | `platform`; `scripts/{command-package,native-command}` |
| Proof | the output of the native command is that of the command on Node, byte for byte, over two generations; the last two rows of [part 7](design/lld/07-command.md#7-tests); nesting of 128 on the stack of an ordinary process |

### Slice 10: release and libraries

`scripts/crates` with the check of the packed crates, the handbook with `--target=rust`, and [the libraries](libraries.md). The first modules of the libraries can begin after slice 6 with native files whose links the tests give.

## 3. Building the compiler on the computer of a user

`cargo install tsonic-rust` builds about 277,000 lines. A generated program of 267,000 lines needs 45 s and 2.3 GB in one crate with the defaults of Cargo (R25). The limit that we set is 4 GB.

- **One crate is the design**, because it needs nothing beside what the output has already.
- **When it is measured again:** with the output of the shared compiler after slice 5, and with the whole command in slice 9. Time, the largest process and all processes together are recorded, with 4 processors and with 16.
- **What does not help:** the number of units, the level of optimization and leaving out debug information change the memory by less than 15 percent.
- **What follows above 4 GB,** in this order:
  1. The output is looked at first. If one form of generated code causes the memory, this form is changed, for every program.
  2. The command becomes several crates. Eight crates need 0.62 GB and 34 s (R25). The files of the shared compiler do not import each other in a circle, so their folders can be crates. An instance of a generic function, a record or a union can name types of several crates, and then belongs to the last of them. This would be a mode of `selection/modules`, and only `scripts/native-command` would use it. It needs a change of the design in part 1, sections 6 and 9, before it is written.
  3. A finished binary for Linux x64 beside the sources. It saves the time as well, but it is a second way to install, and does not help who has another system.

## 4. What can be taken from the Mojo backend

Counted at `a2e74e9` of tsonic-mojo, in lines. "Nearly as it is" means that the file decides about the checked program and not about text of Mojo, so that names and a few lines change. "Changed" means that the structure and the decisions stay and what is written is new.

| Part | Mojo | Nearly as it is | Changed | Not taken | Rust, estimated |
| --- | ---: | ---: | ---: | ---: | ---: |
| `src/tree` | 853 | 64 | 789 | | 900 |
| `src/printer` | 901 | 246 | 655 | | 1,050 |
| `src/layout` | 961 | 369 | 592 | | 1,000 |
| `src/selection` | 1,555 | 395 | 904 | 256 | 1,250 |
| `src/emit` | 10,874 | 1,402 | 7,779 | 1,693 | 9,100 |
| `src/project`, `src/index` | 359 | 12 | 347 | | 340 |
| `src/runtime`, TypeScript | 326 | | 326 | | 330 |
| `src/runtime`, native | 5,780 | | 5,780 | | 5,750 |
| `libraries` | 1,595 | | 700 | 895 | 3,800 |
| `command` | 466 | 210 | 256 | | 480 |
| `platform` | 720 | 280 | 440 | | 660 |
| `scripts` | 658 | 200 | 293 | 165 | 600 |
| **Together** | **25,048** | **3,178** | **18,861** | **3,009** | **25,260** |

The product is as large as that of Mojo: about 1,950 lines disappear from `src`, and the reader has about 2,200 more.

**Nearly as it is**

- `tree/{binding,block,rows,run}`, `printer/{names,words,writer}`, `project/files`
- `layout/{raising,environment,thread,step}`
- `selection/{closures,constructors,exports,modules,options,taken}`
- `emit/frame/{source,expression}`, `emit/releases/{flags,release}`, `emit/slots/{append,incoming,level,literal,mention,moved,plan}`
- the TypeScript of `platform`; `command/{build,create,main,manifest,settings}`

**Not taken**

| In Mojo | Why |
| --- | --- |
| `emit/types/{activation,frames,sequence}`, `emit/control/{resume,jump}`, `emit/slots/{field,home,point}`, `selection/frames` | Rust makes the frame of an async function |
| `emit/types/{dispatch,callbacks}`, `selection/callables` | Rust takes addresses of functions in tables, and has `dyn` |
| `emit/adapters/hidden` | no function has a hidden input |
| `emit/values/guard` | moves have a form of their own in Rust |
| `runtime/async/frame` | as the first row |
| most of `libraries` | it reads the answers of `mojo doc` and conda packages |
| `scripts/pixi` | Cargo |

**New**

| File | Lines |
| --- | ---: |
| `libraries` without `json`, `native`, `tool`, `bytes`, `links` | 2,900 |
| `emit/types/interface`, `emit/control/leave`, `emit/adapters/{callback,plain}` | 420 |
| `printer/enum`, `printer/statement` | 250 |
| `runtime/storage/guard`, `runtime/sharing/releases`, `runtime/text/split` | 310 |
| `layout/size`, `project/root` | 180 |
| `scripts/crates` | 120 |

**The native runtime** is written new in Rust, with the decisions of the Mojo files. `pattern_steps`, `pattern_search`, `map`, `position`, `inbox`, `poller` and `pool` keep their structure line by line. `text`, `list`, `block`, `function` and `task` have another form.

**Tests.** The Mojo backend has 19,700 lines of tests. Its drivers and support (about 4,000) are changed as `src` is. The programs, the packages of the command and the additional cases (about 7,100) are taken, except for native files. The programs by hand for the cost are written in Rust, and the tests of the runtime are written in the files of the runtime. That is about 7,000 lines to be written.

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
| The format of `rustdoc` changes with versions of Rust, and the option is not stable. | `document` knows certain numbers. A program that imports no crate does not need it. |
| The model of references in Rust is not finished. Miri has two, and they differ. | References are only inputs of a call. Every test in Miri runs with both models. |
| Miri sees only ways that a test takes. | the generated sets run in Miri completely with `TSONIC_FULL=1`; the rules G1 to G8 each have one owner in the code and are checked by reading |
| The compiler needs more memory than the generated program of R25. | [section 3](#3-building-the-compiler-on-the-computer-of-a-user), measured after slice 5 |
| Futures inside of futures become large, or their types make `rustc` slow. | `layout/size`; the time for one module with 3,000 async functions is known (R17); the frames are compared with those by hand in slice 6 |
| Importing `std` costs 24 s once for each version of Rust. | It is only needed by a program that imports it, and the answer stays in the cache folder of the user. |
| Crates that need the loop of `tokio` | They do not work on our loop. The libraries choose others ([libraries](libraries.md)). A program can start such a loop on a thread of its own in a native file. |
| ARM and macOS were not tried. | `libc` has the types of each system. Until it is tested, only Linux x64 is named as supported. |

## 7. Changes of the specification

They go into `tsonic/spec/current` when its open changes are merged. Everything here is text about Rust. The language does not change.

| Place | Now | New words |
| --- | --- | --- |
| HLD, "Tasks" | "The .NET design uses runtime async on .NET 11." | add: "The Rust design uses `async fn` with a loop of its own." |
| HLD, "Execution order" | names JavaScript, Mojo and .NET | add: "On Rust, layout does not depend on links, and links come first because both can refuse." |
| RESOURCES, "A release that fails" | "use Mojo's immediate close" | "use the immediate close of a target such as Mojo or Rust" |
| part 0, "Scope of the closing rules" | "such as Mojo" | "such as Mojo or Rust" |
| part 9, "Ending ownership of a task" | "**Immediate close on Mojo.**" | "**Immediate close on Mojo and Rust.**" |
| part 9, section 8 | "are tested on Mojo" | "are tested on every target with immediate close" |
| part 10, section 5 | "Mark … a Mojo file for Mojo"; `--target=mojo`; `TSONIC_NODE_MOJO`, `TSONIC_GLOBALS_MOJO` | "Mark … a Mojo file for Mojo and a Rust file for Rust"; "`--target=mojo` and `--target=rust` use the driver in that target"; add `TSONIC_NODE_RUST`, `TSONIC_GLOBALS_RUST` with the defaults `node-rust` and `globals-rust` |
| part 13, section 4, editors | "the crate in `out/rust` refers to the native files with `#[path]`" | "the output in `out/rust` refers to the native files of the package with `#[path]`. Those of a library are modules of its own crate." |
| part 13, section 6 | paragraphs for Mojo and JavaScript | "**Installed packages on Rust.** A library is a crate. Its `Cargo.toml` names `src/native.rs` as the library and has `src` and `tsonic.json` in `include`. A program lists its direct dependencies in its own `Cargo.toml`. The target reads names, versions, features and folders with `cargo metadata`." |
| part 13, section 8, table | rust: "a crate in `out/rust`" | "modules in `out/rust`, which `Cargo.toml` in the root names as its program or library" |
| part 14, "Reading" | "Its JSON format is not stable, so a target supports certain versions of Rust." | add: "Reading it needs `RUSTC_BOOTSTRAP=1` on a stable Rust. This is set only for reading and never for building a program." |
| part 14, native files, "a task and an async sequence" | JavaScript, .NET, Mojo | add: "a future on Rust, and a struct with `async fn next`" |
| part 14, native files, "what stays between two calls" | "On JavaScript and .NET it is a variable of the file." | "On JavaScript, .NET and Rust it is a variable of the file." |
| part 14, "A function that a library keeps" | "Mojo ends remaining handlers with the loop." | "Mojo and Rust end remaining handlers with the loop." |
| part 14, section 11, table | ".NET and Rust: … no claim of a complete reader" | a row for Rust with the scope of its reader, when slice 8 is finished |
| part 15, "The end" | "On Mojo this closes tasks still owned by those locals." "On failure Mojo closes them." | "On Mojo and Rust …" in both |
| part 15, section 3 | "The following table describes immediate close on Mojo." | "… on Mojo and Rust." |
| part 16, first paragraph | JavaScript and Mojo packages | add: "The Rust packages are `node-rust` and `globals-rust`." |
| part 21, section 5 | "These inspections compile nothing, write nothing and run no code of the package." | "These inspections build no program and run no code of the package. A tool of the platform can check types for them and keep its answers in its own cache, as `rustdoc` does below `target`." |
| part 24, first paragraph | "that .NET and Mojo need" | "that .NET, Mojo and Rust need" |
| part 24, section 9, `Regions` and `Cases` | "Mojo checks each way out by itself" | "Mojo and Rust write a list for each way out" |
| `lld/README` and the handbook page of the targets | states "built for JavaScript and Mojo" | add Rust to each part when the slice that builds it is finished |

## 8. Points that involve the libraries

| Point | Where it is written |
| --- | --- |
| A library names `src/native.rs` as its crate, with one line for each native file. | [part 6, section 8](design/lld/06-libraries.md#8-native-files) |
| `node-rust` and `globals-rust` have 71 files in common. They belong to `globals-rust`, and `node-rust` has a copy that a test compares, as on Mojo. | [libraries](libraries.md#1-what-exists) |
| Dependencies such as OpenSSL are features of the crate of a library. | [libraries](libraries.md#2-the-crate-of-a-library) |
| The work of a crate that blocks goes to a thread of the pool with `work`. | [part 5, section 9](design/lld/05-tasks-and-threads.md#9-results-from-outside) |
