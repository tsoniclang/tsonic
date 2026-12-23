# 20. Records, shapes, `switch`, destructuring, inferred results

[Index](README.md) · [High-level design](../HLD.md) · [Iteration and async](15-iteration-and-async.md)

State: approved by Jeswin on 2026-12-23 for the pull request of parts 13 to 19. In review with Codex, not built.

Every form is valid syntax of TypeScript. A **shape** `{ name: string }` has two meanings. As a type it is a record with exactly these fields. In `has` and in a bound it means: has at least these public fields, with exactly these types.

## 1. Record types

    type Person = { name: string, age: int32 };
    type Pair<A, B> = { first: A, second: B };

- Two record types are the same if they have the same names of fields with the same types. The order does not matter. `type` gives a shape a name and makes no new type.
- Nothing is converted: one field more or less, or another type of a field, is another type.
- A field has any type that can be stored. A field that is a loan is refused at first.
- Refused: `{}`, optional fields, `readonly`, methods, index signatures, names in quotes, and a record that contains itself (SIG06 as for classes).

## 2. Literals

    const a = { name: "jeswin", age: 55 };
    function person(name: owned<string>, age: int32): Person { return { name: move(name), age }; }
    const make = (): Person => ({ name: "x", age: 1 });

- If a record type is expected, each value is checked against its field. Otherwise a value has the type that it has alone: `55` is `int32`, `1.5` is `float64`. `null` alone needs an expected type.
- If a union is expected, the members with the same names of fields are tried. Exactly one has to fit.
- The values are evaluated in the order in which they are written. If one fails, the earlier ones are released in reverse order.
- Refused: a name twice, `...x`, computed names, names in quotes, methods.

## 3. Ownership

- A record has one owner and is moved or lent like a class. Its fields are read, lent, moved out and restored as public fields of a class are. They change only through `let` or `mut`.
- It is `Copyable` if all fields are, and is copied implicitly if all fields are. Whether it can go to another thread, and whether it has to be finished, follows from the fields too. Nothing is declared.
- The fields are released in the reverse order of their names. **Reason:** the order in which they are written is not part of the type.
- A record is no class and implements no interface. `===` does not compare two records. There is no `a["name"]`.

## 4. `is` and `has`

    if (has<{ age: int32 }>(x)) console.log(`${x.age}`);

- `is<T>(x)` asks for exactly the member `T`, as today. `has<{…}>(x)` asks for a member with at least these public fields with exactly these types: a record or a class. An interface value, a function, a number or a text has no fields.
- The members that fit are known to the compiler. A program compares only which member the value is. Nothing looks at fields while the program runs.
- After the test, `x` has the members that fit, and in the other branch the others. A field that all members left have with the same type can be used without another test. The place of the field can differ between the members, so this is a selection by the member.
- A test that no member can meet is an error, and so is one that every member meets. In generic code the answer is found for each instance, and these two errors are not reported.
- A private field does not count, also inside of its own class.

## 5. `switch`

    switch (x) {
        case is<Cat>:
        case is<Dog>:             return "a pet";
        case has<{ age: int32 }>: return `${x.age}`;
        case null:                return "nobody";
        default:                  return "something else";
    }

- A case is `is<T>`, `has<{…}>` or `null` (`undefined` is the same). There are no cases for numbers, texts or truth values.
- The operand is what `is` can narrow: a variable or a field. For another expression the message proposes a `const`.
- The first case that fits is taken. Inside, `x` has only the members that are left for this case. Several cases in a row with one body have the members of all of them.
- Every member has a case, or `default` stands at the end. A member without a case is an error that names it. A case or a `default` that nothing can reach is an error.
- Each body is a scope and does not go on into the next one. `break` directly in a case is an error, because it could be meant for the loop outside. `continue` belongs to the loop. A loop inside a case has its own `break`.
- If every case returns or throws, the end of the `switch` is not reached.

## 6. Bounds by shape

    function label<T extends { name: string }>(value: T): string { return copy(value.name); }

- A record or a class fits if it has these public fields with exactly these types. A union fits only if each member does. The bound is checked at each application, and a body can use exactly the fields of the bound.
- A field that a class declares `readonly` fits, so a body can only read fields through such a bound, lend them for reading, copy them, or move them out of a value that it owns.
- A bound can have interfaces beside it: `T extends { name: string } & Copyable`.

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
| a new value: a call, a literal, `move(x)`, `copy(x)` | it owns its part. Parts without a name are released after all names have their values. |
| a variable, a field, an input that is lent, an element in a loop | a loan of its part, for reading. A part that is copied implicitly is copied. With `let` each part has to be one that is copied implicitly. |

- **Records and classes:** the public fields. A class with `@drop` or `@finish` cannot be taken apart by moving. A type parameter gives the fields of its bound by shape. Without such a bound it is an error.
- **Arrays, lists and slices:** by position, with gaps. The positions of an array `T[N]` are checked by the compiler. A list that is too short fails as `values[2]` does, unless the element has a default.
- **Default:** for a field, it is used if the field is `null`, and the name then has the type without `null`. For an element, it is used if the position does not exist. It is evaluated only if it is used. A default for a part that can never be missing is an error.
- **The rest:** `...others` is a record of the public fields without a name, `...tail` a list. Both own their contents, so they need a new value on the right. The rest stands at the end.
- **Order:** the right side is evaluated once, then the parts from left to right with their defaults. An assignment takes all parts first and then assigns from left to right, so `[a, b] = [b, a]` exchanges the two. If a step fails, everything that was taken is released.
- **Places:** `const`, `let`, assignments, inputs of functions, methods and arrows, and loops. An input keeps its written type and access.
- **Refused:** a union or a type with `null` (test it first), computed names, and names in quotes.

## 8. Inferred results

    function load(full: boolean) {
        if (full) return { name: "jeswin", age: 55 };
        return null;
    }                                   // { name: string, age: int32 } | null

- The result is the union of the types of all `return` expressions, each once. Each expression is checked without an expected type. For an `async` function the result is a `Task` of it. Without a value it is `void`.
- A function in which some ways give a value and others end without one is an error.
- The result has to be written for exported functions, public methods, a function whose result depends on itself (also through others), functions with several declarations, generators, functions without a body, and a result that is a loan. The message says which one it is, and which type was found if there is one.
- Arrows stay as they are.
- A message about a wrong use at a caller names the `return` expressions that gave the members.

## 9. Targets

| | A record is |
| --- | --- |
| JavaScript | a plain object with the names of its fields, also for a caller outside |
| .NET, Mojo, later Rust | one generated type of values for each shape, with fields that are read directly |

## 10. The frontend

| Stage | Does | Does not |
| --- | --- | --- |
| syntax | record types, literals, patterns, `switch`, a function without a result | say what a name means |
| types | the record type with its fields in the order of their names, equality, substitution, union | know a literal |
| signatures | bounds by shape; results that are found, in the order in which functions need each other, with an error for a circle | read a body for a function whose result is written |
| typing | literals, `has`, narrowing, `switch`, patterns. A pattern becomes reads of fields and elements, a `switch` becomes tests of the member. | make a second way for either |
| core, verify | nothing new for patterns and `switch`. A record is made and taken apart like a class without a constructor. | know shapes |
| program | one layout for each shape | |

The files get their names here before they are written. No file mixes two of these subjects.

## 11. Not included

`JSON.read<Person>(text)`; records as options of a library function; conditions on a case; patterns in a case; a `switch` that gives a value; shapes with methods.

## 12. Proof

Cases for each rule and each refusal above; equality of shapes with another order, through aliases and type parameters; the order of evaluation and release with failures at every step; a field that lies at different places in the members; `switch` in loops, async functions and generators; exchange of two elements; circles of inferred results; the same output on every target. A record has no cost over a class with the same fields, measured on each target.
