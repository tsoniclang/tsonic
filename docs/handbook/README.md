# Handbook

The handbook explains every part of the language, and what the language leaves out. The first two chapters are for people who know TypeScript. After them, the chapters can be read in order or on their own.

Samples with a result are compiled and run. For examples of errors, the messages shown come from the compiler. Some samples show just a declaration or a file that belongs to a package. The website hides the declarations above `// ---` in a sample.

## Table of Contents

### Start

- [Tsonic for TypeScript programmers](start/from-typescript.md)
- [Installing and running](start/install.md)
- [Everything Tsonic leaves out](start/restrictions.md)

### Basics

- [Modules and programs](basics/modules.md)
- [Variables](basics/variables.md), also several names from one value
- [Numbers](basics/numbers.md)
- [Strings and booleans](basics/text.md)
- [Regular expressions](basics/regular-expressions.md)
- [null and undefined](basics/absence.md)
- [Functions](basics/functions.md)
- [Control flow](basics/control.md)
- [Classes](basics/classes.md)

### Types

- [Objects without a class](types/records.md)
- [Unions and narrowing](types/unions.md)
- [Type patterns](types/patterns.md)
- [Interfaces](types/interfaces.md)
- [Generics](types/generics.md)
- [Higher-kinded types](types/type-constructors.md)
- [Overloads](types/overloads.md)
- [Operators](types/operators.md)

### Compile time

- [Running code in the compiler](compile-time/comptime.md)
- [Values as type parameters](compile-time/static.md)
- [Reading types and expressions in the compiler](compile-time/ast.md)
- [Functions from a text](compile-time/code.md)

### Collections

- [Fixed arrays and checked indexes](collections/arrays.md)
- [Lists](collections/lists.md)
- [Parts of arrays and lists](collections/slices.md)
- [Maps and sets](collections/maps.md)

### Ownership

- [Owning, reading and changing](ownership/ownership.md)
- [Copying and identity](ownership/copying.md)
- [Returning a place](ownership/places.md)
- [Origins](ownership/origins.md)
- [Storing a borrow](ownership/views.md)
- [Moving part of a value](ownership/partial.md)
- [Closures](ownership/closures.md)

### Failure

- [Errors](failure/errors-in-programs.md)
- [Cleanup](failure/cleanup.md)
- [Values that must be finished](failure/finish.md)

### Concurrency

- [Async functions](concurrency/async.md)
- [Sequences](concurrency/sequences.md)
- [Threads](concurrency/threads.md)
- [Atomic and Mutex](concurrency/locks.md)
- [Shared and Weak](concurrency/shared.md)

### Outside code

- [Libraries and packages](libraries/packages.md)
- [External functions and unsafe](libraries/external.md)
- [Calling Tsonic from JavaScript](libraries/embedding.md)

### Reference

- [List of types](reference/types.md)
- [Names of the language](reference/library.md)
- [Compiler errors](reference/errors.md)
- [Targets](reference/targets.md)
