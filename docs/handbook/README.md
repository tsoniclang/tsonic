# Handbook

Start with a small program and work through the groups in order, or choose a chapter for the feature you need. For a first application, install the command and choose a backend. The target chapters describe each toolchain, its libraries and its limits.

## Table of Contents

### Getting started

- [Overview](start/overview.md)
- [Install Tsonic and run a program](start/install.md)
- [TypeScript editors](start/editor.md)
- [Read a compiler error](start/diagnostics.md)
- [Tsonic for TypeScript programmers](start/from-typescript.md)
- [For people who know Rust](start/from-rust.md)
- [Forms left out and what to write instead](start/restrictions.md)

### Basics

- [Variables and constants](basics/variables.md)
- [Scope and later assignment](basics/scope.md)
- [Number types and literals](basics/numbers.md)
- [Arithmetic, overflow and division](basics/arithmetic.md)
- [Convert between number types](basics/conversions.md)
- [Bits and shifts](basics/bits.md)
- [Booleans and comparisons](basics/comparisons.md)
- [Strings and templates](basics/strings.md)
- [Characters and positions](basics/characters.md)
- [Search, slice and change text](basics/string-operations.md)
- [Regular expressions](basics/regular-expressions.md)
- [Replace and split with patterns](basics/replacement.md)
- [Missing values](basics/absence.md)
- [Comments, semicolons and names](basics/names.md)

### Functions and control flow

- [Functions and results](functions/functions.md)
- [Recursion and mutual recursion](functions/recursion.md)
- [Remaining arguments](functions/rest.md)
- [Arrow functions and function types](functions/arrows.md)
- [Functions as arguments](functions/callbacks.md)
- [Overloads](functions/overloads.md)
- [How an overload is chosen](functions/selection.md)
- [Conditions](functions/conditions.md)
- [Choosing a case with switch](functions/switch.md)
- [While, do and for loops](functions/loops.md)
- [Break, continue and loop labels](functions/labels.md)
- [Looping over values](functions/for-of.md)
- [Destructuring](functions/destructuring.md)
- [Assignment and evaluation order](functions/assignment.md)

### Data types

- [Type aliases](types/aliases.md)
- [Records](types/records.md)
- [New records from existing fields](types/spread.md)
- [Unions and narrowing](types/unions.md)
- [Type patterns and public fields](types/patterns.md)
- [Records and classes in one union](types/mixed-unions.md)
- [Classes and constructors](types/classes.md)
- [Several constructors](types/constructors.md)
- [Methods and static functions](types/methods.md)
- [Several methods with one name](types/method-overloads.md)
- [Private members, read-only fields and class constants](types/members.md)
- [Interfaces](types/interfaces.md)
- [Interface values](types/interface-values.md)
- [Generic interfaces](types/generic-interfaces.md)
- [Operators of a class](types/operators.md)

### Collections

- [Fixed arrays](collections/arrays.md)
- [Checked indexes](collections/indexes.md)
- [One access without a bounds check](collections/unchecked.md)
- [Arrays of arrays](collections/rows.md)
- [Lists](collections/lists.md)
- [Insert, remove and take elements](collections/editing.md)
- [Make a list from other collections](collections/spread.md)
- [Map, filter, reduce and sort](collections/algorithms.md)
- [Slices](collections/slices.md)
- [Vectors on the CPU](collections/simd.md)
- [Unfilled lists and arrays](collections/unfilled.md)
- [Split a slice](collections/split.md)
- [Maps](collections/maps.md)
- [Sets](collections/sets.md)
- [Collections of your own](collections/indexed.md)
- [A loop over a class of your own](collections/cursors.md)
- [Blocks and cells](collections/blocks.md)
- [Walk a tree](collections/trees.md)

### Generics

- [Generic functions](generics/functions.md)
- [Generic classes](generics/classes.md)
- [Bounds on type parameters](generics/bounds.md)
- [Bounds of numeric types](generics/numbers.md)
- [Conditions and alternatives](generics/conditions.md)
- [Public fields as a bound](generics/fields.md)
- [Capabilities as bounds](generics/capabilities.md)
- [Requirements without an object](generics/static-requirements.md)
- [Inference and default types](generics/inference.md)
- [Finding types from results and claims](generics/claims.md)
- [Values as type parameters](generics/values.md)
- [Checking arguments with where](generics/where.md)
- [Type constructors](generics/type-constructors.md)
- [Bounds for type constructors](generics/constructor-bounds.md)
- [Types that depend on a condition](generics/conditional-types.md)

### Ownership

- [Values, copies and identity](ownership/values.md)
- [Reading, changing and taking](ownership/ownership.md)
- [One change at a time](ownership/places.md)
- [Replacing and swapping](ownership/replace.md)
- [Copies and copy permissions](ownership/copying.md)
- [Classes with identity](ownership/reference.md)
- [Returning a borrow](ownership/returns.md)
- [Naming the source of a borrow](ownership/origins.md)
- [Storing a borrow](ownership/views.md)
- [Moving one field](ownership/partial.md)
- [What an arrow holds](ownership/closures.md)
- [Arrows that own their captures](ownership/move-closures.md)
- [Storing and returning functions](ownership/retention.md)
- [TypeScript habits and their Tsonic form](ownership/typescript.md)

### Errors and cleanup

- [Throwing and catching](errors/throwing.md)
- [Operations that can throw](errors/fallible.md)
- [Doing work on every exit](errors/finally.md)
- [Returning an expected failure](errors/results.md)
- [Automatic cleanup with @drop](errors/cleanup.md)
- [The order of release](errors/release-order.md)
- [Values that must be finished](errors/finish.md)
- [Fields and containers that must be finished](errors/finish-storage.md)

### Async and threads

- [Async functions and tasks](concurrency/async.md)
- [Programs that wait](concurrency/waiting.md)
- [Starting several tasks](concurrency/tasks.md)
- [Borrows and await](concurrency/borrows.md)
- [Async methods and arrows](concurrency/methods.md)
- [Producing a sequence](concurrency/sequences.md)
- [Waiting for a sequence](concurrency/async-sequences.md)
- [Threads and data races](concurrency/threads.md)
- [Channels and scoped threads](concurrency/channels.md)
- [Reading and writing an atomic value](concurrency/atomic.md)
- [Mutex guards and condition variables](concurrency/locks.md)
- [Sharing ownership](concurrency/shared.md)
- [Weak handles and cycles](concurrency/weak.md)

### Compile time

- [Constants](compile-time/constants.md)
- [Running a calculation in the compiler](compile-time/comptime.md)
- [Inputs known at compile time](compile-time/static.md)
- [Reading types with ast](compile-time/ast.md)
- [Classes and records as data](compile-time/fields.md)
- [Reading expressions](compile-time/expressions.md)
- [Functions from text](compile-time/code.md)
- [Generating a function for a type](compile-time/generation.md)
- [Attributes](compile-time/attributes.md)

### Modules and packages

- [Files, imports and exports](modules/imports.md)
- [Passing names on](modules/reexports.md)
- [Programs and libraries](modules/programs.md)
- [Project settings](modules/settings.md)
- [Using an installed package](modules/packages.md)
- [Automatic imports and slash literals](modules/package-settings.md)
- [Writing a source library](modules/writing-libraries.md)
- [Binding a platform operation](modules/platform-bindings.md)
- [Declaring an outside function](modules/external.md)
- [Choosing a native form](modules/native-forms.md)
- [Writing a native file](modules/native-files.md)
- [Classes from outside the program](modules/external-classes.md)
- [Checking a condition before an unsafe call](modules/unsafe.md)
- [Values with an unknown type](modules/unknown.md)
- [A file for one target](modules/targets.md)

### Libraries

- [Modules of the libraries](libraries/modules.md)
- [Files and paths](libraries/files.md)
- [Processes and the console](libraries/process.md)
- [A local HTTP server](libraries/http.md)
- [Dates, URLs and timers](libraries/globals.md)
- [Reading and writing JSON](libraries/json.md)

### Command line

- [Starting a package with new](command-line/new.md)
- [Checking a package](command-line/check.md)
- [Building and running a program](command-line/build.md)
- [Reading a compiler limit report](command-line/limits.md)

### JavaScript

- [Install and build](javascript/build.md)
- [Libraries and native files](javascript/libraries.md)
- [Export a function](javascript/first-library.md)
- [Call from the host](javascript/embedding.md)
- [Platform behaviour and refusals](javascript/limits.md)

### Mojo

- [Install and build](mojo/build.md)
- [Libraries and native files](mojo/libraries.md)
- [Pointers and allocators](mojo/pointers.md)
- [Export a function](mojo/first-library.md)
- [Call from the host](mojo/embedding.md)
- [Platform behaviour and refusals](mojo/limits.md)

### C#

- [Install and build](csharp/build.md)
- [Libraries and native files](csharp/libraries.md)
- [Write native files](csharp/native-files.md)
- [Raw pointers and allocation](csharp/pointers.md)
- [Export a function](csharp/first-library.md)
- [Call from the host](csharp/embedding.md)
- [Platform behaviour and refusals](csharp/limits.md)

### Rust

- [Install and build](rust/build.md)
- [Libraries and native files](rust/libraries.md)
- [Write native files](rust/native-files.md)
- [Raw pointers and allocation](rust/pointers.md)
- [Export a function](rust/first-library.md)
- [Call from the host](rust/embedding.md)
- [Platform behaviour and refusals](rust/limits.md)

### GPU programming

- [Run a first kernel](gpu/first.md)
- [Functions and captures](gpu/kernels.md)
- [Buffers and memory access](gpu/buffers.md)
- [Grids, groups and waves](gpu/groups.md)
- [Plain values, vectors and numbers](gpu/values.md)
- [Features and errors](gpu/errors.md)
- [Queues and several devices](gpu/queues.md)
- [Parallel algorithms](gpu/algorithms.md)
- [A layer of a language model](gpu/layer.md)

### Worked projects

- [Count words in files](projects/word-count.md)
- [A calculator with a parser](projects/calculator.md)
- [A cache with a fixed size](projects/cache.md)
- [Read an application configuration](projects/configuration.md)
- [Multiply matrices with checked sizes](projects/matrix.md)
- [A web server that counts lines](projects/server.md)
- [Build a query from an arrow function](projects/query.md)

### Reference

- [List of types](reference/types.md)
- [Language and library names](reference/names.md)
- [Operators and precedence](reference/operators.md)
- [Syntax](reference/syntax.md)
- [Members of strings and collections](reference/members.md)
- [Compiler errors](reference/errors.md)
- [Limits on programs and compilation](reference/limits.md)
- [Compilation targets](reference/targets.md)
- [Parameters and borrows in the generated code](reference/generated-code.md)
