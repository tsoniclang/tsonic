# Reading types and expressions in the compiler

`ast<T>()` gives the structure of the type `T` as an object: its kind, its fields, its elements. Code that runs [in the compiler](comptime.md) can read this object and work something out from it.

```ts run example() = "age, name"
function names(type: TypeAst): string {
    if (!is<RecordType>(type)) throw new Error("a row has to be a record");
    let all: string[] = [];
    for (const field of type.fields) all.add(field.name);
    return all.join(", ");
}

type User = { name: string, age: int32 };

export function example(): string {
    return comptime(names(ast<User>()));    // the output contains only the text
}
```

"AST" is short for abstract syntax tree, the form in which a compiler keeps a program. The object exists only while the program is compiled. A running program cannot ask for the fields of a type, and nothing in the output describes your types.

## The kinds of types

`ast<T>()` returns a `TypeAst`. That is a union, so `is` or `switch` finds the kind.

| Class | For | Fields |
| --- | --- | --- |
| `BasicType` | `boolean`, numbers, `string`, `null` | `name`, such as `"int32"` |
| `ListType` | `T[]` | `element` |
| `ArrayType` | `T[N]` | `element`, `length` |
| `MapType` | `Map<K, V>` | `key`, `value` |
| `UnionType` | `A \| B` | `members` without `null`, and `absent`, which is `true` if the union has `null` |
| `RecordType` | `{ … }` | `fields`, in the order of the letters |
| `ClassType` | a class | `fields` in the order of the class, `construction`, `hidden`, `drop`, `finish` |

A field has a `name` and a `type`.

These names need no import. A class of your own with the same name comes first.

## Going down

The type of a field, an element or a member is a `TypeReference`. `ast(reference)` gives its structure. So a function goes down one level at a time.

```ts run example() = "address_city, address_street, name"
type Address = { city: string, street: string };
type User = { name: string, address: Address };

function columns(type: TypeAst, before: string): string[] {
    if (!is<RecordType>(type)) throw new Error("a row has to be a record");
    let all: string[] = [];
    for (const field of type.fields) {
        const inner = ast(field.type);
        if (is<RecordType>(inner)) {
            for (const name of columns(inner, before + field.name + "_")) all.add(name);
        } else {
            all.add(before + field.name);
        }
    }
    return move(all);
}

export function example(): string {
    return comptime(columns(ast<User>(), "").join(", "));
}
```

A type can contain itself through a list, such as `children: Menu[]` in a class `Menu`. A function that goes down by itself has to stop there. `a.same(b)` says whether two references lead to one type.

## Always have an answer for other kinds

A later version of the language can have a kind of type that does not exist today. The compiler therefore asks for a way that is taken when no kind fits. Throw an error there. The error is found when the program is compiled, at the place that asked.

```ts fails CONST04
function kind(type: TypeAst): string {
    if (is<BasicType>(type)) return type.name;
    if (is<ListType>(type)) return "a list";
    throw new Error("this kind of type has no name here");
}

export function example(): string {
    return comptime(kind(ast<{ a: int32 }>()));
}
```

```errors
return comptime(kind(ast<{ a: int32 }>()));
       ^ CONST04 found Throw A required compile-time evaluation failed. this kind of type has no name here
```

A function that returns a guess instead gives wrong results for a type that it does not know.

## In a generic function

`T` can be a type parameter. Each type that the function is used with has a result of its own.

```ts run example() = "a string"
function kind(type: TypeAst): string {
    if (is<BasicType>(type)) return "a " + type.name;
    throw new Error("only basic types");
}

function describe<T>(value: T): string {
    return comptime(kind(ast<T>()));
}

export function example(): string { return describe("bird"); }
```

`comptime` is needed in `describe`, because `describe` runs with the program and `kind` does not. Without it the compiler reports AST01.

```ts fails AST01 AST01
function kind(type: TypeAst): string {
    if (is<BasicType>(type)) return type.name;
    throw new Error("only basic types");
}

export function example(): string {
    return kind(ast<int32>());
}
```

```errors
return kind(ast<int32>());
       ^ AST01 This can stand only where the compiler runs code. It has no value when the program runs. Work the result out with comptime(...), or write a parameter or a result with a type of an AST, so that only the compiler runs this function.
return kind(ast<int32>());
            ^ AST01 This can stand only where the compiler runs code. It has no value when the program runs. Work the result out with comptime(...), or write a parameter or a result with a type of an AST, so that only the compiler runs this function.
```

## Classes

A class shows its public fields. `construction` says how it can be built again from them: `inputs` has the inputs of the constructor in their order, and `missing` has the public fields for which there is no input. `rest` says that an input takes [any number of arguments](../basics/functions.md#any-number-of-arguments), so a text for `code` writes `...` before its value. An input belongs to the field with the same name and type. What the constructor does with it is not looked at. Only public constructors for which every input matches a field and none is `mut` are considered. Of these the one with the most matching fields wins. With no match or a tie, `construction` is `null`.

`hidden` says that there are private fields. It does not say how many or what they are called. `drop` and `finish` say that the class has a [cleanup](../failure/cleanup.md) method or one that [has to be called](../failure/finish.md).

## Expressions

A parameter with the type `ast<F>` receives the structure of an arrow function instead of the function. The caller writes an ordinary arrow function, and it is checked like one.

```ts run example() = "age greaterOrEqual 18"
type User = { name: string, age: int32 };

function text(e: ExpressionAst): string {
    if (is<FieldRead>(e)) return e.name;
    if (is<WrittenValue>(e)) return e.text;
    if (is<OperationAst>(e) && e.inputs.count === 2) {
        return `${text(e.inputs[0])} ${e.name} ${text(e.inputs[1])}`;
    }
    throw new Error("this expression is not supported");
}

function where<Row>(test: ast<(row: Row) => boolean>): string {
    return comptime(text(test.result));
}

export function example(): string {
    return where<User>(u => u.age >= 18);
}
```

The arrow function never runs, and it is not in the output. `where` has no parameter when the program runs.

| Class | For | Fields |
| --- | --- | --- |
| `FunctionAst` | the arrow function | `inputs`, `result` |
| `InputRead` | a parameter | `position`, `type` |
| `FieldRead` | `x.name` | `object`, `name`, `type` |
| `WrittenValue` | a number, a text, `true`, `false`, `null` | `text`, `type` |
| `OperationAst` | an operation | `name`, `inputs`, `type` |

The operations are

- `equal`, `different`, `less`, `lessOrEqual`, `greater`, `greaterOrEqual`,
- `and`, `or`, `not`,
- `add`, `subtract`, `multiply`, `divide`, `remainder`, `negate`, and `convert` for `int64(x)` and the like,
- `coalesce` for `??`,
- `join` for `+` with texts, `contains`, `startsWith`, `endsWith`.

An arrow function with anything else is refused where it is written, with AST04.

It cannot use a variable of the function around it either, because the value is known only when the program runs. Give the value its own parameter.

```ts fails AST04
type User = { name: string, age: int32 };

function where<Row>(test: ast<(row: Row) => boolean>): uint32 {
    return comptime(test.inputs.count);
}

export function example(limit: int32): uint32 {
    return where<User>(u => u.age >= limit);
}
```

```errors
return where<User>(u => u.age >= limit);
                                 ^ AST04 The code for an ast parameter cannot have this. The code of an arrow for an ast parameter knows only the parameters of the arrow. Pass the value as an input of the function.
```

## Restrictions

- The structure can be read only in code that the compiler runs: in `comptime`, in the value of a module constant, in the argument of [`code`](code.md), and in functions that have it as a parameter or a result. Everything else is AST01.
- These types have no structure to read, and are AST02: functions, interfaces, classes with `@reference`, classes of a target, everything that holds a [borrow](../ownership/views.md), `Task`, sequences, `Shared`, `Weak`, `Mutex`, `Atomic`, `Set`, `Error`, `Unknown`, `Position`, `Index`, `void`, `never` and the types of regular expressions.
- Names of classes and aliases, private fields, type arguments and positions in a source are not shown.
- The order of fields and of the members of a union is the same for every target. A position in it is not a stable number for a file or a network, because a new member moves the others.
- An argument for `ast<F>` is an arrow function with one expression, written at the call. A function with such a parameter cannot be used as a value or implement a member of an interface.
