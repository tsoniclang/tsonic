# 1. Output

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/release-0.3.0/spec/current/lld/program/checked-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/release-0.3.0/spec/current/lld/24-native-targets.md) supplies target queries. From `Program` to the files that `mojo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure
Each folder holds at most 20 direct units. Files sharing a stem, including `.rules.json` and `.test.mjs` companions, count once. Subfolders have their own counts. The same limit applies to tests, scripts and the native platform. Files have at most 600 lines. Prefer 500 and split by subject. Generated `unicode.mojo` has long rows. Functions have at most five explicit inputs and span at most 60 lines.

This is the complete list. `test/architecture/structure.test.mjs` compares it with the disk in both directions. A planned file has the mark at the end of its line, and the commit that adds the file takes the mark away. A folder without files in this list can contain any. A folder marked `(fixtures)` also admits test inputs and answers ending in `.ts`, `.mojo`, `.json` or `.txt` below it. List its drivers and helpers individually.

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
          producer.mojo         a synchronous sequence from a native file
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
        pending.ts              storage groups for recursive release traversal
        box.ts                boxes for cycles in inline storage
        class.ts              the struct of a class or a record: fields, traits
        constant.ts           where a constant is
        environment.ts        owned capture storage and its native field layout
        layout.ts             the answers of all files
        loan.ts               the native form of a checked loan
        raising.ts            Mojo error signatures and try sites from checked answers
        release.ts            which types Mojo releases by itself
        shape.ts              the type of Mojo for a closed type
        step.ts               native step numbers for selected release groups
        thread.ts             native gates and thread boundary types
        union.ts              tag, size and arms of a union
        view.ts               the classes behind each interface
      selection/              what is emitted, into which file, under which name
        driver.ts               private entry and driver callback selection
        position.ts             returned positions and their owners
        report.ts               shared failure provider requests
        constructors.ts       Mojo initializer names for selected constructors
        exports.ts            the functions that a caller of the output can use
        frames.ts             the names and numbers of the frames
        attributes.ts         target placements, storage alignment and C symbol eligibility
        arguments.ts          native class arguments and bounds at selected uses
        links.ts              external operations and what implements them
        modules.ts            which module becomes which file
        qualification.ts      native module paths and qualification of public names
        elements.ts           selected calls on disjoint elements
        callables.ts          native dispatch numbers for selected alternatives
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
          archive.ts              checked archive calls
          executor.ts             executor slots and their end actions
          fault.ts                common failure constructors
          host.ts                 host error kinds
          local.ts                local platform operations
          runtime.ts              checked runtime roles
          subscription.ts         subscription tickets and delivery
          worker.ts               a closed Work implementation for a checked transfer
          background.ts           stop callback for a background ticket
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
          round.ts              native round callbacks, outward transfers and delivery
          scope.ts              native blocks for checked destinations
          suspend.ts            waits, items, and requests of a sequence
        frame/                the state of the writer for one body
          projection.ts           positions saved across a suspension
          kernel.ts             selected host and device bindings
          expression.ts         short names for making rows of the tree
          frame.ts              the state of one body: names, open expressions, statements
          link.ts               names from other modules, and the imports they need
          source.ts             the body that is translated, with the answers about its slots
          placement.ts          shared frame and traversal answers for the selected calls
        operations/           operations of the checked body
          build.ts              classes, records, absence
          call.ts               calls: inputs, conventions, results
          closure.ts            function values and calls of them
          compute.ts            arithmetic, comparisons and tests as an operation
          element.ts            check one bound at its source operation before the projection
          list.ts               operations of lists and slices
          map.ts                operations of maps and sets
          parts.ts              taking a record, an array or a list apart
          transfer.ts           moves, copies, loans, stores
        releases/             the release plan and its edges
          pending.ts              per-type stacks for recursive release
          ending.ts             how one value ends: a call of its release
          flags.ts              owners that are there only on some ways
          handler.ts            native try regions for projected cases
          release.ts            native work at retained actions
          stepped.ts            the step that is written now, and the end of a part in it
          step.ts               the steps of a release of any depth
        slots/                storage and liveness
          access.ts             slot uses, successors, replacement and suspension facts
          append.ts             emit prefix links at Replace
          home.ts               what stores each slot: a variable, a `Space`, a `Keep`, a field
          incoming.ts           the inputs of a function and their names
          field.ts              the fields of the frame of a body that waits
          level.ts              the blocks of the output, and the innermost one around two operations
          literal.ts            field syntax for a proved construction run
          mention.ts            where a body uses each slot
          moved.ts              moves out of a place
          operand.ts            an operand at its use, or a name before
          plan.ts               native storage at supplied uses and actions
          point.ts              the points where a body waits
          space.ts              slots whose owner Mojo cannot follow, and how they are declared
          store.ts              the variables before an operation, and the ones that Mojo cannot follow
          variable.ts           where the variable of each slot is declared
        values/               operations on values and places
          fields.ts               construction and use of typed alternatives
          text-range.ts           checked text positions and byte ranges
          arm.ts                an owned value as an arm of a union
          choice.ts             typed scalar alternatives and conversion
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
          cell.ts                 types of shared owners and observers
          driver.ts               private driver and entry dispatch
          fields.ts               typed fields of an owned alternative
          receiver.ts             typed interface receiver slots
          activation.ts         the frame of a body that waits, its step, and the function that makes it
          traversal.ts          run entry, relay and one erased consumer bridge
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
      bitcast.ts              equal-width reads of floating and integer bits
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      input.ts                the bytes of a file
      list.ts                 a list with rows
      names.ts                numbers for texts
      unicode.ts              building a text
      utf8.ts                 a text from bytes
      words.ts                a hash of two words
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file
    scripts/                  building with the published compiler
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
        dependencies.test.mjs  dependency closure and native runtime inventory
        packages.mjs          shared package discovery for both inventories
        native.test.mjs       admission of handwritten code, lowering section 11
        approved.tsv          core decisions on native source
        replacement.tsv       unapproved native source held for replacement
        functions.mjs         function lengths and explicit inputs of Mojo
        gates.tsonic.ts       native spelling of mutex and guard gates
        rules.ts              the rules of sections 1 and 2 for the shared architecture test
        structure.test.mjs
      output/
        control.test.mjs      output and behavior of ordinary control
        safety.mjs            inventory of native operations
        safety.test.mjs       classification and rejection
        pending.tsv           outstanding unchecked operations
        output.test.mjs       the text of small bodies
        client.ts
        generate.mjs
        lower.mjs
        shape.mjs
        shape.py
      selection/selection.test.mjs      selected entries, output paths and programmatic links
      runtime/                Mojo tests of runtime operations (fixtures)
        runtime.test.mjs        builds and runs the tests of the runtime
      self/self.test.mjs           the finished command compiles itself
      programs/               one folder for each program: sources, expected output, order of releases (fixtures)
        programs.test.mjs       whole programs
        ticket/proof.mjs        release counts of the ticket program
        lifetimes.test.mjs      combinations, lifetime proofs and thread transfers
      cases/                  cases whose results depend on Mojo task or sequence cleanup (fixtures)
        cases.test.mjs          shared and target-specific cases
      libraries/              small Mojo packages, their descriptions; calls at the limits for `standard.ts` (fixtures)
        libraries.test.mjs
        native-fields.test.mjs  native fields, public record aliases and the caller of a library
        kernels.test.mjs        device variants, captures, operations and queue recovery on the card
      command/                package inputs and native bindings (fixtures)
        command.test.mjs        packages that the command builds
        contract.test.mjs       shared checks with the invented and actual targets
        entry.mjs               native functions, methods and constructors with and without `raises`
      cost/
        cost.test.mjs           ours against Mojo written by hand
        pairs.mjs             shared inputs, native controls, turns, times and allocations for the five groups
        basics/               arithmetic, text and call controls
        growth/               text growth controls
        lists/                list controls and the native spread
        operations/           operation controls
        waits/                native cursors, task frames and the shared clock binding
        probes/               the programs of the measurements
          storage/            ownership, loans and release
          values/             value operations and constants
          layout/             representation of classes and unions
          build/              compilation and modules
          functions/          function values, control and dispatch
          tasks/              suspension and scheduling
          libraries/          native libraries and callbacks
      support/
        platform/             compiler provider for `self/self.test.mjs`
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

## 2. Imports
The target folders are ordered `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project`. TypeScript files under `src` import from the same or an earlier folder without cycles. Section 7 gives the dependencies between native runtime modules. [Section 9](#9-files-of-a-build) gives the build order. The following list specifies the public files of each TypeScript or JavaScript module. A relative import, including a type import or re-export from another folder, uses one of these entries. Names in the second column are relative to their folder. The generated `src/platform/format.ts` has no file in the checkout. The native runtime forms one package from its source folders as described in section 7.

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
| `src/emit/adapters` | `apply.ts`, `checks.ts`, `device.ts`, `executor.ts`, `foreign.ts`, `hidden.ts`, `kernel.ts`, `library.ts`, `numeric.ts`, `slice.ts`, `subscription.ts`, `view.ts` |
| `src/emit/control` | `control.ts`, `finalizer.ts`, `jump.ts`, `part.ts`, `resume.ts`, `round.ts`, `scope.ts`, `suspend.ts` |
| `src/emit/frame` | `expression.ts`, `frame.ts`, `link.ts`, `placement.ts`, `source.ts` |
| `src/emit/operations` | `build.ts`, `call.ts`, `closure.ts`, `compute.ts`, `element.ts`, `parts.ts`, `transfer.ts` |
| `src/emit/releases` | `ending.ts`, `flags.ts`, `handler.ts`, `release.ts`, `step.ts`, `stepped.ts` |
| `src/emit/slots` | `access.ts`, `field.ts`, `incoming.ts`, `literal.ts`, `moved.ts`, `operand.ts`, `plan.ts`, `point.ts`, `store.ts`, `variable.ts` |
| `src/emit/types` | `activation.ts`, `arrow.ts`, `callbacks.ts`, `device.ts`, `dispatch.ts`, `environment.ts`, `fixed.ts`, `frames.ts`, `sequence.ts`, `struct.ts`, `traversal.ts`, `typing.ts`, `variant.ts` |
| `src/emit/values` | `arm.ts`, `array.ts`, `choice.ts`, `constant.ts`, `guard.ts`, `number.ts`, `pattern.ts`, `place.ts`, `shared.ts`, `text.ts`, `union.ts`, `unknown.ts`, `view.ts` |
| `src/layout` | `class.ts`, `constant.ts`, `layout.ts`, `loan.ts`, `raising.ts`, `release.ts`, `shape.ts`, `step.ts`, `union.ts`, `view.ts` |
| `src/printer` | `module.ts` |
| `src/project` | `emission.ts`, `manifest.ts` |
| `src/runtime` | `catalog.ts` |
| `src/selection` | `arguments.ts`, `attributes.ts`, `callables.ts`, `constructors.ts`, `exports.ts`, `frames.ts`, `kernels.ts`, `links.ts`, `modules.ts`, `names.ts`, `native.ts`, `options.ts`, `qualification.ts`, `structs.ts`, `taken.ts` |
| `src/tree` | `binding.ts`, `block.ts`, `expression.ts`, `intrinsic.ts`, `item.ts`, `literal.ts`, `operator.ts`, `precedence.ts`, `routine.ts`, `rows.ts`, `run.ts`, `statement.ts`, `tree.ts`, `type.ts` |

| Folder | Reads of the shared compiler |
| --- | --- |
| `tree`, `printer` | `base`, `platform` |
| `runtime` | `platform` for its TypeScript catalog |
| layout, selection, emit, project | shared parts 0 and 24 |
| `libraries` | `platform`, `command/package/metadata` and `command/settings/paths` |
| `command` | `base`, `platform`, `program` and the shared command. It also reads the target interface, selection, project types and `libraries`. |

- Enforce shared part 24, Files, down to members and construction. Part 8 tests the boundary.
- `tree` and `printer` do not know Tsonic.
- `libraries` imports nothing from `src`, and `src` nothing from it. `command` is the only place that knows both.
- Test program operations by id and role. Compare text only for the specified native name, path, directive and link contracts. Never recognize a package by source spelling to change an operation.
- `tree/intrinsic` owns prelude names that bindings can hide. The runtime catalog owns names imported from `tsonic_runtime`. The printer owns fixed syntax.

## 3. What is read from Program
Follow `nextReached` for dependencies, `reached` in written order and `allOperations` for shape alone. Local printing indices use scoped ids. Pass ById and ByName requests in caller order, including repeated names. Use Selection.index for membership and Selection.demand for order, reasons and sites. Visit only Selection.attributes. Command and test callers use the same selection.

| Consumer | Shared input | Mojo decision |
| --- | --- | --- |
| selection | entries, demand, names, deliveries, startsTask, uses (including Outside through Callers) | modules, symbols, dispatch |
| selection/links | Supply, kernels, signatures, attributes | bindings and argument placement |
| layout | TypeContents, layouts, EndKind | size, alignment, counters, native ends |
| emit/frame | Body, uses, inside, frame containment | cells and frame layout |
| emit/control | answer, arrival, project, frame, request | branches and wake entries |
| emit/releases | state, projected actions, effects, end, replaced | disposal and stores |
| emit/slots | nesting, SlotAccess through nesting, construction, prefix, live, supports, conversions | temporaries and saved paths |
| `project` | origins, positions, declaration names, module constants, attributes and entry signatures | UTF-16 diagnostics, imports, launcher and manifest |

Read every variant by tag (parts 2–6 and 9). Fail validation on a missing branch. Locate platform refusals at the selected use.

Use SlotName text as a suggestion. A name without text retains its declaration origin. A missing name only needs a generated symbol. Every OriginRole (Acknowledged, Written, Transfer, ImplicitCopy, Temporary, Argument, Receiver, Result, Closing, Condition, Omitted, Suspension) uses the same location path. None dispatches execution. Use Bound.acknowledged and Prefix.canGive directly.

A Function, Method or Constructor attribute names its routine. Class and Record identify declarations, Field and Parameter use the indicated member or input. Read CoreMarker in §8. A native marker without a core tag must have a matching target interpretation or raise MOJO_ATTRIBUTE at its site.

For `x=move(y)` read `replaced(start)` and follow its checked action guards. Emit Install once, even after a failed old end.

**Loop ABI.** Mark runtime constants and bindings needing the loop. Use the disjunction of shared `startsTask` and `uses(constants,externals)` for each body, release, value and requirement. Use the type answer for indirect calls, including outside code. Adapt direct entries that omit the parameter. No target dependency search.

## 4. Tree
Each output module has one `Tree`. Rows refer to each other by position. Lists occupy runs in a pool. The emitter supplies a preferred spelling or an unnamed binding. The printer assigns a free name.

| Kind | Rows |
| --- | --- |
| expression | reference, receiver, intrinsic, literal including `None`, member, load (`p[]`), byte range ([lowering §28](../lowering.md#28-text-ranges-and-foreign-bytes-19-20)), call, named argument, specialization, type as a function, unary, binary, choice (`a if c else b`), move (`x^`), list |
| statement | evaluate or discard a result, declare a variable with or without a value, assign, return, raise, if, match with ordered cases and a default, while, break, continue, try with an `except`, a `finally` or both |
| type | name with arguments, a computed count, a number, truth value or text as an argument, origin parameter, wildcard, thin method signature |
| item | import, struct with parameters, traits, fields and functions, function, `comptime` constant or type alias |

A function value uses its named dispatch struct as described in [part 4](04-functions.md#6-function-values). A computed count such as `unionwords[A, B]()` uses a named binding and a list of type arguments.

**A struct** is `StructItem(binding, form, fields, methods)` with a run of `StructField(name, type)` in `Tree.fields`. The run follows the order of the fields also if other rows come between them in the pool. A field uses the member spelling from part 2 §3 and takes no name of the module. An empty run represents a type without fields. If the body has no other declaration, print the native empty statement ([part 2](02-values.md#3-classes-and-records)). The other parts of a struct are its form (`StructForm`: origin parameters, whether it can be copied, whether its release is planned and the single trait for a frame or a native callback, if any) and a run of `Method` entries. Generated methods include constructors, release, dispatch and callback methods. Ordinary methods of a Tsonic class become module functions.

Represent the optional caller slot, a callable parameter and a typed nested function with its capture conventions in the tree. Part 5 §§2,7 owns their choice. A nested function has its own binding scope. After any raises clause, print a read capture for an immutable input and change access only where permitted. Never store fragments of native code.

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
- Write `_ = …` for discarded values. Apply the warning policy of part 8 to every compiler invocation. Never classify a warning by the spelling of an identifier.
- **Depth.** `Frame.push` names an expression when its height would exceed 100. Literals have height zero.

## 6. Names

- The spelling of the program stays. A reserved word is written in backticks. Use a plain local name for a read input in a visitor capture list. Mojo rejects backticks there. An input with the name of a convention (`read`, `imm`, `mut`, `out`, `deinit`) gets a `_` at its end, because Mojo refuses these words there also in backticks. In a constructor `self` is the object, also in backticks, so an input or a variable with this name gets a number there. `union`, `enum` and `guard` are reserved since 1.3.0.
- Reserve launcher, fixed and public names before private allocation. Use one map for definitions, calls, imports and manifest. Refuse incompatible fixed names at their sites.
- Number private collisions (`value_1`). Number each generated pair of visitor functions by its Advance. Mojo shares their names across sibling blocks of one routine. Separate closed routines so Mojo never resolves an overload again.
- `main` is taken in every module except the start file. Mojo sees the start of a program in it wherever it stands, and does not let it raise a `Failure`.
- Alias any hidden prelude name actually used. Include `UInt`, `StringSpan` and `TrivialRegisterPassable`. For source `main` and a function already named like its generated alias, allocate a fresh symbol once. Test both entry orders.
- **Between modules.** Keep each root and exported spelling. In the defining module allocate the function once and publish its actual symbol for all reexports. Resolve public collisions by stable source identity.
- **A constant of a class** is a constant of the module with the name of both: `Math.PI` is `Math_PI`. So two classes can have a constant with the same name, and a caller in Mojo recognises it. `Program` gives the class beside the name. If a name is taken, it gets a number like every other.
- **Arrows.** `selection/closures` uses the enclosing function's name with `_closure` for the function and `_captures` for its environment. A collision adds a number.
- Follow shared part 24, Public type names. Keep class and interface names. Qualify collisions by module. Use `names.alias(type)` and forward other aliases. Use the prescribed kind and `names.code(type)` for anonymous structures and the code for distinct applications. Report `collided(type)` extensions. Never use instance numbers in public names.
- Place instances and constants by module, closures by owner. Use the manifest to report the actual native names.
- Map the empty language module to `tsonic_program/library.mojo`. Escape colliding paths by source identity.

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
| `block` | `Block`: a value in a block that does not name its type. `Box`: a block with one owner; make, take, free. `Releases`: pending work for recursive types | `count`, `fault`, `place` |
| `callback` | `Callback` and the block of a typed `Called` | `fault`, `loop`, `block` |
| `place` | `lend`, `lendmut`, `lendstate`, `takefrom`, `fillplace`, `exchangeplace`. `Space` stores a variable that can be empty. `Planned` marks a type with a planned release. Helpers release optional values, lists and arrays of that type. `Which` marks a constructor. | |
| `arm` | tagged union words, conversions, `UnionLoan` and `WideLoan` | `block`, `fault`, `place` |
| `list` | append of copies and of moved elements, remove, resize, release of a list of planned elements, taking elements out for a pattern, an array with changes | `fault`, `place`, `slice` |
| `slice` | arrays and lists as slices, the check of an index, checked part, split, exchange | `fault`, `place` |
| `map` | `OrderedMap`, used by `Map` and `Set`, with its cursor | `block`, `fault`, `place` |
| `object` | the object of a function value or an interface value: in the frame or in a block, and with its type again | `block`, `place` |
| `count` | the strong and the weak count at the beginning of a block, plain or atomic | |
| `shared` | `Shared`, `Weak`, with local or atomic counts | `block`, `count`, `place` |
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
| `options` | root choices and native bindings | entry validity and reach |
| `attributes` | check each marker and closed form against Mojo and report `MOJO_ATTRIBUTE` at the marker | reading the directive, evaluating arguments and printing syntax |
| `exports` | native ABI eligibility of resolved entries, `MOJO_EXPORT` | searching for matching source entries |
| links | bind selected Supply rows, `MOJO_LINK` | selecting uses |
| `native` | external class and function declarations, their source sites and expected signatures | locating a native file, owned by `command/links` |
| `modules` | the path of each output module, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module | names inside a function |

- Use shared part 24, Selection. Call `select(program,choices)` once. Pass empty choices for an application. For libraries pass ordered ById or ByName requests. Report the first SelectionIssue with its position, including Repeated across both forms. Follow demand in order, retaining first origin per reason and exporting home. Keep type, End, delivery, code, capability and device uses distinct. Supply covers emitted domains only.

- An invalid or repeated request is an error of the caller. Give its zero-based position and reason, without a source site. Include the export name and root file when available. A valid request whose implementation is refused keeps its source site.
- The public signature includes exactly the visible type paths from each selected entry. Follow labelled TypeContents edges. Stop at restricted fields, captures and implementing classes. Reach for layout or release does not grant visibility. Require links for demanded native types only.
- **An application** exports only `main`. Everything about its start is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** has no launcher. For each selected export the manifest lists the public name, generated module and symbol, and whether the call can fail or returns a task. Import that symbol from that module. Parts [2](02-values.md) and [3](03-loans-and-releases.md#3-which-form-a-loan-gets) give the value and loan conventions.
- Use the selected module key for output paths and the original source site for diagnostics. Omit the target suffix.
- [Part 6](06-libraries.md#7-links-and-calls) defines links and conversions.

The codes are in [section 5 of the HLD](../HLD.md#5-limits-and-refusals).

### Source attributes

Read shared part 24, Selection (Names and attributes).
Take the selected subject kind, original declaration and member or parameter position before erasure. A sorted structural field position is for access only. A foreign marker without a Mojo interpretation gets a refusal with marker, target and source site. Check placement after naming and before output. An attribute cannot add a call or hidden input.

- Use the inline marker of the routine for `@always_inline`. Apply a source hint to each closed function or method, including a device copy. On a suspended function the callable entry receives it.
- For `cname`, require a single emitted host function with a free symbol. Reserve `main`. Use a scalar C signature with no receiver, loans, hidden inputs, task, sequence or error. A void result is also valid. Write `@export("name")` and `abi(.c)` together. Never export a device copy.
- Use `@align(n)` on a class. Check every placement and stride, including fields, arrays and native arms. Walk the inline Mojo field layouts. If an arm exceeds word alignment, use the typed storage of part 2. A structural record alias alone has no distinct layout to align. Refuse an unsatisfied native placement at the selected request.
- Use `@deprecated` on a routine, constructor or class. Keep deprecation of fields and parameters as comments at their declarations. A record alias and its named fields get source-located comments in the original module, since sharing a structural type must not deprecate other aliases. Deprecation alone never refuses a program.

Keep these data on typed items and routines. The printer quotes all
messages and symbols, including text in a single-line comment. Check
text and native compilation, alignment and symbol visibility, comments
and marker-site refusals with the command tests.

## 9. Files of a build

The shared tests use the same runtime files as this output. Their adapter links a pending operation of the fixture as it would link a native function of a package. A joined build changes module paths to keep the outputs separate. [Part 8](08-tests.md#3-shared-cases) describes the checks.

    Program → select → Supply → layout → storage and names
            → emission → launcher and manifest

Complete planning for the selection before printing. A refusal leaves no files.

    out/mojo/
      .tsonic                         the marker of the shared command
      start.mojo                      application entry and exit, absent for a library
      manifest.json                   versions, files, exports and package identities
      tsonic_types.mojo               shared structs or stepped releases, when needed
      tsonic_frames.mojo              frame dispatch or native callback addresses, when needed
      tsonic_program/<package>/<path>.mojo     one file per emitted module
      tsonic_runtime/<file>.mojo      the whole runtime package
      tsonic_native/<package>         a link to the folder with the native files of that package

- **`start.mojo`** is not part of a package. If it were, Mojo would have the module twice (P7).
- **`tsonic_types.mojo`.** A closed record or union is one type in the whole program, so it has one struct in a place that every module can import. It imports the classes that it contains from their modules. Mojo allows modules that import each other in a circle, also for types that refer to each other (P7). Emit function descriptors only for the native uses in [lowering §4](../lowering.md#4-fixed-functions-4).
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
