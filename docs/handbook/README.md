# Handbook

Start with a small program and work through the groups in order, or choose a chapter for the feature you need. Each example shows the complete source. The checker runs the examples with results and compares each refusal with the compiler’s message.

## Table of Contents

### Getting started

- [Overview](start/overview.md)
- [Installing and running](start/install.md)
- [Tsonic for TypeScript programmers](start/from-typescript.md)
- [Everything Tsonic leaves out](start/restrictions.md)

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
- [Modules and programs](basics/modules.md)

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
- [Lists](collections/lists.md)
- [Parts of arrays and lists](collections/slices.md)
- [Maps and sets](collections/maps.md)

### Generics

- [Generic functions](generics/functions.md)
- [Generic classes](generics/classes.md)
- [Bounds on type parameters](generics/bounds.md)
- [Bounds of numeric types](generics/numbers.md)
- [Public fields as a bound](generics/fields.md)
- [Capabilities as bounds](generics/capabilities.md)
- [Inference and default types](generics/inference.md)
- [Finding types from results and claims](generics/claims.md)
- [Values as type parameters](generics/values.md)
- [Type constructors](generics/type-constructors.md)
- [Bounds for type constructors](generics/constructor-bounds.md)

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

### Async and threads

- [Async functions and tasks](concurrency/async.md)
- [Programs that wait](concurrency/waiting.md)
- [Starting several tasks](concurrency/tasks.md)
- [Borrows and await](concurrency/borrows.md)
- [Async methods and arrows](concurrency/methods.md)
- [Producing a sequence](concurrency/sequences.md)
- [Waiting for a sequence](concurrency/async-sequences.md)
- [Threads and data races](concurrency/threads.md)
- [Reading and writing an atomic value](concurrency/atomic.md)
- [Protecting a value with a mutex](concurrency/locks.md)
- [Sharing ownership](concurrency/shared.md)
- [Weak handles and cycles](concurrency/weak.md)

### Compile time

- [Running code in the compiler](compile-time/comptime.md)
- [Values as type parameters](compile-time/static.md)
- [Reading types and expressions in the compiler](compile-time/ast.md)
- [Functions from a text](compile-time/code.md)

### Libraries

- [Calling Tsonic from JavaScript](libraries/embedding.md)
- [External functions and unsafe](libraries/external.md)
- [Libraries and packages](libraries/packages.md)

### Reference

- [List of types](reference/types.md)
- [Names of the language](reference/library.md)
- [Compiler errors](reference/errors.md)
- [Targets](reference/targets.md)
