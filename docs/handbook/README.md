# Handbook

The handbook explains every part of the language, and what the language leaves out. The first two chapters are for people who know TypeScript. After them, the chapters can be read in order or on their own.

The samples are complete programs. Those with a result are compiled and run, and the error messages below the others are those of the compiler. Lines above `// ---` in a sample are declarations that it needs; the website does not show them.

## Table of Contents

### Start

- [Tsonic for TypeScript programmers](from-typescript.md)
- [Installing and running](install.md)
- [Everything Tsonic leaves out](restrictions.md)

### Basics

- [Modules and programs](modules.md)
- [Variables](variables.md), also several names from one value
- [Numbers](numbers.md)
- [Strings and booleans](text.md)
- [Regular expressions](regular-expressions.md)
- [null and undefined](absence.md)
- [Functions](functions.md)
- [Control flow](control.md)
- [Classes](classes.md)

### Types

- [Objects without a class](records.md)
- [Unions and narrowing](unions.md)
- [Type patterns](patterns.md)
- [Interfaces](interfaces.md)
- [Generics](generics.md)
- [Higher-kinded types](hkt.md)
- [Overloads](overloads.md)
- [Operators](operators.md)

### Compile time

- [Running code in the compiler](comptime.md)
- [Values as type parameters](static.md)
- [Reading types and expressions in the compiler](ast.md)
- [Functions from a text](code.md)
- [Fixed arrays and checked indexes](arrays.md)
- [Lists](lists.md)
- [Parts of arrays and lists](slices.md)
- [Maps and sets](maps.md)

### Ownership

- [Owning, reading and changing](ownership.md)
- [Copying and identity](copying.md)
- [Returning a place](places.md)
- [Origins](origins.md)
- [Storing a borrow](views.md)
- [Moving part of a value](partial.md)
- [Closures](closures.md)

### Resources

- [Cleanup](cleanup.md)
- [Values that must be finished](finish.md)
- [Errors](failure.md)
- [Shared and Weak](shared.md)
- [Atomic and Mutex](locks.md)
- [Threads](threads.md)

### Suspension

- [Async functions](async.md)
- [Sequences](sequences.md)

### Outside code

- [Libraries and packages](packages.md)
- [External functions and unsafe](external.md)
- [Calling Tsonic from JavaScript](embedding.md)

### Reference

- [List of types](types.md)
- [Names of the language](library.md)
- [Compiler errors](errors.md)
- [Targets](targets.md)
