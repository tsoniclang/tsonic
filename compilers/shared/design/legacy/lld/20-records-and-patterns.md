# 20. Records, shapes, `switch`, destructuring, inferred results

[Index](README.md) · [High-level design](../../HLD.md) · [Unions](04-unions.md) · [Generics](05-generics.md) · [Iteration and async](15-iteration-and-async.md)

See [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use). [Section 10](#10-targets) specifies the representation for each target. Three rules narrow what the forms can do. They are marked **Limit 1** to **Limit 3**, and [section 15](#15-reasons-for-the-limits) has their reasons.

Every form is valid syntax of TypeScript. A **shape** `{ name: string }` has two meanings. As a type it is a record with exactly these fields. In `has` and in a bound it means: has at least these public fields, with exactly these types.

## 1. Record types

    type Person = { name: string, age: int32 };
    type Pair<A, B> = { first: A, second: B };

- Two record types are the same if they have the same names of fields with the same types. The order in which they are written, the name of an alias and the module do not matter. `type` gives a shape a name and makes no new type.
- Names are compared after escapes are decoded, without any other normalization. The **positions** of the fields follow the order of their names by Unicode scalar values ([part 18](18-text-and-maps.md), section 1).
- Nothing is converted: one field more or less, or another type of a field, is another type. `{ p: { x: int32, y: int32 } }` does not fit a shape `{ p: { x: int32 } }`, because only the outer set of fields can be larger.
- Two members of a union that become equal by substitution are one member: `R<int32> | { value: int32 }` with `type R<T> = { value: T }`. `{ value: A | B }` is not `{ value: A } | { value: B }`.
- A field has any type that can be stored. A field can be a read loan with its referent, `borrow<K>`, under the rules of [part 26](26-public-contracts.md#5-borrowed-iteration). A field of type `mut<T>` or `Slice<T>` is refused (SIG08), because a record is a value and could be taken apart into two owners of one exclusive access. A field can have a class that holds loans. The record then has these loans with their origins, and every rule about storing, returning and threads sees them.
- Refused: `{}`, optional fields, `readonly`, methods, index signatures, names in quotes, and a name twice. A record type cannot name itself, also not inside a list (BIND03, as for every alias). A class can stand in between: `class Node { next: { node: Node | null, weight: int32 }[] }`. If a value would contain itself in place, it is SIG06 as for classes.

## 2. Literals

    const a = { name: "jeswin", age: 55 };
    function person(name: owned<string>, age: int32): Person { return { name: move(name), age }; }
    const make = (): Person => ({ name: "x", age: 1 });

- If a record type is expected, the literal has exactly its fields, and each value is checked against its field. A field that is missing is an error even if its type allows `null`.
- Otherwise a value has the type that it has alone: `55` is `int32`, `1.5` is `float64`. `null` or `[]` alone needs an expected type. Fields do not influence each other.
- `{ name }` has the same meaning as `{ name: name }`. The value is evaluated once and must be storable in the field.
- If a union is expected, the members with the same set of names are tried, each in an `Attempt`. Exactly one has to fit. If two fit, as `{ n: 1 }` for `{ n: int8 } | { n: int32 }`, it is an error, and `{ n: int32(1) }` solves it. An attempt that is dropped leaves nothing but its work. The values run once.
- The values are evaluated in the order in which they are written. If one fails, the earlier ones are released in reverse order. A value that has to be finished cannot stand before one that can fail (FINISH02, as for arguments).
- Refused: a name twice, computed names, names in quotes, methods.

### Fields of another value

    const older = { ...person, age: 56 };
    const named = { ...move(row), name: "x" };
    const both = { ...point, ...colour };

- `...source` stands for the public fields of a record or of an object of a class. The names are known to the compiler, so the literal has a fixed type, and all rules above hold: a place that expects a record gets exactly its fields. An extra field from a spread gives RECORD01 at the source expression. The message shows how to remove that field from an owned source before spreading the rest, as in `const { extra, ...others } = move(a);`.
- An inferred literal needs at least one field after all sources are combined. Otherwise report PATTERN01 at the first spread. A source with no public fields can stand beside a written field or another source that supplies one. With an expected record the usual check for missing names applies.
- **A field that is written after the `...` replaces the one of the source.** It can have another type. Nothing else can stand twice: a field that is written before a `...` which has it too, and a name in two sources, are RECORD01 at the second place. If a later written field replaces both, `{ ...a, ...b, id: 3 }` is right. **Reason:** the value written first could never be seen. TypeScript refuses the first of the two cases as well.
- **Ownership** is that of [destructuring](#7-destructuring). From a new value the fields move. It must be possible to take it apart: a class with `@drop`, `@finish`, `@reference` or a loan as a field is PATTERN03. From a place that exists each field is copied if its type is copied implicitly, and is otherwise BODY04, with the name of the field and a suggestion to move the source or replace the field. Suggest an explicit copy only if the field can be copied. A field that is replaced is not copied, so `{ ...person, photo: load() }` is right for a lent `person`. The place is lent for reading as a whole while its fields are copied, so none of its fields can be gone.
- **Order.** The sources and values are evaluated from left to right. A copy of a field is made when its source has its turn. The replaced fields of a new value are temporaries of the statement: they are released once at its end, in the reverse order of their positions, also if a value after them throws.
- A union, an interface value and a type parameter have no fixed fields and are PATTERN01.

A field fits its place in the record as every other value does: an `int32` can stand where the record has `int32 | null`. The names of the literal say which member of a union is meant. With `...` they are known when the sources have types, so the sources are checked once before the members are tried.

It is a pattern and a literal in one. The part of the literal is a `RecordSource`: the value, and for each field of its type the place that it gets in the record, or none. Lowering reads the fields of a loan with `Copy`, and takes a new value apart with `Unpack` into temporaries. The fields without a place stay temporaries of the statement. Then the ordinary record is built. Core has nothing new, and neither has a target.

## 3. Ownership

- A record has one owner and is moved or lent like a class. Its fields are read, lent, moved out and restored as public fields of a class are: after `move(row.file)` the hole has to be filled on every path (MOVE02). They change only through `let` or `mut`.
- It is `Clone` if all fields are, and is copied implicitly if all fields are. Whether it can go to another thread, and whether it has to be finished, follows from the fields too. Nothing is declared.
- A complete record releases its fields in the reverse order of their positions. **Reason:** the order in which they are written is not part of the type. While the values of a literal are evaluated, there is no record yet: they are temporaries, and are released in the reverse order of the evaluation if one of them fails.
- A function in a field is called through the record: `holder.callback()`. The field is selected as in a read, and the record is evaluated once. The same holds for a field that all remaining members have. A method is found first, and no method is called through a union.
- A record is no class, has no hook and implements no interface. `===` does not compare two records. There is no `a["name"]`.

## 4. `is` and `has`

    if (has<{ age: int32 }>(x)) console.log(`${x.age}`);

- Both `is` and `has` take a type pattern. A name at its root must name a type (BIND02). A static argument inside the pattern can name a value.
- `is<T>(x)` asks for exactly the member `T`, with its patterns. `has<{…}>(x)` asks for a member with at least these public fields with exactly these types: a record or a class. A `readonly` field counts. A private field does not, also inside of its own class. A method, a static field, an interface value, a function, a number, a text and `Unknown` have no fields.
- The members that fit are known to the compiler. A program compares only which member the value is. Nothing looks at fields while the program runs. The operand is evaluated once. It can be any expression, as for `is`: only for a variable or a field, or an element with a known index, something is known afterwards.
- After the test, `x` has the members that fit, and in the other branch the others, under the rules of part 4 for places that stay the same.
- **A field that all remaining members have** with the same type can be read, copied and lent for reading without a test: `x.age` for `x: Cat | Person`. This holds with and without `has` before it. To change or to move such a field, one member has to be left, because the operation would otherwise depend on the member.
- `has` is a name of the language like `is`. A function, a method or a field with the name `has` keeps its meaning.

**Tests with a known answer.** A `has` that no member can meet is an error, and so is one that every member meets: the first is a wrong name or type, the second is not needed. What counts are the members that are left at this place. If the answer depends on a type parameter, there is no error, and each instance has its own answer.

`is` and `=== null` with a known answer stay accepted. **Reason:** many correct programs use one, for example `x === null` after a check, `is<int32>(x)` with `x: int32`, and tests in constants. A known answer is a fact there and no mistake. These two compare with a whole type, whose name the compiler has already found.

**In generic code** the test of a `T` is answered for each instance, with the members that are left at this place, as if its types were written there ([part 5](05-generics.md)). In the branch where it holds, the fields of the shape can be read from `x`. `x` keeps the type `T`: it does not become the smaller record, because then its other fields, its duties and the way back to `T` would be lost.

## 5. `switch`

    switch (x) {
        case is<Cat>:
        case is<Dog>:             return "a pet";
        case has<{ age: int32 }>: return `${x.age}`;
        case null:                return "nobody";
        default:                  return "something else";
    }

- A case is `is<T>`, `has<{…}>` or `null`, or a [number or a text](#cases-with-a-value). `is` and `has` in this place always mean the names of the language.
- If a case tests a type, a shape or absence, the operand must be a place that `is` can narrow. It can be a variable, a field, or an element with a known index. For another expression the message proposes a `const`.
- The first case that fits is taken. Inside, `x` has only the members that are left for this case. Several cases in a row without statements have one body and the members of all of them. `case is<A>: ;` has a body, an empty one. The last case of a `switch` needs a body.
- Every member has a case, or `default` stands at the end. A member without a case is an error that names it. A case that takes none of the members that are left, and a `default` for which none is left, are errors that name the case before it which took them. A `has` that takes all members that are left is right here.
- With a type parameter as a member, `default` is needed unless the cases provably take it. A case that is empty only in one instance is no error. A parameter with [numeric types as its bound](../../../../../docs/language/GENERICS.md#bounds-of-numeric-types) is covered if the cases take all of them. `default` is then an error, and so is a second case for the same type or one for a type that is not in the bound. An `x` of type `T` keeps this type in each case.
- Each body is a scope and does not go on into the next one. `break` directly in a case, also inside an `if`, is SWITCH03. **Reason:** a `switch` is there above all to give a result, with a `return` in each case, and the language does not support the style in which a `switch` is a list of steps that ends with `break`. The text says that a case ends by itself and the word can be left out. If a loop is around the `switch` and the `break` was meant for it, a [label](02-functions.md#8-more-operators-and-loops) says so. `continue` belongs to the loop. A loop inside a case has its own `break`.
- The choice is over when a body starts. A body can move `x` or write to it.
- If every case returns or throws, the end of the `switch` is not reached.

### Cases with a value

    switch (code) {
        case 200:
        case 204:       return "done";
        case notFound:  return "nothing";       // const notFound: int32 = 404;
        default:        return "error";
    }
    switch (word) {
        case null:      return 0;
        case "one":     return 1;
        case "two":     return 2;
        default:        return -1;
    }

- **The case** is an expression for a number, character or text whose value the compiler knows: a literal, a constant of a module, `char("a").code`, `-1`, `limit + 1`. Another one, also `true` and `false`, is SWITCH05. It is checked as the right side of `x === …`, so it has the type of the operand. For a value that can be `null` the case `null` stands before, as the test for `null` does before a `===`. `case is<int32>` and a value can be in one `switch`: a value can be asked for when only one number type, `char` or `string` is left.
- **The operand** can be any expression if all cases have values. It is evaluated once. If it is not a place that `is` can narrow, a local without a name holds a copy or a loan, as for a `const`. So `switch (next())` and `switch (cell.code)` are right.
- **Complete.** A value takes no member. So the type of the operand is still left at the end, and `default` is needed: SWITCH01 as for every other member, also for a `uint8` with 256 cases. Such a check would need sets of numbers, for a `switch` that nobody writes.
- **A value twice** is SWITCH02 at the second case, with the first one. Equal is `===`, so `0.0` and `-0.0` are equal. A case that is NaN is SWITCH02 too, because nothing is equal to it.
- **No fall through**, as for all cases: a body ends at the next `case`. `break` in a case is SWITCH03, with the same text as in every `switch`. `break name` and `continue name` go to the loop.
- `typing/statements/value-cases` makes the test of a case, a `Comparison` with the constant. The rest is `typing/statements/switches`, and the result is the same chain of branches. A target can print a chain of comparisons of one slot with constants as the `switch` of its platform. Preserve the single evaluation of the operand, the order and meaning of comparisons, the selected arm and every exit. Each writer decides if and when to use that native form.

## 6. Bounds by shape

    function label<T extends { name: string }>(value: T): string { return value.name.clone(); }

- A record or a class fits if it has these public fields with exactly these types. A union fits only if each member does. The bound is checked at each application (BOUND01), after the types are filled in, and a body can use exactly the fields of the bound.
- A type in the shape can use other parameters: `T extends { item: U }`. A field never gives a type to `U`. If nothing else does, that is CALL06.
- A bound can have interfaces beside it: `T extends { name: string } & Clone`. Two shapes in one bound with different types for one name are an error.
- **Limit 3.** Such a bound permits reading: read a field, copy it if it can be copied, lend it for reading, destructure a value that is lent. It does not permit writing, `move(value.name)`, or taking a value of the type `T` apart. For that, the function takes a concrete type, or the bound has an interface with a method that does it. **Reason:** a class with a `readonly` field fits the bound, and so does one with a `@drop` that reads the field, or one with another field that has to be finished. The bound says nothing about these.

## 7. Destructuring

    const { name, age: years } = person;
    const { address: { city } } = person;
    const { nick = "none" } = person;
    const { id, ...others } = move(row);
    const [first, , third] = values;
    const [head, ...tail] = move(values);
    [a, b] = [b, a];
    ({ x, y } = point);
    function show({ name, age }: Person): void {}
    for (const { key, value } of map) {}

| From | What a name gets |
| --- | --- |
| a new value: a call that gives an owned value, a literal, `move(x)`, `x.clone()` | it owns its part. Parts without a name are released after all names have their values. |
| a place that exists: a variable, a field, an input that is lent, a loan that a call returns, an element in a loop | a loan of its part, for reading. A part that is copied implicitly is copied. With `let` each part has to be one that is copied implicitly. |

What counts is the value, not how it is written: a call can give a loan, and `flag ? a : b` is a place if both sides are.

- **Records and classes:** the public fields. Naming one field twice, or one name twice, is an error. A name is usable in the defaults after it, not in its own and not before.
- **A class that is taken apart** has a body in the source, no `@drop`, no `@finish`, is not `@reference`, and has no field that is a loan, also no private one and none that the pattern leaves out. **Reason:** what the loan refers to belongs to somebody else and gets no new owner. For the others a pattern on a lent value works, and a method can give the parts away. A private field cannot be named. It is released with the other parts without a name, and FINISH02 if it has to be finished.
- **A type parameter** gives the fields of its bound by shape, from a value that is lent (Limit 3). Without such a bound it is an error.
- **Arrays, lists and slices:** by position, with gaps. A position outside an array `T[N]` is INDEX01, also if it has a default. Each position of a list is checked once. A list that is too short fails at the first missing position without a default, as `values[2]` does. A gap asks an array for the position too, also at the end: `const [n, , ] = xs` with an `int32[1]` is INDEX01 at the gap. It asks a list for nothing, because no value of it is used. If only an instance knows the length, the finding is made for the instance, at the part, with the value that is taken apart and the application, as for `xs[0]`.
- **Default:** for a field it means `part ?? default`, with the rules of `??`: it is used if the field is `null`, and the name has the type without `null`. So `const { file = open() } = row` is an error while `row` is only lent, because one name would hold a loan or an owner (BODY04). For an element it is used if the position does not exist, and an element that is `null` stays `null`. It is evaluated only if it is used. A default for a part that can never be missing is an error.
- **The rest:** `...others` is a record of the public fields without a name, `...tail` a list, also from an array. Both own their contents, so they need a new value on the right. The rest comes last. In a declaration it binds one name. In an assignment it writes to one name or another writable place. A rest cannot itself be a nested pattern. A record rest without any field is an error, because `{}` is no type. An empty `tail` is an empty list. What has to be finished has to be finished in the rest too.
- **Order:** the right side is evaluated once, then the parts from left to right with their defaults. If a step fails, what is left of the source is released first, and then the names that have a value, in reverse order. The parts live in a scope inside of that of the names.
- **Constants of a module:** `const { width, height } = size;` and `export const [low, high] = limits;` make one constant for each name. The right side is evaluated once, and the value of each constant is its part of that value, with its default. Each name is exported if the declaration is. A pattern without any name, such as `const [,] = [1]`, is PATTERN02 at the whole pattern: nothing could use the constant. In a function it is allowed, because the value is evaluated there. Two equal names, the order of evaluation and cycles have the rules of other constants: a cycle through one of the names is a cycle through the declaration.
- **Places:** `const`, also of a module, `let`, assignments, inputs of functions, methods and arrows, and loops. An input keeps its position, its written type and its access, and the parts are taken when the body begins. The origin of a result is found as for any input if only one input can be it. If the origin has to be written, the whole input needs a name: the name of a part does not stand for it in `origins`. A function without a body, as in an interface or for something outside, has a name there (SYN03), and so has a function type, because nothing takes the parts.
- **Loops:** the item is a place for an array, a list, a slice or a borrowed cursor result, and a new value for a `Sequence` or an `AsyncSequence`. The names end before the loop goes on.
- **Maps.** A cursor yields a record with two loans. Apply ordinary record destructuring and preserve the source backing.
- **Waiting.** A name that holds a loan across an `await` or a `yield` is subject to SUSPEND03, with the [same proof for a loop item and a local](09-concurrency.md#loops-that-wait). A copied part with no loan can be used after the suspension.
- **Refused:** a union with several members or a type with `null` (test it first), computed names, names in quotes, and patterns in `catch`.
- **Limit 1.** A pattern has only declared names, or positions in arrays, lists and slices. It does not go through a `Sequence` or a class with `iterator()`. A pattern can end with one rest, which owns its parts and has one destination. A default applies to a field whose value is `null` or to a missing position. JavaScript differs in three points: it takes any iterable, a rest can be a pattern, and `null` does not use the default.

**Assignments.** All parts are taken first, with their defaults. If that fails, nothing was assigned. Then each destination is evaluated and written, from left to right, so `[i, a[i]] = [1, 9]` writes `a[1]`. If a destination fails, the earlier ones keep their new value. There is no way back. The same destination twice is BIND01 if the compiler sees it. An assignment by pattern is a statement and has no value. Each part needs an owner of its own, as in `a = part`: it is new, or copied implicitly, otherwise it is BODY04. An element of a list in brackets that stands opposite a place is checked with the type of the place, as in `a = 1`, so `[n, s] = [5, null]` fits an `int64` and a `string | null`. The type of a place helps its element only if it can be established with the facts at this element, before any destination has been written. An earlier write of the same assignment is not tried, and the right side is not evaluated again. So after `let x: int64[] | null = null;` the element `5` in `[x, x[0]] = [[int64(3)], 5]` is an `int32`, which does not fit (BODY02), and `int64(5)` does.

**`[a, b] = [b, a]`.** If a list in brackets stands directly opposite a pattern of positions, for an assignment or a new name, its elements are single values and no array. Element and position belong together, each with a type of its own: `const [n, s] = [1, "ok"]`. Both sides have the same number of positions, otherwise it is PATTERN01 with the two numbers. If the pattern has a rest or a default, if the list has a part with `...`, or if the declaration has a type, the list is an ordinary value and is taken apart as one. "Single values" does not mean pair by pair. The whole right side is evaluated first, from left to right and in the scope from before the pattern, also in nested brackets. Each value is kept: a new one is owned, one that is copied for a name is copied at its turn, and any other place is lent. Only then the names get their values from left to right, with their defaults. So a name of the pattern can be used in a later default, but not on the right side: `const [a, b] = [1, a + 1]` is LOCAL01, as `const a = a + 1` is, also if there is an `a` outside. If a value fails, the earlier ones are released and no name exists. An element without a name is evaluated and released at its turn. Nothing is moved without `move`: for values that are not copied, the program writes `[a, b] = [move(b), move(a)]`. **Reason:** as an array literal, both would have one type, and the exchange would make an array.

**`split`.** `const [low, high] = data.split(at)` lends two parts of `data`. It is an operation of its own and has nothing to do with taking a value apart ([part 17](17-arrays.md#9-split)).

## 8. Inferred results

    function load(full: boolean) {
        if (full) return { name: "jeswin", age: 55 };
        return null;
    }                                   // { name: string, age: int32 } | null

- The result is the union of the types of the `return` expressions that can be reached, each once. Each expression is checked without an expected type: `return 1` and `return 1.5` give `int32 | float64`, and `return b ? 1 : 1.5` has one type under the rule for `? :`. For an `async` function the result is a `Task` of the union. The callers have no influence.
- A function without a `return` that has an expression gives `void`, an `async` one `Task<void>`. This is known without a look at any type, so such a function can call itself. So a body that only throws gives `void`, and `never` has to be written there. A `return` expression of the type `never` counts as a way that throws: `if (b) return fail();` with an ordinary end is `void`. The result is `never` only if there are `return` expressions, all of them have the type `never`, and the end cannot be reached. Functions inside the body do not count.
- A function in which some ways give a value and others end without one is an error. A way that throws or never ends is no such way.
- The value of a `return` is given as with a written result by value: `return row.file` is BODY04 if the file is not copied implicitly.
- An expression without a value, such as `return log(x)`, is a way that ends without one.
- A `return` that a `finally` replaces does not count. A `return` that cannot be reached is checked and does not count.
- A generic function has one result with its parameters in it, found once.
- A message about a wrong use at a caller names the `return` expressions that gave the members: BODY02 and CALL03 are related to the place that asks for the type, as always, and then to each `return` expression that it does not take, in the order of the source. For an `async` function that is the use after `await`. In a call of a generic function the types are those of this call.
- **Limit 2.** The result has to be written if somebody sees the function who does not read its body: exported functions, also those exported later by name or passed on by another module, public methods of classes, requirements of interfaces, functions without a body, and `main`. It also has to be written for functions with several declarations, for operators, for generators, and if the result is a loan or contains a field declared as a loan, because the origin is part of the result. A result with a type parameter, a function or an interface value in it can hold a loan. Then it has the origin that the written type has without `origins`: the one input that can give the loan. If there are several, the result has to be written. The message says which reason applies.
- A function whose result depends on itself, also through others or through a constant, needs one written result in the circle. `a() { return b(); }` with `b() { return 1; }` works in any order.
- **A file for all targets that is not in force** ([part 13](13-modules.md#4-the-file-of-a-module)): F1 to F5 stay. Its headers mention no inferred result, because everything that is exported has a written one. A private function without a result there is not asked for and gives no finding. A constant that calls it is LINK08 as before.

**Arrows.** An arrow whose inputs are known, and that has no written and no expected result, gets it from its body by the same rules. This includes `const next = (x: int32) => x + 1` and the argument of a generic call:

    function map<T, U>(list: T[], call: (item: T) => U): U[]
    map(names, (x) => x.byteCount());     // T = string from `names`, then U = uint32 from the body

- The body gives only the type. Whether the result is a loan, and from what, is said by the parameter. An arrow without such a parameter gives an owned value or a copied one. A loan has to be written.
- The body of an arrow is the only thing in a call that is looked at twice: once for the type, once as the argument with all its findings. The first look leaves nothing behind.
- What stays CALL06 or ARROW01: a type that stands only in the inputs of an arrow that does not write them; two arrows that each need the other one; two bodies that give different types for one parameter; a body in which every way throws; a type parameter that no input mentions.

## 9. How the frontend does it

### Records

A record type is a row in `types` with its fields in the order of positions: name and type. The row is the identity. The order of a literal stays in the typed tree. A shape in a bound or in `has` is the same row, read as a requirement. A record has a `RecordLayout` in `Program` with the same `Field` rows as a class, without a declaration, a hook or `@reference`. The origin of such a field is null. `fieldsOf` gives the fields of a class or a record, for readers that do not care which of the two it is. Walks over what a value contains ask `types` for the parts of a type: the members of a union or the fields of a record. A literal is made in two steps, so that no unfinished record is there while a value is evaluated:

1. Each value is evaluated in the order of the source, converted to the type of its field and kept in a temporary, as the arguments of a call are. If one fails or its evaluation is closed at an `await`, the ordinary lists release the temporaries before it, from the last to the first.
2. `Begin`, a `Write` for each field and `Complete` make the record. Nothing between them can fail or wait.

`signatures/relations/shapes` is the only place that answers "does this type have a public field with this name and this type, and at which position". It reads headers of classes and rows of records. `has`, bounds, common fields and the instances use it. The types of the fields of a generic class are formed first (`prepareShape`). In an instance the layouts have already done that.

**The loans of the fields of a record are kept apart,** as those of the fields of a class. `{ a: x, b: y }` is as exact as a class with the same two fields: the source of `row.a` can change while only `row.b` is used.

- A path of loans is a list of steps. A step is a declared field of a class, or a name in a set of names: the row of that name among all sets that `types/rows/records` has. Both are one number (`types/domains/steps`), so every table of paths has one form, and every reader compares steps and never asks what they are.
- The step does not hold the type of the record. The paths of a class are found before type parameters are filled in, and `{ a: View, b: T }` becomes another type with `T` = `int32`, with the same names. The type of a field is read from the actual record.
- The set of names of each record type in the source is known before the first path (`RecordSites`). The fields of a record are visited in the order of their positions, so two spellings of one record give the same contract of origins.
- Below an array or a union a record has no steps, as a class has none there: everything below shares one origin.
- **What an input contributes.** A result `{ a: R, b: int32 }` with `R = { a: View, b: View }` and an input `r: R` has the path `a.b`, and its loan is that of `r.b`, not of `r.a`. The rest of the path that belongs to the input begins where the type of the result at that place is the type of the input. Names do not decide this, because the outer and the inner record have the same names. The same holds for a class that contains itself through a type argument, such as `Pair<Pair<View>>`. If the type at the place is not known and more than one place could be the input, every loan of the input counts.
- A map of origins names the fields of a record as it names those of a class: `origins<{ a: View, b: View }, { a: x; b: y }>`.

**Checking a literal** (`typing/expressions/records`). The task is a part of the spine like an array in brackets, and the values are requests in the order of the source.

| Expected | What happens |
| --- | --- |
| a record | The names have to be the same (RECORD01, at the literal with the name that is missing, or at the name that is too much). Each value gets the type of its field as its expected type. |
| a union in which one member is a record with these names | as with this member alone |
| a union in which several are | Each member gets an `Attempt` of its own, with facts, exits and the log of writes put back after it. If exactly one fits, it is checked again and kept. Otherwise RECORD02 at the literal. The work of all of them counts. |
| a union with records, but none with these names | RECORD02 |
| nothing, or a type that is no record and no such union | Each value is typed alone, and the type is formed from the results. `null` or `[]` alone is CALL06. For another type the finding is that of any value that does not fit. |

Trials that find the names of spread fields and trials that check a member can nest inside each other. The record checker keeps the active probes in the order they began. Each completion discards the last probe. If a limit or an unresolved result stops the expression, it discards all probes still open in that expression, innermost first. The work and the reason for stopping stay.

The typed tree gets one row, `RecordValue`, with the values in the order of the source and the position of each field.

### A field that several members have

A `FieldStep` has one position in a class or record. For `x: Cat | Person` and for `T extends { name: string }` the position depends on the member or on the instance. The place gets one step for this:

`SharedStep { name, type, fields }`: the field with this name in the member that is active. `fields` has a row `MemberField { member, position }` for each member that is left at this place. The position is open for a member that depends on a type parameter, and only there.

- **Checked once.** The template is typed and verified with the step. For verify, two shared steps with different names are apart, and one with the same name is the same place. A shared step overlaps with a `FieldStep` below the same union if one of its rows has this member with this position. A position alone does not decide: in `{ a: int32, v: C } | { v: C, z: string }` the field `a` of the first member has the position that `v` has in the second one, and the two are different storage. The whole union overlaps with all of them. So a loan of `x.age` excludes a change of `x` and none of a neighbour.
- **Instances.** `instances/shared-fields` asks `signatures/relations/shapes` with the closed type. For a class or a record the step becomes a `FieldStep`. For a union it gets its positions. If two members have become one, they have one row. Nothing is selected again, and an instance cannot miss a field, because the bound was checked. An instance can have a row for a member that the test before it has excluded, if this member has the field too. That changes nothing.
- **`has` on a `T`.** In a template `Test { result, place, arms, shape, view }` carries the shape beside the arms. Only verification reads `view`, the type known at the place. An instance computes the arms from the closed type, clears `shape` and substitutes the type in `view`. Where the test holds, typing keeps the fact "has this shape" for the place, and `x.age` is a shared step. The closed type decides the test if all members of the place fit or none does. Then an instance contains only the side that runs ([part 5](05-generics.md), section 5): where nothing fits, the access is not in it, and neither are the functions, layouts and constants that only this side needs. A closed body has no `SharedStep` without a row: verify, evaluation, the layouts and the backends never ask for a position that is not there. In a template, verify concludes nothing about the arms from a `Test` with a shape: an owner that is there before the test is there in both blocks.
- **The fact of a shape.** Typing has one table of facts: a place and the type that is known for it. The fact that a `T` has a shape needs no second table. For each field of the shape it is a fact directly below the place of the field, `x.age` below `x`, and its type is the shape. So the present rules hold for it: a new value for `x` removes it, and after a join there is a fact only if there was one on all ways. If the shapes of the ways differ, the fact is their union, and the field can be read if each of them has it with the same type. It does not stand at the place of the field itself, because a test of `x.age` writes there, and the type in which the field is stored must stay known. The fact is written only if a member that is left depends on a type parameter. For all others `signatures/relations/shapes` has the answer.
- **One place for one storage.** In typing a field has its place by its name and not by its position. `x.v` is one place, whether it is read as the field of all members, after `is<A>(x)` or after `has`. So every write to it, every loan for change and every way through a loop ends what is known about it, under all of these names, and nothing has to compare two names of one storage. Two fields with different names are two places, also if they have one position in two members. If members have a field with one name and different types, what is known can come from another member. Then a read takes from it only what its own member can hold. What is known about `x.a` is gone after a join with a way on which `x` was another member.
- **Loans.** A shared step always leads to a value and never to a loan. A field that is a loan is not a part of a shape, so `has` does not see it.
- **Constants.** The place of a constant of a module keeps its shared step, and the step is resolved as in a slot.
- **Why one step and no `Choose` with a `FieldStep` in each arm.** Verify and the loans would see several sources for one read. Each read would be a branch in core, also on a target that needs none. The step is one place, and each target decides.

| Target | Cost of a shared step |
| --- | --- |
| JavaScript | none: `x.age` reads by name. Only if the members are stored in a wrapper, the wrapper is opened first, as for any member. |
| .NET, Mojo, Rust, a bound with a class or a record | none: a direct field |
| .NET, Mojo, Rust, a union | none if the field has the same offset in all members that are left. Otherwise one branch on the member for each read, or for each loan. The loan then has an address, and its uses have no branch. |

### A `switch`

`typing/statements/switches` checks the cases in their order and makes a chain of ordinary branches from them, so no later stage has a row or a file for `switch`.

- **Operand.** If a case tests a type, a shape or absence, the operand must be a variable, field or element with a known index that keeps its facts. Otherwise the finding is SWITCH04. With [value cases alone](#cases-with-a-value), any expression is evaluated once. Each case reads it with the facts that the cases before it have left.
- **Cases.** `is<T>` and `null` give the same `Tested` as `is<T>(x)` and `x === null`. Several cases with one body are joined as with `||`. The facts of the ways into a body are united, and what is left goes to the next case.
- **A parameter with numeric types as its bound.** `typing/statements/switches` keeps which of them the cases have taken. If the type that is left is this parameter and all are taken, nothing is left, and the last case is the last branch without a test. A test on a `T` alone gives no fact about the operand. A `T | null` is narrowed as with every type parameter, and what is left after the last case is again asked for the types that no case has taken.
- **`has`.** Outside of a `switch` an answer that is known is SHAPE01. In a case it is none: `has` can take every member that is left, and one that takes none is a dead case.
- **Dead cases.** A test that is known to fail, a case after which nothing is left before it, and such a `default` are SWITCH02. The finding names the first case before it that took a part of the same type, or for `has` a member with these fields. If the operand never had the member, it names none.
- **The end.** If something is left, there is one SWITCH01 for each member, with the text of its type: `{ x: int32 }`, `Cat`, `Box<T>`. If nothing is left after a case, this case gets no test at all: its body is the last branch. A `switch` with one body is a read of the operand and the body.
- **`break`.** The checker knows whether it is directly in a case. A loop ends that, and so does the body of an arrow.
- **Nesting.** The whole `switch` counts one level, whatever the number of its cases. A union can have hundreds of members, and the author has written one level.
- **No stage goes deeper with each case.** In core the next test stands in the block `no` of the one before it. A walk that called itself for each of them would need a stack as deep as the union is wide. So every walk over branches follows this chain in a loop, or keeps its own stack: `lowering/statements/lower`, `typing/branches/endings`, `typing/places/installation`, and all walks over core. The same holds for a backend: the last `Choose` in a block `no` is the next one of the chain, as in `else if`.
- **Why no row of its own in core.** Its walks have explicit stacks already and take a chain of any length. A row with many arms would need its own rules in verify, evaluation, the instances and each backend for the same facts.

### Bounds by shape

- **One shape for each type parameter.** `types/formation/bounds` keeps a record type for a parameter with a bound by shape. Its fields can have open types, as in `T extends { item: U }`. Several shapes in one bound are joined into one record. The same name with the same type is there once. With another type it is BIND01 at the second shape, related to the first one.
- **What is a bound by shape.** A record type written in the bound, or the name of an alias for one, also with type arguments. Whether an alias stands for a record is known only when the types are formed. So `signatures/inputs/kinds` lets an alias pass, and `signatures/contracts/contracts` decides when it collects the claims of the parameter: a record is added to the shape, an interface is a claim like one that is written with its own name, and everything else is KIND01.
- **The check.** Three places put a type in for a parameter: a written application in a declaration, a call or a construction in a body, and an instance. The first two fill the arguments into the shape and ask `signatures/relations/shapes`. Without the shape it is BOUND01 at the argument, related to the parameter. An instance asks nothing again, because its template was checked.
- **What `signatures/relations/shapes` answers.** A union has a shape if each member has it. Another type parameter has it if its own bound has these fields with these types, so `function g<U extends { name: string, age: int32 }>(u: U)` can call `label(u)`. The position of such a field is open, and that is the open position in a `MemberField`. An interface value, a function and an applied parameter `F<T>` have none.
- **Methods of an interface.** A method that implements another one can ask for the same fields or fewer, and not for more (IMPL02), as with the other bounds.
- **Two forms of a module.** Both files need the same shape for a parameter, compared through the counterparts of the types.
- **No type comes from a field.** The search for type arguments does not read shapes. `U` in the example above needs another input that names it.
- `typing/places/shared-fields` reads a field of a `T` as a `SharedStep` with one row whose position is open. The limits of what is permitted (limit 3) are checked there and in `typing/places/pattern-sources`.

### Taking a value apart

Two operations take a value completely and give its parts to slots. They cannot fail. Nothing sees a state in between, and no hook runs.

| Operation | Fields | Effect |
| --- | --- | --- |
| `Unpack` | value, parts | takes a record or an object of a class. `parts` has a slot for each field in the order of the layout. Every slot is an owner afterwards, because a class with a loan as a field is refused before. Loans inside of a part stay in it with their origins. |
| `UnpackList` | value, count, width, named, others | takes an array or a list and gives the elements that are there. `width` is the number of positions in the pattern, gaps included. `count` is the slot for the number of elements that a list had, null for an array. `named` has a position and a slot for each name. For a list the slot has the type `T \| null`, and `null` if the position is missing. `others.tail` is the slot of a list with the elements behind the last position. `others.skipped` holds the elements in gaps and, without a rest, those behind the last position, in their order. The checker uses a list even for an array. The slot can be absent when there is no language duty. Derive the remaining occupied positions from actual length, pattern and transfers even then. An absent slot does not waive physical destruction. |

- `value` is a `SlotId`. Lowering puts a constant in a temporary slot. A `Move` from a variable empties it before the operation, as in a call. An ordinary `move(row.file)` stays what it is and leaves a hole.
- Lowering opens a scope for the pattern, unpacks into temporaries in it, and then gives each name its value from left to right, with a default as in `??`. When the scope ends, it releases the parts that nobody took. The order is that of the slots from the last one to the first: for a record the reverse order of the fields, for a list `tail`, then `skipped`, then the names from the last to the first. If a default fails, the ordinary lists of the edge release the names and the parts. There is no new rule for releases, and FINISH02 comes at the end of this scope.
- **An assignment** keeps each part in a local without a name. The writes come after the last part, and each is an ordinary `Store`. The type of a place that stands opposite an element is found by a trial that leaves nothing behind, because the place is evaluated after the values.
- A nested pattern unpacks the temporary of its part when it is that part's turn.
- Whether a position of a list exists is decided when its turn comes, by the count and never by `null`: with a default a `Compare` and a `Choose`, otherwise a `Bound`, which fails like `values[2]`. For an array whose length is a type parameter, each part and each gap has a `Bound` against that length (`Expecting` in typing), which every instance proves or refuses. After that the element is moved out of its slot. So in `const [a = mark(), b] = move(xs)` with an empty list `mark` runs once before the error about `b`, and if it throws, that error wins. An element that is `null` stays `null`.
- The work is one pass over what is moved. A list gives its storage to `tail` where the target can do that. Nothing is removed from the front one by one. The rows are as many as the names and gaps in the pattern, whatever the length of the array is.
- **In the typed tree** a pattern is one statement: a `Sequence` with `open`, whose names belong to the block around it. `Unpacking` and `UnpackingList` give the parts to locals without a name, and each name is an ordinary `Declaration` that moves one of them, takes a loan or copies. So a default is the choice of `??`, a rest is a record literal, and no rule for a value is there twice. `Expecting` is the check that a position exists: against the count of a list, or against the length of an array if a type parameter gives it.
- **A place that is read in several parts.** A name or a path from a name through fields and elements can be read again for each part, with the facts that typing has for it. Each index must be known and require no bounds check. The value of any other expression gets a loan in a local without a name, so it is evaluated once.
- An array whose length is a type parameter is taken apart as well: the elements without a name go to `skipped` or `tail`, which are lists, and the positions are checked in each instance.
- **Inputs.** The input stays one slot at its position, with its written type and access. Its `SlotName` has no text, because the source has no name for it, and its origin is the parameter. The body begins with the statement of the pattern, whose names live around the block of the body. An owned input is moved into the operation that takes it apart, any other one is read in parts. So a name gets a loan or a copy of its part also if the input is lent for change. Types and calls in a default belong to the body and not to the signature, and so does a finding in the pattern.
- **Loops.** The item is a local without a name, and each round begins with the statement of the pattern. For an entry of a map there are two such locals, and `key` and `value` name one of them each. Any other name is FIELD04, a default PATTERN02, a rest PATTERN03, and a pattern of positions PATTERN01.
- Patterns on a place, on a map entry and on two sides of a list literal need no operation: they are `Borrow`, `Copy` and `Move` of `FieldStep`, `ElementStep` or of the single values.

### The order of inferred results

A type checker in `signatures` would be a second one, and `signatures` cannot import `typing`. So the result is found by the ordinary check of the body, and the driver `program/evaluation/prerequisites` decides when.

1. `signatures` forms the header without the result: parameters, inputs with access, bounds. `signatures/types/results` keeps the declaration as open, or reports why the result has to be written. An open result is a state of the work and never a placeholder type: `openResult(declaration)` says so, `parameter` and `receiverAccess` give the inputs, and there is no `CallableHeader` yet. `void` without a look at the body is set here.
2. `Needs` finds the names of functions in a body before it is typed. A function with an open result gives the step `NeedResult { site, id, proposed }`, beside `NeedType` for constants. A body that needs only a written result needs nothing. A name says too little: the call can have the wrong number of arguments, and `x.load()` can mean a method of another class. So every step that comes from a name is a proposal. It orders the bodies, so that a check seldom has to begin again, and it never reports. A call with another number of arguments than the function has inputs proposes nothing.
3. `NeedResult` first works through the needs of its own body. Then it checks the body in `typing` with an open result, over `HeaderTasks.view()`. `typing/rows/returned` gives the union and the `return` expressions of each member. The view ends. `HeaderTasks.completeResult` in `signatures/headers/headers` completes the header once with the signature from `signatures/types/results`. The body gets the conversions to the union. It is kept in `program/templates/sources` as for constants, so it is typed once and lowered once.
   - **Checked again.** After a finding elsewhere, or if a value was not there at the first check, a body is checked a second time. The result is open then too, although the header has it. Taken as a written one it would give a finding at each `return` that a `finally` replaces.
   - **`Returned { type, sources, ends }`.** `type` is complete for its declaration and not always closed: `wrap<T extends Copy>(x: T) { return x; }` keeps `T`, and a caller fills it in as with a written result. `sources` has the `return` expressions of each member as places in the syntax, never as rows of an attempt. `ends` says whether control can reach the end or return without a value. For an `async` function `type` is the inner result. Completing the header wraps it in `Task` once.
   - **Reached.** Typing alone decides which `return` is reached, also when a `finally` replaces one. Such a `return` gives no member and no conversion to the result. Its value is evaluated and waits in a result slot of its own type until it is replaced, as every pending value does ([Resources](../../../../../docs/language/RESOURCES.md)). So in core the slot of a `ReturnExit` has the type of the result only if the exit leaves the function.
   - **A callable type exists only with its result.** Until then the inputs are a list of types, and nothing with an open or an invented result is stored among the types.
4. **`Unresolved { site, declaration }` is a third outcome of typing**, beside a finding and a candidate that does not fit. Every use that needs the signature of an open function gives it: a call, a function used as a value (`const f = later;`), and both inside of an arrow, which has its own collector of results and no driver. It goes up through every trial to the attempt of the driver and keeps the place of the first use. It is no reason against a candidate, no CALL06 and no missing input of an arrow. A candidate that its ordinary inputs exclude does not ask for a result: a call checks the number of its arguments, that there are not too many written type arguments, and the types of its arguments first. If the function has type parameters, only these numbers are checked before, because its types are found with the whole signature. While the check ends, `reports.stopped()` holds as after a limit, so no stage says anything more. The driver ends the attempt: rows, substitutions, claims, annotations, the bodies of arrows, conversions and findings are gone. The work that it cost stays, and so does a limit that was reached. Types that are complete stay in the table, which says nothing about whether a program has them. The next check can find another open result. This goes on until the body is complete or a function on the active path is asked for again.
5. A proposal that is already active, or was left out of a circle before, is left out and is no circle. If the body of a proposed function has a finding, the body that proposed it goes on. If typing still meets an open result, the attempt ends as in point 4, the step is added without `proposed`, and the body is checked again from the start. There is no half-checked body that waits. The work of the dropped attempt counts.
6. Only a result that typing asked for is a circle: if its step is already active, and no proposal on the way can be left out, there is RESULT01 at the function, with the uses on the way, like the trace of CONST01. A circle that needs a value stays CONST02.
7. The header of a function without a written result keeps the `return` expressions with their types (`Headers.returnCount`, `returnAt`), so a finding at a caller can name them.
8. After the headers, the driver asks for all results that are still open in files in force, in the order of the source, also those of functions that nobody calls. A function whose body has a finding gets no result, and the bodies that need it are left out, as after a refused declaration.

The steps are a list and no calls inside calls, so the depth is limited by `work` only. Loops, instances and evaluation see only complete headers.

### The order of a call with arrows

The order of [part 5](05-generics.md#arrows-that-wait) stays. Step 4 is new:

1. Written type arguments.
2. Arguments that are no arrows. Numbers wait, also those in array literals.
3. The written parts of the arrows, and the unions that they decide.
4. **A round of arrows.** An arrow is ready if the types of its inputs are found, its result is not written, and the result of the parameter has a type that is not found. All ready arrows are checked, each for itself in an `Attempt` with its inputs and an open result. Each gives an equation between the type of its body and the result of the parameter. Then the unions again, and the next round, until none is ready.
5. The default types of the numbers, if something is still open. Then step 4 again.
6. What is open now is CALL06. Otherwise every arrow is checked as the argument.

- The arrows of one round do not see each other, so the order in the source has no influence. Two that disagree are a contradiction, and CALL06 names both.
- Step 4 stands before the defaults: `pick(1, () => int64(2))` with `pick<U>(a: U, call: () => U)` gives `int64`.
- A type finding in the body during step 4 is reported as the finding of the body, without a CALL06 beside it. With several candidates it removes the candidate, as in every trial.
- `typing/context/trials` keeps the type found, by arrow, types of its inputs, and types and known values of the names from outside. The known value is a number, a text or `null`, and is part of the key. Without this, arrows inside arrows would be checked twice at each level, which doubles with the depth. With it the number of checks of the innermost body grows with the depth and not faster.
- A body is checked with the facts that hold before the call. In a loop the type can change from round to round as every other type does, and LOOP02 stays as it is.

### Constants of a module by pattern

`const { a, b: [c = 1] } = value;` in a module gives one declaration for the whole and, behind it, one for each new name. The names have no parent, because they are no members, and `Syntax.patternOf` leads from a name to its whole. The whole has no name: no module can export it, and `Program` does not have it.

- **Names.** Outside of the pattern and in the value a name means the constant. In a default it means the part that was taken before, as in a function. So `const { a, b = a } = value` is no circle, and `const { a } = f(a)` is one.
- **Types and values.** `typing/bodies/fragment` takes the value apart as a function does and gives a record of all new names. The type of each constant is the type of its field, and its value is the value of that field. So the pattern is checked once and evaluated once, with its defaults, and a finding in it appears once.
- **Order.** Every step for the type or the value of a name is the step of the whole. A circle through a name is one through the whole, and its finding stands at the pattern. The value of a name that a static argument needs is the value of its field.
- **After a finding** in the pattern, none of its names has a type, and what mentions one of them is not checked.

## 10. Targets

Every target has one layout for each closed record type, with the same type and positions wherever it is used, also in another module. `Program` has no open step and no open result. A backend compares members and never fields.

| | A record is |
| --- | --- |
| JavaScript | a plain object with the names of its fields as own properties, also `__proto__` and `constructor`. A copy is a copy of the nested records too. If two members of a union look the same, such as `{ x: int32 } \| { x: float64 }`, the member is stored beside the value, as for other members that look the same. An exported function with such a union is refused at the entry, because a caller outside cannot say which member they mean. |
| .NET | one generated value type for each closed record in the program. The limits for the size of a value are those of its own design. |
| Mojo, Rust | one generated struct for each closed record, in a place that all modules can import |

## 11. Files

Each file has one subject. The files of the ordinary forms call them, and [part 0](program/checked-program.md) has the rows of core.

**Syntax and names**

| File | Owns | Excludes |
| --- | --- | --- |
| syntax/expressions/records | the name of a field in a literal, also `{ name }`. `syntax/grammar/types` reads record types, `syntax/expressions/expressions` the values of the fields. | patterns |
| syntax/nodes/parts | the rows of a pattern: its parts, the rest, a gap, a new name | reading them |
| syntax/expressions/destructuring | grammar of a pattern in declarations, inputs and loops, and of the places on the left of an assignment | what it takes |
| syntax/grammar/switches | grammar of the cases of a `switch`. `syntax/declarations/statements` reads the bodies. | which members a case has |
| names/declarations/destructuring | the names that a declaration or a pattern makes | from where each can be used |
| names/declarations/fields | a field stands once in a record type, a literal and a pattern | types |
| syntax/grammar/pattern-names | the new names of a pattern, without those inside a default | what they mean |

**Types and signatures**

| File | Owns | Excludes |
| --- | --- | --- |
| types/domains/steps | one step of a path of loans, and the record types of the source with their sets of names | the type of a field |
| types/rows/records | the sets of names of record types, the order of the names, and the position of a name | the types of the fields, classes |
| signatures/relations/shapes | the public field of a type by name, whether a type has a shape, and the members of a union that have it | narrowing |
| signatures/relations/constructor-bounds | whether a type constructor accepts what `typefn<[…]>` permits, and whether an argument of `F<X>` fulfils its entry | what a bound is, which is in `signatures/inputs/kinds` and `signatures/contracts/contracts` |
| signatures/relations/shape-bounds | whether the types that stand for type parameters have the shapes of their bounds | where a shape comes from, which is in `signatures/contracts/contracts` |
| signatures/types/results | which results can be inferred, why others must be written, the inferred callable type | checking a body, completing a header |

**Typing**

| File | Owns | Excludes |
| --- | --- | --- |
| typing/expressions/records | record literals, and the choice of a member of an expected union | the identity of a record |
| typing/places/shared-fields | `has`, the fact of a shape, and a field that all remaining members have | which fields a type has |
| typing/statements/value-cases | the value of a case, SWITCH05, values that stand twice, the local for the operand | members of a union |
| typing/collections/record-parts | the fields that `...` gives to a literal, and which of them are replaced | the literal itself |
| typing/statements/switches | the members left for each case, missing and dead cases, facts of each body | ways out of a body |
| typing/places/pattern-sources | whether a pattern has a place or a new value, which types have such parts, and which can be taken apart | order |
| typing/patterns/bindings | which part goes to which name or place, with defaults and rest | writing to a place |
| typing/patterns/steps | the statements of a pattern, the values that are kept between them, and the two sides of a list literal | parts |
| typing/patterns/records | the record of a rest, and that of the names of a module | |
| typing/patterns/elements | the elements that a pattern takes by position, from a place and from a new value | names, defaults |
| typing/collections/introductions | a new name in a body with its first value | patterns |
| typing/statements/pattern-assignments | the destinations after all parts, and a place that is there twice | taking parts |
| typing/places/return-places | the `return` expressions that a place does not take | the finding |
| typing/rows/returned | the types of the returns that count, and the error for a mixed function | when it is asked |
| typing/calls/arrow-results | rounds of arrows and their equations | trials between candidates |

**Core and what follows**

| File | Owns | Excludes |
| --- | --- | --- |
| core/operations/parts | `Unpack`, `UnpackList` | `Split`, which is in part 17 |
| lowering/expressions/records | building a record from its fields, and reading the fields of a source | which fields a source gives |
| lowering/statements/patterns | lowering `Unpacking`, `UnpackingList` and `Expecting` | typing defaults, computing releases |
| instances/shared-fields | positions of shared steps, and the arms of a `has` in an instance | |
| verify/obligations/parts | distributing the supports of a source to its parts | the release lists |
| evaluate/operations/parts | running the two operations, `Split` and advancing an iteration | |

How the grammar tells the forms apart:

- `{` is a block at the start of a statement and after `=>`, and a record where an expression is expected.
- An assignment to parts begins with `[` or `({`, and `=` follows the closing bracket. The statement grammar looks ahead for it, so no expression is read a second time as a pattern. The destinations are read as expressions at once.
- `({ a, b }: P) =>` and `([a, b]) =>` are the inputs of an arrow. The look-ahead passes only over what a pattern can have before a default. A default already proves that the brackets are a pattern. Each token is seen once for each pair of parentheses.
- A default is a complete expression, also with an arrow that has a block. `syntax/declarations/statements` gives its reader for that to `syntax/expressions/destructuring`, because blocks belong to it.
- The scanner counts the open braces. Recovery after an error starts from this count, because braces now also stand in types, expressions and patterns.
- A name in a pattern has a node of its own, which a use of the name leads to, as it leads to a `const` with one name. The names of an input are in one region with the body.
- A body of a `switch` is a block without braces, so it has a scope like any block.

`syntax/nodes/pattern` belongs to regular expressions, `types/relations/patterns` and `typing/values/patterns` to `is`. So the patterns of this part are called destructuring in `syntax` and `names`.

Who else knows of these forms:

- `program/evaluation/prerequisites`, `program/templates/dependencies`, `program/templates/needs` and `program/templates/sources` order the bodies whose results are inferred, and `program/evaluation/constants` the constants of a pattern.
- `core/storage/layout`, `program/types/layouts`, `program/types/contents` and `program/types/type-text` have records in `Program`, and `signatures/relations/counterpart` compares them in the two forms of a module.
- `program/loans/place` and `program/loans/scan` read the shared step and the two operations.
- For JavaScript, [part 1 of the target design](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/lld/01-output.md#1-directory-structure) names the files for the form of a record, the shared step, the two operations, the check of an entry and the declarations of exported records.

## 12. Codes

| Code | Rule |
| --- | --- |
| RECORD01 | the fields of a literal are not those of the expected record: the field that is missing or too much |
| RECORD02 | no member, or more than one, of an expected union fits a literal |
| SHAPE01 | a `has` with a known answer, outside of a `switch` |
| SHAPE02 | the type of a `has` is no record type |
| SWITCH01 | a member without a case |
| SWITCH02 | a case or `default` that nothing can reach, related to the case that took the members |
| SWITCH03 | `break` directly in a case |
| SWITCH04 | a case tests a type, a shape or absence and the operand is neither a variable, a field nor an element with a known index. Name all three in the message. |
| SWITCH05 | a case is no `is`, no `has`, no `null` and no known number or text |
| PATTERN01 | the value has no such parts: a union, a type without a bound by shape, a pattern of names for an array |
| PATTERN02 | a default that is never used, a rest without a field, or a pattern of a module that gives no name |
| PATTERN03 | the value cannot be taken apart: a class of the platform, a hook, `@reference`, a field with a loan, a type parameter, a rest of something that is lent, or a written type `mut<…>` for the whole |
| RESULT01 | the result has to be written, with the reason, or the circle |
| RESULT02 | some ways give a value and others end without one |

Existing codes stay for what they already mean: BIND01 for a name twice, FIELD04 for a field that is missing, INDEX01, BOUND01, BODY04, CALL06, ARROW01, FINISH02, MOVE02, SUSPEND03, SYN03 for a form that is not in the grammar.

## 13. Not included

Records as options of a library function; conditions on a case; patterns in a case; a `switch` that gives a value; shapes with methods; `{}`; optional and `readonly` fields; results for functions that others see.

## 14. Proof

The cases are in `test/cases/corpus`, in the groups `records`, `results`, `unions` and `closures`. Required are:

- **Identity:** another order, aliases, type parameters, escapes in names, two modules, two names whose order differs between UTF-16 and Unicode, members that become one in an instance.
- **Literals:** each expected form, no fitting and two fitting members, one evaluation in spite of two attempts, a failure at every field with a trace of the releases.
- **`has` and common fields:** positions that differ between members, a class with a private field before the public one, a field of another type, both errors for `has`, the same tests with `is` and `=== null` accepted, one generic function whose guarded access has an instance with a record, one with a union of which only one member fits, and one with `int32`, a loan of a common field during a change of the whole and of a neighbour.
- **Bounds:** each limit of Limit 3 refused, a union as the argument, a member that does not fit, a bound with another parameter.
- **`switch`:** missing, dead and empty cases, groups, `has` as the last case, `break`, `continue`, `return` through a `finally`, a move in one case and a read after the `switch`, loops, async functions and generators.
- **Values as cases:** each number type and texts, constants of another module, a negative number, a text with escapes, a value twice in two spellings, NaN, `null` before and after a value, an operand that counts its evaluations, an operand that a body changes, a missing `default`, a jump to a label, 1 000 cases.
- **`...` in a record:** a lent and a moved source, a field with an owner that is replaced and one that is not, a replaced field with another type, two sources, an expected record and an expected union, a class with a private field and one with a hook, a value after the source that throws, with a trace of the releases.
- **Patterns:** each row of the table in section 7 with a copied, a lent and an owned part; three owners and a failure at every step of taking, default, destination and release; a list that is too short after a default that runs and after one that throws, also nested; a class with a loan as a field, whose referent must not change its owner; an element that is `null` and one that is missing; exchange of numbers, of two types, of owners with `move`; `[i, a[i]] = [1, 9]`; an array of 100 000 elements with one name; a list of 100 000 elements with a rest in time that grows with the length.
- **Results:** each rule and each reason of section 8, circles through functions, methods and constants, both orders of the source, private methods with the same name in other classes, a function that calls itself and gives nothing, `finally`, forms with a private function, a chain of 10 000 functions.
- **Arrows:** `map` with a result of another type, two arrows in one round, an arrow that needs the result of another one, one before the default of a number, each reason for CALL06, overloads, eight arrows inside each other within a fixed number of checks.
- **Limits:** each new amount of work at the limit and one above it.
- **Every target:** the same results and traces, and the cost of a record against a class with the same fields, of a common field against a direct one, and of an exchange against one with a third variable.

## 15. Reasons for the limits

1. **How far patterns go** (limit 1, section 7): declared names, positions in arrays, lists and slices, one owned rest with a single destination. A field uses the default for `null`, an element only for a missing position. Everything in the examples of section 7 works. Not possible: `const [a, b] = numbers()` with a generator. Without the limit, patterns also need a rule for closing a sequence early.
2. **Where the result is written** (limit 2, section 8): for exported functions, public methods, overloads, functions without a body, generators, operators, loans and fields declared as loans, results that need explicit origins, and `main`. `function area(s: Shape) { … }` works, `export function area(s: Shape) { … }` asks for `: float64`. Without the limit, another module or a file for all targets would have to read bodies, and a change inside a body could break a caller.
3. **What a bound by shape permits** (limit 3, section 6): reading. `const { name } = value` works for `T extends { name: string }`. `const { name } = move(value)` does not: a `T` can have a `@drop` or a field that has to be finished. A check for each instance would give the error for the caller's type inside a function that somebody else wrote.
4. **A class that is `@reference` cannot be taken apart** (section 7). Such an object is meant to be one thing with an identity. A method can still give its parts away.
5. **`is` and `=== null` with a known answer stay accepted** (section 4). Only a `has` with a known answer is an error.
