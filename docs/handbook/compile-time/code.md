# Functions from a text

`code<F>({ text, types })` makes a function of the type `F` from a text. The text is worked out while the program is compiled, usually from the [structure of a type](ast.md). The compiler reads it, checks it like every other function, and puts the function into the output.

```ts run example() = "age=36;name=Ada;"
type User = { name: string, age: int32 };

function printer(type: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<RecordType>(type)) throw new Error("only records can be printed");
    let parts: string[] = [];
    for (const field of type.fields) parts.add(field.name + "=${x." + field.name + "};");
    return { text: "x => `" + parts.join("") + "`", types: [] };
}

function print<T>(value: T): string {
    const write = code<(x: T) => string>(printer(ast<T>()));
    return write(value);
}

export function example(): string {
    return print<User>({ name: "Ada", age: 36 });
}
```

For `User` the text is

```ts sketch
x => `age=${x.age};name=${x.name};`
```

The running program contains this function, and `print` calls it. Nothing of `printer` is left: no text, no list of fields, no search. The made function costs what the same function costs if you write it.

Use it for a library that needs different code for each type, such as reading and writing a format. For a value, [`comptime`](comptime.md) is enough. For a function that does the same for each type, a [generic function](../types/generics.md) is.

## What the text contains

The text is one arrow function, with an expression or a block. It can use

- its own parameters and variables,
- the type parameters of the function around it, such as `T`,
- everything that the file with the `code` can use: its functions, its classes and its imports, also private ones,
- the names of the language.

The names of a file or of the language always mean the same as in the file. The text cannot see the parameters and variables of the function around it. Give them to the made function as inputs.

## Types without a name

A field can have a type that the file has no name for. Put its reference into `types`, and give it a name in front of the arrow function. The names stand for the types in their order.

```ts run example() = "2 7"
type Pair = { first: int32[], second: { n: int32 } };

function count(items: int32[]): uint32 { return items.count; }

function both(type: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<RecordType>(type) || type.fields.count !== 2) throw new Error("a pair has two fields");
    return { text: "<A, B>(x) => { const a: borrow<A> = x.first; const b: borrow<B> = x.second; return `${count(a)} ${b.n}`; }",
        types: [type.fields[0].type, type.fields[1].type] };
}

export function example(): string {
    const write = code<(x: Pair) => string>(both(ast<Pair>()));
    return write({ first: [4, 5], second: { n: 7 } });
}
```

With names in front, the parameters stand in parentheses. The names must not be ones that the file or the function already has.

## Functions that need each other

The text can call the function that contains the `code`, with another type. The compiler then works out that text too, and goes on until no new one is needed. So a function for a record handles its fields by calling itself.

```ts run example() = "{name=Ada;tags=[x,y,];}"
function printer(type: TypeAst): { text: string, types: TypeReference[] } {
    if (is<BasicType>(type) && type.name === "string") return { text: "x => x", types: [] };
    if (is<ListType>(type)) {
        return { text: `<E>(x) => { let all = "["; for (const e of x) all += print<E>(e) + ","; return all + "]"; }`, types: [type.element] };
    }
    if (is<RecordType>(type)) {
        let parts: string[] = [];
        for (const field of type.fields) parts.add(`"${field.name}=" + print(x.${field.name}) + ";"`);
        return { text: `x => "{" + ${parts.join(" + ")} + "}"`, types: [] };
    }
    throw new Error("this type cannot be printed");
}

function print<T>(value: T): string {
    const write = code<(x: T) => string>(printer(ast<T>()));
    return write(value);
}

export function example(): string {
    return print<{ name: string, tags: string[] }>({ name: "Ada", tags: ["x", "y"] });
}
```

A text that always needs a further type, such as a list of the type before, never comes to an end. The compiler stops at a [limit](../reference/errors.md#limits).

## Errors

If the function that works out the text throws, the program is not compiled. For a generic function the message appears at the call that selected this application. The related places lead from `code` to the throw. Otherwise the message appears at `code` itself. That is how a library can explain why it cannot handle a type.

An error in the text is shown at the `code` too. Below it stand the position in the text, the line of the text, and the calls that led there:

```ts sketch
function half(): (x: int32) => int32 {
    return code<(x: int32) => int32>({ text: "x => x / two", types: [] });
}
```

```text
src/main.ts:2:12 BIND04 "two" No value with this name is visible here.
  in the text of this `code`, at 9:
  | x => x / two
  |          ^^^
```

A limit that is reached in the text is shown in the same way.

## Restrictions

- The text contains no `comptime`, `ast` or `code`, no second arrow function, no `async`, no `await` and no `yield`.
- `code` cannot be used in the value of a module constant, in a `comptime` or in the argument of another `code`. Nor can a function that the compiler runs come to a `code`, even if it does not call the made function (CODE03).
- `F` is written, and has no type parameters of its own.
- The text can use a member of an imported package only if the source of the program uses that member somewhere (CODE06). The compiler does not ask packages for more after it has begun to check.
- If a made function fails while the program runs, the trace of the error shows it under the name `code`, with its place in the output. A text has no file, so there is no line in it to name.
