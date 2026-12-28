---
title: "Compiler errors"
description: "Find a code in the tables and check the marked place in the source. Start with the first error because later ones can follow from it."
spec: ["LANGUAGE.md", "lld/11-interface.md", "lld/21-command.md"]
---

## Read the first error

A price in cents can exceed the maximum of `uint8`.

```ts {file="price.ts" refused="NUM01"}
export function price(): uint8 { return 350; }
```

```errors
export function price(): uint8 { return 350; }
                                        ^ NUM01 expected uint8 found Integer The numeric literal does not fit the required type.
```

Choose a wider [number type](../basics/numbers.md).

```ts {file="price.ts" call="price()" gives="350"}
export function price(): uint32 { return 350; }
```

See [reading compiler errors](../start/diagnostics.md) for a report with several locations. The command also reports [limits](limits.md) and [target errors](#target-errors) separately.

## Project inputs

| Code | What to check |
| --- | --- |
| `IN01` | Choose a root and supply the required project inputs and limits. |
| `IN02` | Give each budget a whole number between zero and 4,294,967,295. |
| `IN03` | Check the package, module and source fields of the input. |
| `IN04` | Give each source in a package a distinct module name. |
| `IN05` | Save the source as UTF-8. |
| `IN06` | Add the file named by the application or library root. |
| `IN07` | List a library root only once. |
| `IN08` | Make the module mapping point at the intended package and file. |
| `IN10` | Supply a consistent [library description](../modules/external.md) before the compiler needs it. |

## Source text and regular expressions

| Code | What to check |
| --- | --- |
| `SYN01` | End the open comment with `*/`. |
| `SYN02` | Check the marked character and the token just before it. |
| `SYN03` | Supply the expected punctuation, name or other syntax shown in the message. |
| `SYN04` | Write the implementation of the function. |
| `SYN05` | Replace the reserved word with an available name. |
| `SYN06` | Use a [supported form](../start/restrictions.md) at this point. |
| `SYN07` | Check the Unicode number and whether that character can stand here in a name. |
| `SYN08` | Check the base, digits and separators of the [number](../basics/numbers.md). |
| `SYN09` | Close the quotes on this line or continue with a backslash. |
| `SYN10` | Complete the [escape](../basics/strings.md) and check the character number. |
| `SYN11` | Remove the unexpected backslash or write two to keep one. |
| `SYN12` | Start the result beside `return`. For an empty return, end it with a semicolon. |
| `SYN14` | Use `null` for absence and choose a different identifier for a binding. |
| `SYN13` | Finish the regular expression before the line break. |
| `REG01` | Check the groups, ranges and repetitions of the [pattern](../basics/regular-expressions.md). |
| `REG02` | Choose from `i`, `m` and `s`. Leave out repeats and any other flags. |

## Names and modules

| Code | What to check |
| --- | --- |
| `BIND01` | Declare a name once per scope. Assign to each destination once per assignment. |
| `BIND02` | Declare or import the missing type. |
| `BIND03` | Break the [alias cycle](../types/aliases.md) with a class where appropriate. |
| `BIND04` | Check spelling and import the missing value. |
| `BIND05` | Put a [decorator](names.md) on a declaration it can describe. |
| `LINK01` | Check the import path against the package contents. |
| `LINK02` | Remove the ambiguity between sources for the same module. |
| `LINK03` | Export the requested name or import the name actually offered. |
| `LINK04` | Trace the chain of re-exports back to a declaration. |
| `LINK05` | Select a type for a type-only import. |
| `LINK06` | Remove `type` on the import of a value the program uses. |
| `LINK07` | Install the package and check its name and target. |
| `LINK08` | Match the common exports of the [target file](../modules/targets.md), including constants, in applications and libraries. |
| `LINK09` | Import a target-only module from a file for that target, including in an installed library. |
| `LINK10` | Choose a supported library operation and signature. |
| `LINK11` | Re-export the selected names of the target module explicitly. |
| `ENTRY01` | Export `main` from the file selected in the [program settings](../modules/programs.md). |
| `ENTRY02` | Return `void` or `Task<void>` from `main`. |
| `ENTRY03` | Read arguments inside `main` instead of declaring parameters. |
| `ENTRY04` | Keep one implementation of `main` without overloads. |
| `ENTRY05` | Put generic work in a helper called by `main`. |

## Types and generic arguments

| Code | What to check |
| --- | --- |
| `SIG01` | Use `void` only where an absent result makes sense. |
| `SIG02` | Replace `void` in a union with a value type such as `null`. |
| `SIG03` | Count the required type arguments, including any defaults that apply. |
| `SIG04` | Apply arguments to a generic type or [type constructor](../generics/type-constructors.md). |
| `SIG05` | Use a type that can be stored here. |
| `SIG06` | Break the chain of inline values, for example with a list of children. |
| `SIG07` | Check the type of `this`, its access and its place as the first input. |
| `SIG08` | Put the [access convention](../ownership/ownership.md) on an eligible input or result. |
| `SIG09` | Use the enclosing type's name where `this` cannot denote that type. |
| `SIG10` | Reserve `_` for a [type pattern](../types/patterns.md) that admits it. |
| `SIG11` | Use a borrow for a type whose size is unknown. |
| `SIG12` | Stop the repeated construction of larger type arguments. |
| `KIND01` | Choose the right kind of parameter and combine compatible requirements. |
| `KIND02` | Match the number and kinds of parameters of the required type constructor. |
| `KIND03` | Supply a [static value](../generics/values.md) where a value is required. An integer can have any integer type if it fits. |
| `BOUND01` | Check each requirement in the parameter's [bound](../generics/bounds.md). |
| `IMPL01` | Provide the missing public instance method. |
| `IMPL02` | Match the interface method's parameter, receiver and result contracts. |
| `OP01` | Name an available [operator](../types/operators.md) in square brackets. |
| `OP02` | Check that the operator is public and static. |
| `OP03` | Match the operands and result of the declared operator. |

## Functions and calls

| Code | What to check |
| --- | --- |
| `BODY01` | Return a value or end control on every reachable path. |
| `BODY02` | Match the declared type of the variable, input or result. |
| `BODY03` | Use compatible operand types. Convert numbers explicitly. |
| `BODY04` | [Move or copy](../ownership/copying.md) a value that needs an independent owner. |
| `BODY05` | Call a function, construct an object or select a name from the module. |
| `RESULT01` | State the result type explicitly for the reason in the message. |
| `RESULT02` | Make the paths agree on whether the function returns a value. |
| `CALL01` | Call a function or method. Check for a local variable hiding the function. |
| `CALL02` | Count the arguments or the elements of the fixed array. |
| `CALL03` | Compare the argument with the parameter at the marked position. |
| `CALL04` | Use a more specific argument to select one [overload](../functions/selection.md). |
| `CALL05` | Use `new` with a type that supplies a constructor. |
| `CALL06` | State the missing type arguments or reconcile the types inferred from the inputs. |
| `ARROW01` | Write the expected function type, including its parameter and result types. |
| `ARROW02` | Check how long the [captured value](../ownership/closures.md) lives and who may change it. |

## Numbers, text and collections

| Code | What to check |
| --- | --- |
| `NUM01` | Check the literal's range and whether it has a decimal point or exponent. |
| `NUM02` | Give the number an explicit type to choose between candidates. |
| `NUM03` | Put `checked` around an integer operation or conversion it can check. |
| `NUM04` | Use a shift count from zero through one less than the operand width. |
| `INDEX01` | Use a position below the number of elements. |
| `INDEX02` | Use `uint32` or an [Index](../collections/indexes.md) matching this exact array size. |
| `TEXT01` | Use one Unicode scalar and make sure it fits in the requested unit. |
| `TEXT02` | Write `char("A").code` for a literal or read the character at a position. |
| `MAP01` | Choose keys of integer, boolean or string type. |
| `MAP02` | Read `.key` or `.value` on the map entry. |
| `RECORD01` | Add the missing field or remove the unexpected one. |
| `RECORD02` | Match one record in the union. A type on a field can settle a tie. |
| `PATTERN01` | Match the [parts](../functions/destructuring.md) by field name or element position. |
| `PATTERN02` | Omit the unused default or rest. A module pattern needs a binding. |
| `PATTERN03` | Keep the value intact and read the required part separately. |
| `PATTERN04` | Bind both halves at the call to [split](../collections/split.md), omitting one name if needed. |

## Conditions and loops

| Code | What to check |
| --- | --- |
| `ASSIGN01` | Give a direct assignment when the destination can never be null. |
| `SHAPE01` | Use `has` only if the fields distinguish alternatives. |
| `SHAPE02` | Give `has` a record type. Use `is` for another type test. |
| `SWITCH01` | Cover the remaining type with a case or a default. |
| `SWITCH02` | Remove an impossible case or place it before the broader case. |
| `SWITCH03` | End the case without `break`. Name the loop if the jump leaves a loop. |
| `SWITCH04` | Store a computed value in a variable before switching on its type or fields. |
| `SWITCH05` | Choose a supported pattern or constant. Put other conditions in `if`. |
| `LOOP01` | Move the jump inside a loop of the same function. |
| `LOOP02` | Keep the operation and its types consistent between iterations. |
| `LOOP03` | Choose an [iterable collection](../functions/for-of.md) or the right kind of sequence. |
| `LOOP04` | Attach the label to one enclosing loop. |

## Compile-time work

| Code | What to check |
| --- | --- |
| `ATTR01` | Place the [attribute](../compile-time/attributes.md) immediately before a declaration that accepts it. |
| `ATTR02` | Check the marker, destination, member or parameter name and earlier requests for the same subject. |
| `ATTR03` | Use constant arguments that select one signature and a unique name for each C symbol. |
| `CONST01` | State a type so that inferring it no longer depends on itself. |
| `CONST02` | Break the dependency between unfinished constant values. |
| `CONST03` | Use a calculation and result the compiler can [evaluate](../compile-time/comptime.md). |
| `CONST04` | Check the reported failure in the required calculation. |
| `AST01` | Inspect the type or expression during compilation. |
| `AST02` | Choose a type supported by [type inspection](../compile-time/ast.md). |
| `AST03` | Write a single-expression arrow directly at the call. |
| `AST04` | Keep the arrow within the supported [expressions](../compile-time/expressions.md). |
| `AST05` | Put the `ast` parameter on a declaration that supports it. |
| `AST06` | Reduce the number of types reached while inspecting the class. |
| `CODE01` | Give [code](../compile-time/code.md) a function type and one description at the call. |
| `CODE02` | Supply one ordinary arrow in the text. |
| `CODE03` | Leave the generated function for the running program to call. |
| `CODE04` | Use a form allowed in a generated arrow. |
| `CODE05` | Match the names in the text with the types supplied to `code`. |
| `CODE06` | Refer to names that the package already requests in its source. |
| `CODE07` | Match the arrow's inputs and result to the requested function type. |

## Fields, variables and ownership

| Code | What to check |
| --- | --- |
| `FIELD01` | Set every field on all successful paths through the constructor. |
| `FIELD02` | Use a public member or call the private one from its class. |
| `FIELD03` | Finish initialising the object before passing it on. |
| `FIELD04` | Check the spelling and the type on the left of the dot. |
| `FIELD05` | Assign a value to this field before reading it. |
| `FIELD06` | Check for a read-only field or parent, a constant or a read-only input. |
| `FIELD07` | Use a separate function to choose between objects. |
| `LOCAL01` | Check where the value was [assigned or moved](../start/diagnostics.md). |
| `LOCAL02` | Use `let` for a name that needs another value later. |
| `LOCAL03` | Use an expression that produces a value for this declaration. |
| `ACCESS01` | Use `let` or `mut<T>` and a path that permits changes. |
| `ACCESS02` | Match the exact type of the storage passed for writing. |
| `ACCESS03` | Finish the first access before changing or moving the same value. |
| `CAP01` | Check which [capabilities](../generics/capabilities.md) this declaration can claim. |
| `CAP02` | Remove a claim that the declaration cannot fulfil. |
| `CAP03` | Check that each stored field has the required capability. |
| `CAP04` | Lend or move the value if it cannot be copied. |
| `MOVE01` | Move from a value you own. |
| `MOVE02` | Put back the missing part before using or cleaning up the whole value. |
| `ORIGIN01` | Identify which input backs the [borrowed result](../ownership/origins.md). |
| `ORIGIN02` | Return access only to storage that lives long enough and matches the declared origin. |
| `LOAN01` | Check what this borrow allows and what may be lent here. |
| `LOAN02` | Wait until the last use of the borrow before making a conflicting access. |

## Libraries and native calls

| Code | What to check |
| --- | --- |
| `EXTERNAL01` | Supply a [description](../modules/external.md) for the bodyless function. |
| `EXTERNAL02` | Match the declared type and fill in all required parts of the description. |
| `EXTERNAL03` | Supply a permitted value from the list without calling a function. |
| `UNSAFE01` | Mark the [unsafe call](../modules/unsafe.md) at its use. |
| `UNSAFE02` | Wrap the eligible operation itself. |
| `UNSAFE03` | Correct the argument that violates the operation's requirements. |
| `UNKNOWN01` | Pass a scalar, null or a shareable library handle to [Unknown](../modules/unknown.md). |

## Kernels

The kernel checks apply to the [whole call path](../gpu/kernels.md), including on a host with no device.

| Code | What to check |
| --- | --- |
| `KERNEL01` | Capture only device values. Keep loans, text, growable collections and owners with cleanup on the host. |
| `KERNEL02` | Move a host operation out of the kernel or use a function with a device implementation. |
| `KERNEL03` | Pass a named function or arrow whose identity is known at the call. |
| `KERNEL04` | Make the whole group reach the [same barrier](../gpu/groups.md#reach-the-same-barrier), including through helpers and loops. |
| `KERNEL05` | Avoid changing read-only storage. For an in-place update use [cells](../gpu/buffers.md#choose-an-access-mode) for every access. |
| `KERNEL06` | Give the device feature or error message as constant text. |

## Cleanup and concurrency

| Code | What to check |
| --- | --- |
| `RESOURCE01` | Match the resource's type, the value it holds and its constructor arguments. |
| `LOCK01` | Bind the guard with [using](../concurrency/locks.md) so the scope releases it. |
| `LOCK02` | Use the guard you hold or wait until its scope ends. |
| `DROP01` | Check the signature and writable receiver of the [cleanup method](../errors/cleanup.md). |
| `DROP02` | Let the compiler call the cleanup method when ownership ends. |
| `DROP03` | Keep the receiver intact and handle every error within the cleanup method. |
| `FINISH01` | Check the signature and consuming receiver of the [finish method](../errors/finish.md). |
| `FINISH02` | Finish or transfer the value on each exit, including failure and cancellation. |
| `FINISH03` | Consume the receiver as required by the finish method. |
| `CLOSE01` | Complete cleanup without suspending while closing the sequence. |
| `SUSPEND01` | Check the inputs and result of the async function or sequence. |
| `SUSPEND02` | Use `await` and `yield` only in functions that support them. |
| `SUSPEND03` | End the borrow or release the lock before waiting. |
| `SEND01` | Transfer only a value whose contents and cleanup can cross threads. |

## Target errors

For the platform rules and examples, see
[JavaScript](../javascript/limits.md), [Mojo](../mojo/limits.md),
[C#](../csharp/limits.md) and [Rust](../rust/limits.md).
An internal error indicates a compiler failure. Include the source,
command and compiler version in the report.

| Code | What to check |
| --- | --- |
| `JS_ASYNC01` | Await the task, hand it to another owner or start background work. |
| `JS_ASYNC02` | Put a value that a promise would unwrap into a record before returning or yielding it. |
| `JS_ASYNC03` | Start the async sequence or transfer it to an owner that will. |
| `JS_ATTR` | Move a native symbol or imported attribute to a file for a target that supports it. |
| `JS_EXPORT` | Choose distinct export names and union members a JavaScript caller can distinguish. |
| `JS_PROVIDER` | Check the native module path and the names it exports. |
| `JS_LIMIT` | Check the reported limit and reduce the nesting of the selected types or statements. |
| `JS_INTERNAL` | Report the compiler failure and the JavaScript generation step. |
| `MOJO_VERSION` | Check the Mojo version in the project’s Pixi environment. |
| `MOJO_DEPENDENCY` | Install the named native library in that environment. |
| `MOJO_LINK` | Match the native signature, effects, conversions and type bounds. |
| `MOJO_ATTRIBUTE` | Check the type’s layout or the [C entry point](../mojo/limits.md#use-native-attributes). |
| `MOJO_EXPORT` | Check the selected module, function and [Mojo signature](../mojo/limits.md#use-a-public-type). |
| `CSHARP_PROJECT` | Check the SDK project and restore output. For a missing or invalid pattern reader, reinstall the C# compiler. |
| `CSHARP_VERSION` | Check the SDK, target framework and reference pack [selected for the project](../csharp/build.md). |
| `CSHARP_METADATA` | Check that the referenced assemblies exist and can be read. |
| `CSHARP_LINK` | Supply the matching native implementation, namespace and project reference. |
| `CSHARP_EXPORT` | Check for a public name collision. Adapt the [first unsupported parameter or result](../csharp/limits.md#change-an-unsupported-signature). |
| `CSHARP_ATTRIBUTE` | Check the [C signature](../csharp/limits.md#export-a-c-symbol) for `cname` or the [CLR declaration](../csharp/limits.md#give-metadata-a-distinct-owner) that receives the attribute. |
| `CSHARP_INTERNAL` | Report a C# backend failure with the command, version, source and any reported offset. |
| `RUST_VERSION` | Check the edition, minimum Rust version, runtime crate and documentation format. |
| `RUST_LINK` | Check the Cargo entry, features, lockfile, type bounds and [native signature](../rust/limits.md#adapt-a-native-signature). |
| `RUST_ATTRIBUTE` | Check the marker, its placement, alignment and any C calling convention. |
| `RUST_EXPORT` | Select concrete functions once per module and check their [public types](../rust/limits.md#use-a-public-type). |
| `RUST_INTERNAL` | Report the Rust compiler failure with the module and offset if available. |
