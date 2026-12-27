# 1. Output

From `Program` to the files that `mojo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure

Each folder holds at most 20 direct units. Files sharing a stem, including `.rules.json` and `.test.mjs` companions, count once. Subfolders have their own counts. The same limit applies to tests, scripts and the native platform. Files have at most 600 lines. Functions have at most five explicit inputs and span at most 60 lines.

This is the complete list. `test/structure.test.mjs` compares it with the disk in both directions. A planned file has the mark at the end of its line, and the commit that adds the file takes the mark away. A folder without files in this list can contain any.

    src/
      index.ts                what a caller of the backend can use
      tree/                   Mojo as data
        binding.ts            bindings: a wanted name, or none
        block.ts              the statements of a block
        expression.ts         expressions
        intrinsic.ts          names of Mojo and its library that generated code uses
        item.ts               items of a module: import, struct, function, constant, type alias
        literal.ts            numbers, texts, truth values
        operator.ts           operators
        precedence.ts         binding strength
        routine.ts            inputs with their conventions, result, error, body
        rows.ts               rows of one type with lists of them
        run.ts                a list in the pool of one row type
        statement.ts          statements
        tree.ts               one output module
        type.ts               types of Mojo, parameters and thin signatures of methods
      printer/                the only place that produces text
        code.ts               expressions, statements and functions
        module.ts             imports and items
        names.ts              the final name of each binding
        numbers.ts            numeric literals
        strength.ts           where parentheses are needed
        struct.ts             the head of a struct: parameters, traits, the error of its release
        types.ts              types, conventions, the growing text with the names in it
        words.ts              reserved words, identifiers in backticks, quoting
        writer.ts             the growing text with its indentation
      runtime/                the complete package copied into each output
        catalog.ts            the list of all functions and types of the runtime
        fault.mojo            the error of the language
        files.ts              module names used by the catalog
        async/                tasks, suspension and threads
          callback.mojo         the common end of a native callback
          epoll.mojo            Linux descriptor waits and event counter
          inbox.mojo            what arrives from other threads, and the lock
          kqueue.mojo           Darwin descriptor waits and user event
          frame.mojo            the frame of a body that waits, tasks and async sequences
          loop.mojo             the loop of a thread
          events.mojo           the two hooks of the first thread
          poller.mojo           waiting for descriptors
          pool.mojo             the threads for blocking work
          task.mojo             results from native code, tasks in a block
        collections/          lists, slices and maps
          list.mojo             what a list needs beside those of Mojo
          map.mojo              the map in the order of its keys
          slice.mojo            parts of a list
        numbers/              numbers and conversions
          number.mojo           division, conversions, checked arithmetic, scalar numeric type to DType
          number_text.mojo      numbers as text, and back
        sharing/              shared ownership and locking
          block.mojo            a block with one owner, and the list of a release by steps
          count.mojo            the two counts of a block with several owners
          futex.mojo            Linux lock
          mutex.mojo            lock and guard
          unfair.mojo           Darwin lock
          shared.mojo           `Shared` and `Weak`
        text/                 text and patterns
          pattern.mojo          `RegExp`, `Match` and their operations
          pattern_create.mojo   `new RegExp`
          pattern_matches.mojo  the sequence of `findAll`
          pattern_search.mojo   the search of a pattern in a text
          pattern_steps.mojo    from the text of a pattern to its steps
          position.mojo         places in a text
          text.mojo             operations on texts
          unicode.mojo          tables of Unicode 17.0
        storage/              addresses and representation
          arm.mojo              the words and the loans of a union with a tag
          object.mojo           objects whose type only a number says
          place.mojo            the functions that make a loan
          unknown.mojo          values of a library without a type
      layout/                 how values and loans are represented
        box.ts                types that contain themselves, and which arm of a union is in a block
        class.ts              the struct of a class or a record: fields, traits
        constant.ts           where a constant is
        environment.ts        the environment of each closure: in the frame or in a block
        layout.ts             the answers of all files
        loan.ts               the form of each loan, and which types contain one
        raising.ts            which operations and bodies can end with an error
        release.ts            which types Mojo releases by itself
        shape.ts              the type of Mojo for a closed type
        step.ts               which types are released by steps, and the number of each
        thread.ts             how the owners of a `Shared` are counted
        union.ts              tag, size and arms of a union
        view.ts               the classes behind each interface
      selection/              what is emitted, into which file, under which name
        constructors.ts       which functions are constructors, and of which struct
        exports.ts            the functions that a caller of the output can use
        frames.ts             the names and numbers of the frames
        attributes.ts         target placements, storage alignment and C symbol eligibility
        arguments.ts          native class arguments, release plans and bounds at the use
        links.ts              external operations and what implements them
        modules.ts            which module becomes which file
        qualification.ts      native module paths and qualification of public names
        callables.ts          the numbers of the functions in each function type and of the classes behind each interface
        closures.ts           the names of the arrows and of their environments
        names.ts              the name of each function and constant in its module
        kernels.ts            device uses and host specializations
        native.ts             native files and how the output names them
        options.ts            what the caller selects
        structs.ts            which classes, records and unions the output has, and in which file
        taken.ts              the names that are taken in several places
      emit/                   from operations to the tree
        body.ts               one body, operation by operation
        module.ts             one output module
        routine.ts            the function of a body
        adapters/             calling the runtime and native code
          apply.ts              calls of functions of the runtime
          checks.ts             device bounds, places and integer division
          combine.ts            native device function arguments
          device.ts             selected device calls and the places they check
          kernel.ts             capture projection and submission
          numeric.ts            device checks of numeric operations
          slice.ts              checked parts and split on the device
          view.ts               forming and counting spans
          hidden.ts             the step of a function type or of an interface
          foreign.ts            the call of a function of a library, with its conversions
          library.ts          arguments, result and handler of a native call
        control/              control flow and suspension
          control.ts            branches and loops
          finalizer.ts          the ways through a finalizer, and how they go on behind it
          jump.ts               ways out of an outer loop
          part.ts               a complete block with the value that it ends with
          resume.ts             the way back to a point of suspension
          scope.ts              which releases belong to each way out
          suspend.ts            waits, items, and requests of a sequence
        frame/                the state of the writer for one body
          kernel.ts             selected host and device bindings
          expression.ts         short names for making rows of the tree
          frame.ts              the state of one body: names, open expressions, statements
          link.ts               names from other modules, and the imports they need
          source.ts             the body that is translated, with the answers about its slots
        operations/           operations of the checked body
          build.ts              classes, records, absence
          call.ts               calls: inputs, conventions, results
          closure.ts            function values and calls of them
          compute.ts            arithmetic, comparisons and tests as an operation
          element.ts            select one checked host element at its bound and keep its reference
          list.ts               operations of lists and slices
          map.ts                operations of maps and sets
          parts.ts              taking a record, an array or a list apart
          transfer.ts           moves, copies, loans, stores
        releases/             the release plan and its edges
          ending.ts             how one value ends: a call of its release
          flags.ts              owners that are there only on some ways
          handler.ts            the `try` around statements that release the same when they fail
          release.ts            the lists of releases of a body
          stepped.ts            the step that is written now, and the end of a part in it
          step.ts               the steps of a release of any depth
        slots/                storage and liveness
          append.ts             which joins and spreads extend their first place at its write
          home.ts               what stores each slot: a variable, a `Space`, a `Keep`, a field
          incoming.ts           the inputs of a function and their names
          field.ts              the fields of the frame of a body that waits
          level.ts              the blocks of the output, and the innermost one around two operations
          literal.ts            objects that are written with all fields at once
          mention.ts            where a body uses each slot
          moved.ts              moves out of a place
          operand.ts            an operand at its use, or a name before
          plan.ts               the releases of a body that do something, and which slot needs a flag
          point.ts              the points where a body waits
          space.ts              slots whose owner Mojo cannot follow, and how they are declared
          store.ts              the variables before an operation, and the ones that Mojo cannot follow
          variable.ts           where the variable of each slot is declared
        values/               operations on values and places
          arm.ts                an owned value as an arm of a union
          array.ts              arrays and lists from their elements
          constant.ts           constants in place and of a module
          guard.ts              the statements around the body of a `try` with a finalizer
          number.ts             arithmetic, comparison, conversion and their checks
          pattern.ts            operations of patterns
          place.ts              a place as an expression of Mojo
          shared.ts             `Shared`, `Weak`, `Atomic`, `Mutex`
          text.ts               texts from parts, operations on texts
          union.ts              tests of an arm, a value in a wider union
          unknown.ts            operations of `Unknown`
          view.ts               interface values
        types/                native types, function values and frames
          activation.ts         the frame of a body that waits, its step, and the function that makes it
          arrow.ts              the code of an arrow
          callbacks.ts          thin method addresses for native callbacks, taken when a loop is made
          dispatch.ts           the structs of function types and interfaces, with their branches
          device.ts             device representations and encoding
          fixed.ts              concrete environments of device functions
          environment.ts        the struct of what an arrow has captured
          frames.ts             the module that steps and closes a frame by its number
          sequence.ts           the struct of `Sequence<T>` with its branches
          struct.ts             the struct of a class or a record with its functions
          typing.ts             the type of Mojo for a value, a loan, an input and a function value
          variant.ts            the struct of a union with a tag
      project/                from modules to files
        emission.ts           the order of the steps, and the result
        files.ts              path and text of a generated file
        manifest.ts           the data of `manifest.json`
        start.ts              `start.mojo`
    libraries/                reading Mojo packages, beside src
      bytes.ts                an input of the compiler. `platform/backend/bytes.ts` has the code for Mojo.
      bytes.mjs               the same function on Node
      bytes.rules.json        the statements about it
      describe.ts             the answer to the shared compiler
      digest.mojo             SHA-256 for `tool.mojo`
      document.ts             what `mojo doc` gives, as rows
      find.ts                 from a name to a package on the disk
      forms.ts                the form of a type of Mojo in Tsonic
      homes.ts                the names and the ids of the declarations
      links.ts                the function behind each id, and what a call needs
      native.ts               a native file against its declarations
      overloads.ts            what one overload is in Tsonic
      requirements.ts         the library version bounds checked against the project environment
      signatures.ts           the text of a type as a tree
      standard.ts             functions of Mojo's own library that need nothing, each with its source
      tool.ts                 what the reader needs from the computer: run `mojo doc`, read a file
      tool.mjs                the same functions on Node, only for building
      tool.mojo               the same functions in the finished command
      installation.mojo       the location and version of a command built by Mojo
      tool.rules.json         the statements about them
    compiler/
      target.d.ts             the declarations of what `src/index.ts` exports, for a caller in JavaScript
    platform/                 what the shared compiler leaves to the platform, for Mojo (part 7, section 6)
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      ieee.ts                 the bits of a float
      ieee.mojo               its native file
      ieee.rules.json         the statements about it
      input.ts                the bytes of a file
      list.ts                 a list with rows
      names.ts                numbers for texts
      strings.ts              units and characters of a text
      strings.mojo            its native file
      strings.rules.json      the statements about it
      unicode.ts              building a text
      utf8.ts                 a text from bytes
      wide.ts                 whole numbers of any size
      wide.mojo               its native file
      wide.rules.json         the statements about it
      words.ts                a hash of two words
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file
        format.ts               numbers as text
        format.mojo             its native file
        format.rules.json       the statements about it
    scripts/                  building with the released compiler
      build.mjs               builds `dist`
      native-command.mjs      the finished command: its program and the files beside it
      pattern-reader.mjs      `pattern_reader.mojo` from `src/patterns` of the shared compiler
      command-package.mjs     the command, `libraries`, `src` and the shared compiler as one package of Tsonic
      target.mjs              what the build of the shared compiler has to know about this package
      unicode.mjs             writes `unicode.mojo` from the tables of the shared compiler
    command/
      build.ts                the build line for an application
      describe.ts             the answers of the reader as calls of the shared command
      links.ts                the links of the reader as calls of the backend
      main.ts                 `tsonic-mojo`: makes the target and runs the shared command
      manifest.ts             the text of `manifest.json`
      target.ts               the class that implements `Target`
    test/
      architecture/
        functions.mjs         function lengths and explicit inputs of Mojo
        rules.ts              the rules of sections 1 and 2 for the shared architecture test
      structure.test.mjs
      output.test.mjs         the text of small bodies
      selection.test.mjs      selected entries, output paths and programmatic links
      output/
      runtime.test.mjs        builds and runs the tests of the runtime
      self.test.mjs           the finished command compiles itself
      runtime/                Mojo tests of runtime operations
      programs.test.mjs       whole programs
      programs/               one folder for each program: sources, expected output, order of releases
      cases.test.mjs          shared and target-specific cases
      cases/                  cases whose results depend on Mojo task or sequence cleanup
      lifetimes.test.mjs      combinations, lifetime proofs and thread transfers
      libraries.test.mjs
      libraries/              small Mojo packages, their descriptions; calls at the limits for `standard.ts`
      command.test.mjs        packages that the command builds
      native-fields.test.mjs  native fields, public record aliases and the caller of a library
      kernels.test.mjs        device variants, captures, operations and queue recovery on the card
      contract.test.mjs       shared checks with the invented and actual targets
      command/
      cost.test.mjs           ours against Mojo written by hand
      cost/
        basics/               one group of functions, in Tsonic and by hand
        probes/               the programs of the measurements
          storage/            ownership, loans and release
          values/             value operations and constants
          layout/             representation of classes and unions
          build/              compilation and modules
          functions/          function values, control and dispatch
          tasks/              suspension and scheduling
          libraries/          native libraries and callbacks
      platform/               the part of `node:` that the command uses, for `self.test.mjs`
      support/
        adapter.mjs           selects the exports and links the operations of shared tests
        boundary.mjs          links of the native operations used in shared cases
        boundary/             native implementations and Tsonic bodies for program-specific signatures
        target.mjs            selects the target files of the boundary before checking
        blocks.c              counts live heap blocks or routes macOS thread checks through the system allocator
        cases.mjs             the shared cases without Mojo: how many are emitted, or the output of some
        build.mjs             `mojo build` with limits for memory, time and processes
        darwin.mjs            time, resident memory and output of a macOS process group
        client.mjs            builds and runs a client of an installed library
        command.mjs           the command, and packages that it builds
        environment.mjs       installed npm packages and a Pixi environment
        emission.mjs          the outputs of every accepted case, or that it has no entry
        entries.mjs           which libraries have no entry, if the shared case does not say it
        join.mjs              many cases as one program
        natives.mjs           the functions of the native files in `programs`
        patterns.mjs          the list for the engine of patterns
        handbook.mjs          builds and runs handbook projects for the shared checker
        immediate.mjs         completed tasks in the nine release contexts
        program.mjs           compiles the sources of a folder and writes the output
        signatures.mjs        small libraries with each kind of type in each place of a signature

No authored file is longer than 600 lines, and 500 is preferred. A file is split by its subjects and not at a number of lines. `unicode.mojo` is generated and has its data in few long rows.

## 2. Imports

The target folders are ordered `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project`. TypeScript files under `src` import from the same or an earlier folder without cycles. Section 7 gives the dependencies between native runtime modules.

The following list specifies the public files of each TypeScript or
JavaScript module. A relative import, including a type import or
re-export from another folder, uses one of these entries. Names in
the second column are relative to their folder. The generated
`src/platform/format.ts` has no file in the checkout. The native runtime
forms one package from its source folders as described in section 7.

| Module folder | Public files |
| --- | --- |
| `command` | `main.ts` |
| `compiler` | `target.d.ts` |
| `libraries` | `bytes.ts`, `describe.ts`, `document.ts`, `find.ts`, `homes.ts`, `links.ts`, `native.ts`, `requirements.ts`, `standard.ts`, `tool.ts` |
| `platform` | `core.ts` |
| `platform/backend` | — |
| `scripts` | `command-package.mjs`, `native-command.mjs`, `target.mjs` |
| `src` | `index.ts` |
| `src/emit` | `module.ts`, `routine.ts` |
| `src/emit/adapters` | `apply.ts`, `checks.ts`, `device.ts`, `foreign.ts`, `hidden.ts`, `kernel.ts`, `library.ts`, `numeric.ts`, `slice.ts`, `view.ts` |
| `src/emit/control` | `control.ts`, `finalizer.ts`, `jump.ts`, `part.ts`, `resume.ts`, `scope.ts`, `suspend.ts` |
| `src/emit/frame` | `expression.ts`, `frame.ts`, `link.ts`, `source.ts` |
| `src/emit/operations` | `build.ts`, `call.ts`, `closure.ts`, `compute.ts`, `element.ts`, `parts.ts`, `transfer.ts` |
| `src/emit/releases` | `ending.ts`, `flags.ts`, `handler.ts`, `release.ts`, `step.ts`, `stepped.ts` |
| `src/emit/slots` | `field.ts`, `incoming.ts`, `literal.ts`, `moved.ts`, `operand.ts`, `plan.ts`, `point.ts`, `store.ts`, `variable.ts` |
| `src/emit/types` | `activation.ts`, `arrow.ts`, `callbacks.ts`, `device.ts`, `dispatch.ts`, `environment.ts`, `fixed.ts`, `frames.ts`, `sequence.ts`, `struct.ts`, `typing.ts`, `variant.ts` |
| `src/emit/values` | `arm.ts`, `array.ts`, `constant.ts`, `guard.ts`, `number.ts`, `pattern.ts`, `place.ts`, `shared.ts`, `text.ts`, `union.ts`, `unknown.ts`, `view.ts` |
| `src/layout` | `class.ts`, `constant.ts`, `layout.ts`, `loan.ts`, `release.ts`, `shape.ts`, `step.ts`, `union.ts`, `view.ts` |
| `src/printer` | `module.ts` |
| `src/project` | `emission.ts`, `manifest.ts` |
| `src/runtime` | `catalog.ts` |
| `src/selection` | `arguments.ts`, `attributes.ts`, `callables.ts`, `constructors.ts`, `exports.ts`, `frames.ts`, `kernels.ts`, `links.ts`, `modules.ts`, `names.ts`, `native.ts`, `options.ts`, `qualification.ts`, `structs.ts`, `taken.ts` |
| `src/tree` | `binding.ts`, `block.ts`, `expression.ts`, `intrinsic.ts`, `item.ts`, `literal.ts`, `operator.ts`, `precedence.ts`, `routine.ts`, `rows.ts`, `run.ts`, `statement.ts`, `tree.ts`, `type.ts` |

| Folder | Reads of the shared compiler |
| --- | --- |
| `tree`, `printer` | `base`, `platform` |
| `runtime` | `platform` for its TypeScript catalog |
| `layout`, `selection`, `emit`, `project` | `Program` and what its rows refer to |
| `libraries` | `platform`, `command/package/metadata` and `command/settings/paths` |
| `command` | `base`, `platform`, `program` and the shared command. It also reads the target interface, selection, project types and `libraries`. |

- Imports from the shared compiler use the paths of the owning modules. Ids and lists of ids come from `base/identity`, graphs from `base/order`, text indexes from `base/text`. The program exposes its rows through `program/rows`, its decisions for targets through `program/targets` and its loans through `program/loans`. Operators and standard names come from `syntax/tokens/operators` and `names/declarations/standard`.
- `tree` and `printer` do not know Tsonic.
- `libraries` imports nothing from `src`, and `src` nothing from it. `command` is the only place that knows both.
- No file of `src` contains the name of a library or compares a name of the program with a text.
- `tree/intrinsic` owns prelude names that bindings can hide. The runtime catalog owns names imported from `tsonic_runtime`. The printer owns fixed syntax.

The order of the folders is that of what one may use. The steps of a build run in another order, which is in [section 9](#9-files-of-a-build).

## 3. What is read from Program

An answer that is the same for every backend is given by the shared compiler. No file here repeats one.

| Question | Answer in Program | Read by |
| --- | --- | --- |
| functions, closures, their inputs, results, slots | `instances`, `closure`, signatures | `emit/body`, `emit/frame/source` |
| operations and blocks, in their order | core, `written`, `Outline` | `emit` |
| operations that can run, in row order or at a given position | `Verified.nextReached(start)`, `Verified.reached(id)` | `selection`, `emit`, `layout` |
| numbers of bodies and slots | `BodyList` and the slot rows of each body | `layout/layout`, `emit/frame/source` |
| fields of a class or a record, arms of a union, elements | `classLayout`, `recordLayout`, types | `layout` |
| loans, functions and interface values contained in a type | `TypeContents` | `layout/layout`, `layout/release` |
| recursive storage | owned fields, elements and union arms | `layout/box` builds the graph of values stored in place |
| whether a value can be copied | `copies` | `emit/types/struct`, `selection/arguments` |
| what a release does; whether it does something or can fail; which releases come back to their type | `cleanup`, `Releasing` | `layout/release`, `emit/releases/release` |
| release points | exits, replacements, continuations and flags | `emit/slots/plan`, `emit/body`, `emit/releases` and `emit/control` |
| what can fail, and what ends | `fails`, `completes` | `emit/frame/source`, `emit/body` |
| which temporaries can be written at their use, and which operations are left out | `lateNesting`, `spares` | `emit/frame/source` |
| what lives across a suspension | `live` | `emit/slots/home` |
| which loans of constants can escape | `LoanFlow` | `layout/constant` |
| functions behind an interface | `delivery`, `interfaceLayout` | `layout/view`, `emit/types/dispatch` |
| whether an environment or an object stays in the function that makes it | `Stays` | `layout/environment` |
| which callers need the loop for a task, kept constant or native call | `Callers` | `layout/layout` |
| whether an owner of a `Shared` can reach another thread | `SharedOwners` | `layout/thread` |
| external operations | `externals` with ids | `selection/links` |
| what an export needs | `Reach` | `selection/modules` |
| the function that starts the program, the functions for callers outside | `main`, `entries` | `selection/exports`, `project/start` |
| constants of a module and their names, every constant value | `moduleConstants`, `constants` | `selection/names`, `emit/values/constant` |
| attribute requests by declaration | `attributes` | `selection/attributes`, `selection/modules`, `emit/routine`, `emit/types/struct`, `emit/module` |
| places in the source | `site`, `position` | `selection/links`, `selection/native`, `emit/frame/link` |

`Releasing`, `Stays`, `Frames`, `Callers` and `SharedOwners` are described in part 24 of the specification.

## 4. Tree

Each output module has one `Tree`. Rows refer to each other by position. Lists occupy runs in a pool. The emitter supplies a preferred spelling or an unnamed binding. The printer assigns a free name.

| Kind | Rows |
| --- | --- |
| expression | reference, receiver, intrinsic, literal including `None`, member, load (`p[]`), call, named argument, specialization, type as a function, unary, binary, choice (`a if c else b`), move (`x^`), list |
| statement | evaluate or discard a result, declare a variable with or without a value, assign, return, raise, if, while, break, continue, try with an `except`, a `finally` or both |
| type | name with arguments, a computed count, a number, truth value or text as an argument, origin parameter, wildcard, thin method signature |
| item | import, struct with parameters, traits, fields and functions, function, `comptime` constant or type alias |

A function value uses its named dispatch struct as described in [part 4](04-functions.md#6-function-values). A computed count such as `unionwords[A, B]()` uses a named binding and a list of type arguments.

**A struct** is `StructItem(binding, form, fields, methods)` with a run of `StructField(name, type)` in `Tree.fields`. The run follows the order of the fields also if other rows come between them in the pool. The name of a field is that of the member and takes no name of the module. The emitter supplies one byte for a class without fields ([part 2](02-values.md#3-classes-and-records)), so an empty run is an internal error. The other parts of a struct are its form (`StructForm`: origin parameters, whether it can be copied, whether its release is planned and the single trait for a frame or a native callback, if any) and a run of `Method` entries. Generated methods include constructors, release, dispatch and callback methods. Ordinary methods of a Tsonic class become module functions.

## 5. Printer

- Indentation of four spaces, one statement on a line, parentheses only where they are needed. `mojo format` is not run: it would add a tool to step 1 and changes nothing in the meaning.
- **A comparison inside another one always has parentheses.** `a < b < c` compares twice in Mojo.
- **A literal has no type of its own** and is exact without a limit, so `emit` gives one of two literals a type: `Int32(1) + 2`.
- Both compiler hosts give the printer the same digits, including the sign of zero. For a float without a decimal point or exponent the printer appends `.0`.
- **A struct without a generated `__init__`** is printed with `@fieldwise_init`. This one has no planned release:

      @fieldwise_init
      struct Point(Movable):
          var x: Int32
          var y: Int32

  The decorator is fixed syntax in Mojo 1.3.0. It is printed literally, and a function with the same name can stand beside it. `Movable` is a name of the prelude, so it is imported under another name where the module hides it. `Copyable` is added if the language can copy the type ([part 2](02-values.md#10-copies)).
- The module pass declares all bindings before the first import is written, so a type can be used before its definition.
- **Warnings.** The printer writes `_ = …` for a discarded result. `test/support/build.mjs` rejects build warnings except those for unused source assignments, constant conditions or operands, dead expressions, unreachable code and unconditional self-recursion. `sourceWarning` checks the source line following an unused assignment diagnostic. A generated `Function_` type with a numeric suffix makes that warning a build failure. A program that requests deprecation warnings must produce the exact diagnostics specified by its test ([part 8](08-tests.md)).
- **Depth.** `Frame.push` names an expression when its height would exceed 100. Literals have height zero.

## 6. Names

- The spelling of the program stays. A reserved word is written in backticks. Only an input with the name of a convention (`read`, `imm`, `mut`, `out`, `deinit`) gets a `_` at its end, because Mojo refuses these words there also in backticks. In a constructor `self` is the object, also in backticks, so an input or a variable with this name gets a number there. `union`, `enum` and `guard` are reserved since 1.3.0.
- Reserve a selected library function's source name in its defining module before naming private methods and helpers. The module path distinguishes different definitions of the same name. Mojo reserves `main` for the launcher. Qualify a conflicting library symbol by its source path.
- A private name that is taken gets a number: `value_1`. An overloaded function gets one after the first, because Mojo would otherwise choose again between them. A closed instance of a generic function is a function of its own: `first`, `first_1`.
- `main` is taken in every module except the start file. Mojo sees the start of a program in it wherever it stands, and does not let it raise a `Failure`.
- A name of the program can hide a name of Mojo's prelude, such as `List`. Then the printer imports the hidden name under a free one, only in this module.
- **Between modules.** Mojo has no name for an export that differs from the name of the function. So `selection/names` gives every function and constant of a module its name before any module is written. The printer gives the definition exactly this name and moves everything else out of its way.
- **A constant of a class** is a constant of the module with the name of both: `Math.PI` is `Math_PI`. So two classes can have a constant with the same name, and a caller in Mojo recognises it. `Program` gives the class beside the name. If a name is taken, it gets a number like every other.
- **Arrows.** `selection/closures` uses the enclosing function's name with `_closure` for the function and `_captures` for its environment. A collision adds a number.
- **Generated types.** Use [shared part 24](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md#15-public-type-names). Classes and interfaces keep their names in the defining module. Qualify collisions by module and use a structural code for distinct applications. Records, unions, callables and sequences in `tsonic_types.mojo` keep the first selected exported alias when one exists. Otherwise use their kind prefix and the shared code. Write additional aliases for the same type. The name of a public type never depends on a free number.
- `selection/modules` takes the functions and constants of each module from the shared `ReachedModules`. It adds modules required by structs and assigns closures to their homes. The module writer leaves constructors to their structs.
- `selection/modules` uses `tsonic_program/library.mojo` for the empty module path of the language. If a file would collide with another file or folder, it appends a number.

## 7. Runtime

The package build collects the runtime sources by their module name across the subject folders. Two files with the same name fail the build. This preserves the single import path used by native libraries. The command copies the entire runtime package as source into every output. A native file can import a module that no generated file names. Mojo reads the modules reached by imports, and the output keeps working when the command moves. A compiled package would depend on the exact compiler version. The catalog maps each name the emitter uses to its module. The modules themselves declare their imports.

| File | Owns | Needs |
| --- | --- | --- |
| `fault` | `Failure` with text, source place and a flag recording whether a listener was offered the error. It also raises language failures. | |
| `number` | division and remainder toward zero, remainder of floats, powers of integers, conversions with a check, checked arithmetic, shifts | `fault` |
| `number_text` | floats as text, `parse` | `text` |
| `unicode` | tables of Unicode 17.0: white space, case, properties | |
| `text` | compare, find, split, join (also with numbers as parts), trim, upper and lower, counts, bytes, characters | `fault`, `unicode` |
| `position` | `Position` and its functions | `text`, `fault` |
| `block` | `Block`: a value in a block that does not name its type. `Box`: a block with one owner; make, take, free. `Releases`: what is still to be released of types that contain themselves | `count`, `fault`, `place` |
| `callback` | `Callback` and the block of a typed `Called` | `fault`, `loop`, `block` |
| `place` | `lend`, `lendmut`, `lendstate`, `takefrom`, `fillplace`, `exchangeplace`. `Space` stores a variable that can be empty. `Planned` marks a type with a planned release. Helpers release optional values, lists and arrays of that type. `Which` marks a constructor. | |
| `arm` | tagged union words, conversions, `UnionLoan` and `WideLoan` | `fault`, `place` |
| `list` | append of copies and of moved elements, remove, resize, release of a list of planned elements, taking elements out for a pattern, an array with changes | `fault`, `place`, `slice` |
| `slice` | arrays and lists as slices, the check of an index, checked part, split, exchange | `fault`, `place` |
| `map` | `OrderedMap`, used by `Map` and `Set`, with its cursor | `block`, `fault`, `place` |
| `object` | the object of a function value or an interface value: in the frame or in a block, and with its type again | `block`, `place` |
| `count` | the strong and the weak count at the beginning of a block, plain or atomic | |
| `shared` | `Shared`, `Weak`, with atomic or plain counts | `block`, `count`, `place` |
| `mutex` | lock, guard, the failure if the owner locks again | `fault`, `place`, `futex`, `unfair` |
| `futex`, `unfair` | the system lock selected by `mutex` | `mutex`, `place` |
| `inbox` | `Token`, the lock, what arrives from other threads | `poller` |
| `poller` | waits, cancellation and idle time and the kernel interface | `inbox`, `loop`, `epoll`, `kqueue` |
| `epoll`, `kqueue` | native waits and wakes selected by the compilation target | `inbox`, `poller` |
| `loop` | `Loop`, times, `Handler` and `Timer`, constants and states that are made once | `block`, `callback`, `events`, `frame`, `inbox`, `poller`, `pool`, `task`, `fault` |
| `events` | first thread hooks and immediate exit | `block`, `callback`, `fault`, `loop` |
| `pool` | the threads for blocking work | `inbox`, `task` |
| `task` | `Pending`, `Sender`, `Signal`, `Work` | `block`, `fault`, `inbox`, `loop` |
| `frame` | `Base`, `Keep`, `Task`, `AsyncSequence`, a step and the close of a frame | `block`, `events`, `fault`, `inbox`, `loop`, `place`, `task` |
| `unknown` | `Unknown` and its questions | `block` |
| `pattern` | [regular expressions and matches](04-functions.md#13-regular-expressions) | `fault`, `pattern_search`, `pattern_steps`, `place`, `position` |
| `pattern_search` | matching | `pattern_steps`, `place`, `unicode` |
| `pattern_steps` | the instructions of a pattern | `unicode` |
| `pattern_matches` | [part 4](04-functions.md#13-regular-expressions) | `block`, `fault`, `frame`, `pattern`, `pattern_search`. Apart from `pattern`, so that a program without `findAll` does not contain the loop. |
| `pattern_create` | `new RegExp` imports the reader only for programs that need it. | `fault`, `pattern`, `pattern_reader`, `pattern_steps` |
| `pattern_reader` | the reader of patterns of the shared compiler, compiled by this backend. `scripts/pattern-reader.mjs` writes it into `dist`, and it is no file of `src`. | `arm`, `block`, `fault`, `list`, `map`, `number`, `place`, `slice`, `text` |

- A file knows no type of a program. Functions that depend on a type get it as a parameter.
- The runtime uses clocks, descriptor waits and worker threads to run the program. Libraries own the file, output, clock and thread APIs available to an application.
- Storage that can be empty is `MaybeUninit` of Mojo. A variable of this kind has to be given up on every way out, so it is a `Space`, a struct around it whose destructor does this.
- The emitter imports each runtime name from the module in `runtime/catalog`. A binding can have a local alias.
- For a call marked `placed` in the catalog, the last input is the source place. `Failure` also preserves failures raised elsewhere. Counts and positions of the language are `UInt32`.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| `options` | selected entry indices and supplied links | whether they are valid |
| `attributes` | check each marker and closed form against Mojo and report `MOJO_ATTRIBUTE` at the marker | reading the directive, evaluating arguments and printing syntax |
| `exports` | the functions that a caller of the output can use and refusals with `MOJO_EXPORT` | |
| `links` | one link per reached external operation, callback bindings and MOJO_LINK refusals | native signature matching and argument bounds |
| `native` | external class and function declarations, their source sites and expected signatures | locating a native file, owned by `command/links` |
| `modules` | the path of each output module, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module | names inside a function |

- **What is emitted** is what `Reach` finds from the exports. A function that nobody needs has no link and no text. A type has a struct if a function names it, also only as its result: nobody else in the program has to use what an exported function gives.
- **An application** exports only `main`. Everything about its start is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** has no launcher. For each selected export the manifest lists the public name, generated module and symbol, and whether the call can fail or returns a task. Import that symbol from that module. Parts [2](02-values.md) and [3](03-loans-and-releases.md#3-which-form-a-loan-gets) give the value and loan conventions.
- **Files for a target** (`name.mojo.ts`), private modules (`internal`), ambient modules and installed Tsonic packages are finished in the shared compiler and its command. `Program` has only the module that is in force. The key of a module says which file it came from, and `site` gives that file for a message. The path of the output has the logical name, without `.mojo`.
- [Part 6](06-libraries.md#7-links-and-calls) defines links and conversions.

The codes are in [section 5 of the HLD](../HLD.md#5-limits-and-refusals).

### Source attributes

Use [shared part 27](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md).
Read the checked marker and place kinds. A foreign marker has no meaning
in Mojo. Report a refusal with the requested marker, target and source
site. Selection checks the actual representation after naming and before
writing any file. An attribute cannot add a call or a hidden parameter.

- Use the inline flag of the routine for `@always_inline`. Apply a source
  hint to each closed function or method, including a device copy. On a
  suspended function the callable entry receives it.
- For `cname`, require a single emitted host function with a free symbol.
  Reserve `main`. Use a scalar C signature with no receiver, loans, hidden
  inputs, task, sequence or error. A void result is also valid. Write
  `@export("name")` and `abi(.c)` together. Never export a device copy.
- Use `@align(n)` on the generated struct of a class. Mojo then supplies
  the alignment and stride of the type, including each typed field and
  array element. Check the in-place edges of `layout/box` for a path to
  an unboxed arm in the eight-byte words of a tagged union. A request
  above eight there is an error. A box or reference breaks this path.
  A structural record has no distinct alias layout to align.
- Use `@deprecated` on a routine, constructor or class. Keep deprecation
  of fields and parameters as comments at their declarations. A record
  alias and its named fields get source-located comments in the original
  module, since sharing a structural type must not deprecate other aliases.
  Deprecation alone never refuses a program.

Keep these data on typed items and routines. The printer quotes all
messages and symbols, including text in a single-line comment. Check
text and native compilation, alignment and symbol visibility, comments
and marker-site refusals with the command tests.

## 9. Files of a build

The shared tests use the same runtime files as this output. Their adapter links a pending operation of the fixture as it would link a native function of a package. A joined build changes module paths to keep the outputs separate. [Part 8](08-tests.md#3-shared-cases) describes the checks.

    options -> exports -> reach -> links -> layout -> argument checks -> modules and names -> emit and print -> start and manifest

Every step before `emit` is finished for the whole program first. If one of them finds something, nothing is emitted.

    out/mojo/
      .tsonic                         the marker of the shared command
      start.mojo                      application entry and exit, absent for a library
      manifest.json                   versions, files, exports and package identities
      tsonic_types.mojo               shared structs or stepped releases, when needed
      tsonic_frames.mojo              frame dispatch or native callback addresses, when needed
      tsonic_program/<package>/<path>.mojo     one file for each module of the program
      tsonic_runtime/<file>.mojo      the whole runtime package
      tsonic_native/<package>         a link to the folder with the native files of that package

- **`start.mojo`** is not part of a package. If it were, Mojo would have the module twice (P7).
- **`tsonic_types.mojo`.** A closed record or union is one type in the whole program, so it has one struct in a place that every module can import. It imports the classes that it contains from their modules. Mojo allows modules that import each other in a circle, also for types that refer to each other (P7).
- **Native files** are compiled in place and not copied (rule B2 in [part 13 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md#8-building)). The import is `from tsonic_native.app.views.render import paint` ([part 6](06-libraries.md#8-native-files)). With `-I src` alone, the folders `views` of two packages would be the same module. A name that is no identifier, such as `my-views`, is written in backticks (P7).
- The generated names use the prefix `tsonic_` to reduce collisions with library names.

**Building an application.** The import folder contains the generated modules and runtime.

    mojo build -I out/mojo out/mojo/start.mojo -o app

The command prints the entire line after a build ([part 7](07-command.md#4-check-and-build)). The target uses Mojo’s native floating-point arithmetic (P5). A build needs no rounding option or marker in `start.mojo`. The user can select an optimization level. Mojo finds native packages through Pixi. Installed Tsonic sources come from npm.

## 10. Tests

| Proof | Group |
| --- | --- |
| the list of section 1, the imports of section 2, the length of files | structure |
| the text of each row of the tree; a struct with a reserved word as a field, beside functions called `Movable` and `fieldwise_init`; two runs of fields in one module; a type before its definition; an empty run is refused; what Mojo computes from every pair of operators | output |
| a folder beside a file of its name with a native file each, and a helper | command |
| modules in a circle; a record and a union that several modules use | cases |
| the printed build line uses only the output folder, entry and executable | command, contract |

[Part 8](08-tests.md) describes the groups.
