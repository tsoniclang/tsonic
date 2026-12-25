# Compiler errors

An error has the position of the code it is about, a code and one line of text. `related` lines point to other places that matter, such as the earlier `move` or the declaration of a parameter.

One mistake can cause several errors. Start with the first. `LOCAL01` in particular often follows from another error in the line that declares the variable.

## Input

The files and options given to the compiler.

| Code | Meaning |
| --- | --- |
| `IN01` | The project has an invalid root, input list or limit configuration. |
| `IN02` | A project budget must be an unsigned 32-bit integer. |
| `IN03` | A source input has a missing or invalid field. |
| `IN04` | Two inputs have the same package and module key. |
| `IN05` | The source bytes are not valid UTF-8. |
| `IN06` | The requested root has no matching source input. |
| `IN07` | A library root was supplied more than once. |
| `IN08` | Check the module mapping, its package and its destination. |
| `IN10` | This was added after its time, or the description of a library or native file contradicts itself or the file. |

## Syntax

See [everything Tsonic leaves out](../start/restrictions.md).

| Code | Meaning |
| --- | --- |
| `SYN01` | Close the block comment with */. |
| `SYN02` | This character cannot start a token here. |
| `SYN03` | The next token does not match the required syntax. |
| `SYN04` | Provide a body for this function. |
| `SYN05` | Choose a binding name that is not reserved. |
| `SYN06` | This is not part of the language here. |
| `SYN07` | Check the Unicode escape and its position in the identifier. |
| `SYN08` | Check the digits and separators in this numeric literal. |
| `SYN09` | Close the string literal. Only a template can go over the end of a line. |
| `SYN10` | Use a valid escape sequence in this string. |
| `SYN11` | Unknown string escape. Use the character directly or double the backslash. |
| `SYN12` | Start the return value on the same line as return, or write return; for a bare return. |
| `SYN13` | Write the closing `/` of the pattern on the same line. |
| `REG01` | The reason says what is wrong with the pattern. |
| `REG02` | Use only the flags `i`, `m` and `s`, each once. `u` is always on. |

Version 0.2.0 does not have `SYN11` and `SYN12` yet. It accepts an unknown escape such as `"\d"`, and reports a value below `return` as `BODY02`.

## Names and modules

See [modules and programs](../basics/modules.md).

| Code | Meaning |
| --- | --- |
| `BIND01` | This name is already declared in the same scope, or one assignment writes this place twice. |
| `BIND02` | No type with this name is visible here. |
| `BIND03` | Expanding this type alias leads back to its own definition. |
| `BIND04` | No value with this name is visible here. |
| `BIND05` | Check the decorator identity and where it is allowed. |
| `LINK01` | The module path does not resolve to an available source. |
| `LINK02` | More than one source matches this module path, or this name in the ambient modules. For a path, two [installed libraries](../basics/modules.md) have the name: remove one. For a name, import it from the module that you want. In `tsonic.json`: an ambient module cannot have a name of the language. |
| `LINK03` | The selected module does not export this name. |
| `LINK04` | Following this re-export leads back to the same binding. |
| `LINK05` | The requested type-only binding supplies only a value. |
| `LINK06` | Import the value before using it at runtime. |
| `LINK07` | No installed library and no library of the target has this name. The place can be an entry of `ambient` in `tsonic.json`. It is also reported for a module that [only its own package can import](../basics/modules.md#modules-that-only-the-package-can-import). |
| `LINK08` | A module with a file for this target has to offer what its file for all targets says. Change one of the two so that names, types and values agree. |
| `LINK09` | This module exists for one target only, and a module for all targets imports it. |
| `LINK10` | The library has this, but it cannot be used from Tsonic, or this call could mean a form of it that cannot be used. The message has the reason. |
| `LINK11` | `export *` stands before a module of the target, such as `"System.IO"`. The target describes only the names that a program asks for, so there is no list of all of them. Name them, as in `export { File } from "System.IO"`. |
| `ENTRY01` | Export a main function from the application root. |
| `ENTRY02` | The application entry must return `void` or `Task<void>`. |
| `ENTRY03` | The application entry cannot take parameters. |
| `ENTRY04` | The application needs a single unambiguous main function. |
| `ENTRY05` | The application entry cannot have type parameters. |

## Types and declarations

See [generics](../types/generics.md), [interfaces](../types/interfaces.md) and [operators](../types/operators.md).

| Code | Meaning |
| --- | --- |
| `SIG01` | This position needs a value type such as int32 or boolean. It cannot be void, even through a type argument. |
| `SIG02` | Each union arm must have a value type. |
| `SIG03` | Supply the number of type arguments required by this declaration. |
| `SIG04` | This type cannot be applied as a type constructor. |
| `SIG05` | This storage position requires a value type. |
| `SIG06` | This type contains a recursive path with no finite storage layout. |
| `SIG07` | Check the receiver type, access mode and position. |
| `SIG08` | This access convention is invalid in this position. |
| `SIG09` | The self type is unavailable in this context. |
| `SIG10` | Check the placement and expansion of the wildcard type. |
| `SIG11` | This type has no size, so it can only be lent. |
| `SIG12` | This type needs itself with a larger type argument each time, so it has no end. |
| `KIND01` | Use a valid generic parameter kind and compatible bounds. |
| `KIND02` | The type constructor does not match the required kind or arity. |
| `KIND03` | Supply a compile-time value of the required type. |
| `BOUND01` | The supplied type does not meet its declared bound. |
| `IMPL01` | An interface member has no matching public instance member. |
| `IMPL02` | The implementation signature does not match the interface requirement. |
| `OP01` | Use a recognized operator declaration and key. |
| `OP02` | Check the visibility and modifiers of the operator. |
| `OP03` | The operator signature does not match its operands or result. |

## Expressions and calls

See [functions](../basics/functions.md), [overloads](../types/overloads.md) and [numbers](../basics/numbers.md).

| Code | Meaning |
| --- | --- |
| `BODY01` | A reachable path ends without returning a value. |
| `BODY02` | The value does not have the type that this place asks for. |
| `BODY03` | An operand has an incompatible type for this operation. |
| `BODY04` | This place needs a value of its own, and a value of this type is not copied by itself. |
| `BODY05` | This name cannot be a value here. Call the function, write new for a class, or name what the module contains. |
| `CALL01` | This expression cannot be called. |
| `CALL02` | No signature accepts this number of arguments, or an array has another number of elements. |
| `CALL03` | The argument does not match its parameter. |
| `CALL04` | No single overload is a better match than all the others. |
| `CALL05` | This value cannot be used as a constructor. |
| `CALL06` | The type arguments cannot be worked out from this call, or two inputs contradict each other. |
| `NUM01` | The numeric literal does not fit the required type. |
| `NUM02` | More than one numeric type fits this literal equally well. |
| `NUM03` | This arithmetic scope has no applicable operation. |
| `NUM04` | The shift count is outside the operand width. |
| `INDEX01` | The index is outside the collection bounds. |
| `INDEX02` | Use an index type valid for this collection and length. |
| `LOOP01` | This jump has no enclosing loop in the current function. |
| `LOOP02` | Loop-dependent choices do not converge on a consistent operation. |
| `LOOP03` | Only an array, a list, a map, a set, a text, a sequence or a value with exactly one `Indexed<T>` can stand after `of`. After `for await` it is an `AsyncSequence`. |
| `LOOP04` | This label names no loop, or a second one. |
| `RECORD01` | The fields of a literal are not those of the expected record. The finding names the field that is missing or too much. |
| `RECORD02` | No member of the expected union fits the literal, or more than one does. If several fit, give a value its type, as in `{ n: int32(1) }`. |
| `PATTERN01` | The value has no such parts. Test a union first, use names for a record or a class and positions for an array or a list, and write as many names as there are values. |
| `PATTERN02` | This default is never used, no field is left for the rest, or the pattern of a module gives no name. Leave it out. |
| `PATTERN03` | This value cannot be taken apart, because its parts belong together or to something else. |
| `PATTERN04` | `split` makes two parts that need names at once: `const [head, tail] = list.split(at);`. One name can be left out. |
| `RESULT02` | Some ways through the function give a value and others end without one. Write the result, or give a value on every way. |
| `SHAPE01` | The answer of this `has` is known: no member of the value has these fields, or every member has them. |
| `SHAPE02` | `has` asks for the fields of a record type, as in `has<{ age: int32 }>(x)`. For another type use `is`. |
| `RESULT01` | The result of this function has to be written. The reason says why. |
| `ASSIGN01` | The place of a `??=` is never `null`, so the value would never be used. |
| `SWITCH01` | No case takes this type. Add one for it, or `default`. |
| `SWITCH02` | Nothing can reach this case, because the cases before it take everything that it asks for, or the value never has this type. |
| `SWITCH03` | A case ends by itself, so leave `break` out. To end a loop around the `switch`, give the loop a label and name it: `break rows;`. |
| `SWITCH04` | A case that tests a type, fields or `null` needs a variable, a field or an element with a known index behind `switch`. Store the value in a `const` first. |
| `SWITCH05` | A case is `is<T>`, `has<…>`, `null`, or a number or a text that the compiler knows: a literal, a constant, or a calculation with them. Use `if` for another test. |
| `TEXT01` | `.code` needs a text with exactly one character that is known here, as in `"a".code`. |
| `MAP01` | A key is a string, a boolean or an integer. |
| `MAP02` | Write `.key` or `.value` after the name of an entry. |

## Compile time

See [running code in the compiler](../compile-time/comptime.md).

| Code | Meaning |
| --- | --- |
| `CONST01` | Constant type inference depends on itself. |
| `CONST02` | Evaluating this constant requires its own unfinished value. |
| `CONST03` | This cannot be worked out while the program is compiled, or the result cannot be a constant. |
| `CONST04` | A required compile-time evaluation failed. |
| `CODE01` | `code` needs a function type and one argument with the text and the types, as in `code<(x: User) => string>({ text, types: [] })`. It is no value. |
| `CODE02` | The text of this `code` is not one plain arrow. Nothing stands around it, and it has no second arrow in it. |
| `CODE03` | What runs in the compiler comes to a `code`, which has no function yet. No constant, `comptime`, size or text can call a function that `code` makes. |
| `CODE04` | `comptime`, `ast` and `code` cannot stand in the text of a `code`. Do that work in the function that writes the text. |
| `CODE05` | The names in `<` and `>` do not fit the types of this `code`: there is one for each type, each once, and none that is known at this place already. |
| `CODE06` | The package was not asked for this name, because no source has it. Use the name in a function of the module, and call this function in the text. |
| `CODE07` | The arrow in the text does not fit the function type of this `code`: the number of inputs, a type or the result. |
| `AST01` | This can stand only where the compiler runs code: in `comptime`, in `code`, in a constant of a module, or in a function whose parameters or result have a type of an AST. |
| `AST02` | An AST cannot show this type. The message says why, and how `ast` came to it. |
| `AST03` | An `ast` parameter takes an arrow that is written at the call and has one expression. |
| `AST04` | The code for an `ast` parameter cannot have this. It knows only the inputs of the arrow, and only the operations that an AST has. |
| `AST05` | An `ast` parameter cannot stand here, or the function cannot be used in this way because it has one. |
| `AST06` | The limit for types was reached while following this class for an AST. The class leads to more types than the project can have instances. |

## Fields and variables

See [classes](../basics/classes.md) and [variables](../basics/variables.md).

| Code | Meaning |
| --- | --- |
| `FIELD01` | Initialize every field on each successful constructor path. |
| `FIELD02` | This member or constructor is inaccessible here. |
| `FIELD03` | The receiver is unavailable or would escape before initialization. |
| `FIELD04` | There is no member with this name. |
| `FIELD05` | Initialize the field before reading it. |
| `FIELD06` | The field cannot be changed here. The variable needs `let`, or the input `mut<T>`, and nothing on the way may be read-only. |
| `FIELD07` | A constructor returns the object it builds. Use a function to choose another object. |
| `LOCAL01` | This binding may be uninitialized or already consumed. |
| `LOCAL02` | This name cannot be assigned. A variable that changes needs `let`. |
| `LOCAL03` | The initializer must produce a value. |

## Ownership

See [owning, reading and changing](../ownership/ownership.md), [copying](../ownership/copying.md), [origins](../ownership/origins.md) and [closures](../ownership/closures.md).

| Code | Meaning |
| --- | --- |
| `ACCESS01` | This operation changes its value. The variable needs `let`, or the input `mut<T>`, and nothing on the way may be read-only. |
| `ACCESS02` | A mutable argument must match the storage type exactly. |
| `ACCESS03` | Two parts of this statement use the same value, and one of them changes it or takes it away. |
| `CAP01` | This capability cannot be used or claimed here. |
| `CAP02` | This declaration cannot supply the claimed capability. |
| `CAP03` | The stored fields do not support the claimed capability. |
| `CAP04` | The value does not support the requested copy. |
| `MOVE01` | The source does not grant ownership for this move. |
| `MOVE02` | Restore the moved part before using the containing value or leaving it for cleanup. |
| `ARROW01` | Provide a compatible callable type for this arrow function. |
| `ARROW02` | The captured value cannot be used with this closure lifetime or access. |
| `ORIGIN01` | It has to be clear from which input something borrowed comes. |
| `ORIGIN02` | This value may outlive its backing storage or violate the declared origin. |
| `LOAN01` | This cannot be lent here, or the loan does not allow what is done with it. |
| `LOAN02` | This access conflicts with a loan that is still live. |

## Resources

See [cleanup](../failure/cleanup.md), [values that must be finished](../failure/finish.md), [locks](../concurrency/locks.md) and [values without a known type](../libraries/external.md#values-without-a-known-type).

| Code | Meaning |
| --- | --- |
| `RESOURCE01` | Check the resource type, payload and construction arguments. |
| `UNKNOWN01` | Only a text, a truth value, a number, `null` or a handle of a library that is `Shareable` can become an `Unknown`. Test a value that can be `null` first. |
| `LOCK01` | Acquire and release this guard through its scoped using binding. |
| `LOCK02` | The same mutex is already held in this scope. |
| `DROP01` | Check the drop method declaration and receiver. |
| `DROP02` | A drop method is invoked by cleanup and cannot be called directly. |
| `DROP03` | A drop method must keep its receiver intact and prevent errors from escaping. |
| `FINISH01` | Check the finish method declaration and consuming receiver. |
| `FINISH02` | A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation. |
| `FINISH03` | This use violates the consuming finish contract. |

## Suspension and threads

See [async functions](../concurrency/async.md), [sequences](../concurrency/sequences.md) and [threads](../concurrency/threads.md).

| Code | Meaning |
| --- | --- |
| `CLOSE01` | Cleanup reached while closing a sequence cannot suspend again. |
| `SUSPEND01` | The result or an input does not fit a function that waits or yields. |
| `SUSPEND02` | This suspension operation is invalid in the enclosing function. |
| `SUSPEND03` | Something that is borrowed or locked here cannot stay so while the function waits. |
| `SEND01` | The value or its cleanup cannot cross this transfer boundary. |

## External functions

See [external functions and unsafe](../libraries/external.md).

| Code | Meaning |
| --- | --- |
| `EXTERNAL01` | Nothing is stated about this function without a body. |
| `EXTERNAL02` | What is stated about this function does not fit its type, or something that has to be stated is missing. |
| `EXTERNAL03` | This input needs a value from its list that is known without running a function. |
| `UNSAFE01` | Acknowledge this unsafe operation at the call site. |
| `UNSAFE02` | The unsafe acknowledgement must cover an eligible operation directly. |
| `UNSAFE03` | A known argument violates the unsafe operation's precondition. |

## Other codes

- `SET` and a number: something in [`tsonic.json`](../start/install.md#settings) or in a file with [rules](../libraries/external.md#the-rules) is wrong.
- `FILE` and a number: the files of the package do not fit its settings, or the output cannot be written. `FILE02` is about a [file for one target](targets.md#a-file-for-one-target).
- `JS_` and a name: the JavaScript target cannot do this. See [Targets](targets.md#what-a-target-may-refuse).

## Limits

The work, the nesting and the number of types of a check are limited. If a limit is reached, there is no code. The message says which limit it was, and shows the place and the calls that led there. The compiler then knows nothing about the rest of the program.
