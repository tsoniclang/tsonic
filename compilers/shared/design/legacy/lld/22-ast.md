# 22. Code as data: the AST

[Design index](README.md) · [Generics](05-generics.md) · [Evaluation](07-evaluation.md) · [Iteration and async](15-iteration-and-async.md) · [Records and patterns](20-records-and-patterns.md)

Evaluation runs in the compiler, so a target has nothing of it.

`ast` gives code as data while the compiler runs. This part says what the data is, how it is made, and where a program can have it. How `code` makes a function from a text is in part 23.

Three programs decide what is in it: JSON, XML, and conditions for SQL. What none of them needs is not there.

## 1. Files

| File | Owns | Must not |
| --- | --- | --- |
| signatures/descriptions/graph | bind and validate the public graph schema at the ast request | provide a private source file |
| types/rows/described | what an evaluation can ask about a type: rows for classes and unions, and for each call of `ast` whose AST it is | know a declaration |
| signatures/descriptions/described | which types an AST can show, the path to the first one that it cannot, and the rows of the others | make nodes |
| signatures/descriptions/slash | whether a registered slash function has the shape that part 26 gives under "Package profile and slash literals", and the payload of its answer | run it |
| signatures/descriptions/described-order | the order of the members of a union | use the number of a type or of a file |
| signatures/types/ast-types | which types lead to an AST (section 7) | look at the body of a function |
| evaluate/operations/describe | the objects of a node, from a type or from rows | decide what is permitted |
| names/bindings/quoted | which parameters are `ast` parameters, and from a position in the signature to the written parameter and back | know a type |
| typing/calls/quoting | which arguments of a call are arrows for `ast` parameters, and what the types that they write say about the type arguments | decide by the body of the arrow |
| typing/values/quotations | the arrow of an `ast` parameter, from the typed expression to rows | run or lower the arrow |
| typing/bodies/compiling | which expressions and types stand only where the compiler runs code | ask what is reached |
| types/formation/quotations | the rows of such an arrow, and the same rows with the types of an instance | hold an arrow that somebody can call |

## 2. The classes

The classes and unions belong to `common:ast`. Constructors for graph
nodes are private to the graph module. Expose fields read-only, including
their lists. Their ordinary classes and records admit the same `is`,
`switch` and loop checks as any other data.

| Attempt | Finding |
| --- | --- |
| `new ListType(…)` | a private constructor |
| `t.fields.clear()` | ACCESS01 |
| `move(t.fields)` | MOVE01 |
| `const { fields } = move(t)` | PATTERN03 |

**Reason for `@reference`:** a node contains nodes, and a class cannot contain itself as a value (SIG06). A node has one owner and no copy. A library lends it: `const left: borrow<ExpressionAst> = e.inputs[0];`. A `TypeReference` is copied by itself, so it can go into any list. Each `ast<T>()` and `ast(r)` makes nodes of its own, so two of them live and end independently. Inside of one tree each node has one place: a field in `ClassType.fields` and the same field in `missing` are two nodes with the same contents.

**A type**

    class TypeReference implements Copy {
        same(other: TypeReference): boolean;
    }

    type TypeAst = BasicType | ListType | ArrayType | UnionType | RecordType | ClassType | LaterType;

    @reference class BasicType { readonly name: string; }   // "boolean", "int8" … "float64", "char", "string", "null"
    @reference class ListType { readonly element: TypeReference; }
    @reference class ArrayType { readonly element: TypeReference; readonly length: uint32; }
    @reference class UnionType { readonly members: TypeReference[]; readonly absent: boolean; }
    @reference class RecordType { readonly fields: FieldAst[]; }
    @reference class ClassType {
        readonly fields: FieldAst[];         // the public ones
        readonly construction: ConstructorAst | null;   // null: it cannot be built from its public fields
        readonly hidden: boolean;                       // there are private fields
        readonly drop: boolean;                         // it has a method with @drop
        readonly finish: boolean;                       // it has a method with @finish
        readonly arguments: (TypeReference | null)[];   // the ones of a generic class, in the order of the declaration
        sameDeclaration(other: ClassType): boolean;     // both come from one class, whatever their arguments are
    }

    @reference class FieldAst { readonly name: string; readonly type: TypeReference; }
    @reference class ConstructorAst { readonly inputs: InputAst[]; readonly missing: FieldAst[]; }
    @reference class InputAst { readonly name: string; readonly type: TypeReference; readonly owned: boolean; readonly rest: boolean; }

- `UnionType.members` does not contain `null`; `absent` says that it is one. `string | null` has one member. **Reason:** a text needs a type parameter for each other member, and `null` is a word of the language.
- The type is the closed one, with equal members joined. `R<A> | R<B>` with one record behind both is a `RecordType`.
- `construction` is there if the constructor is public, and each of its inputs has the name and the type of a public field, each field at most once, and is not `mut`. If a class has [several constructors](../../../../../docs/language/OVERLOADS.md#several-constructors), it is the one of them that gives the most fields, and null if two give equally many. So their order in the source has no meaning. `inputs` has the order of the constructor. `missing` has the public fields that no input gives. A library that reads a value back has to refuse a class with something in `missing`, with something `hidden`, or say what happens to it. The constructor is a function of the user and can store another value than it gets.
- `rest` is true for an [input for the remaining arguments](17-arrays.md#10-an-input-for-the-remaining-arguments). Its type is that of the array, so a text for `code` has to write `new Bag(...items)` for it and `new Bag(items)` for an ordinary list.
- A flag says that something is there and never what it is called. No node has a name of a class, of an alias, of a private field or of a hook, and none has a position in a source.
- `arguments` has one entry for each parameter of the class and is empty for a class without parameters. An entry is `null` if the argument is a number, as in `Vec<3>`, or a type that section 4 does not show, such as a function. Such an argument is no finding by itself. A shown argument belongs to the graph like the type of a field. **Reason:** a library recognises a container by its class and has to know what it contains, although the fields that hold it are private.
- `sameDeclaration` compares the resolved class. An alias, a re-export and other arguments change nothing. Two classes with one name in two modules are different. Nothing gives a name or a number of the class. A library asks with a class of its own program:

      const sample = ast<Map<string, boolean>>();      // the class to look for
      if (is<ClassType>(type) && is<ClassType>(sample) && type.sameDeclaration(sample)) {
          const value = type.arguments[1];              // the V of Map<K, V>
      }

  This holds for a class of any package in the same way. The compiler knows no table class.

**An arrow**

    @reference class FunctionAst { readonly inputs: TypeReference[]; readonly result: ExpressionAst; }

    type ExpressionAst = InputRead | FieldRead | WrittenValue | OperationAst | LaterExpression;

    @reference class InputRead { readonly position: uint32; readonly type: TypeReference; }
    @reference class FieldRead { readonly object: ExpressionAst; readonly name: string; readonly type: TypeReference; }
    @reference class WrittenValue { readonly text: string; readonly type: TypeReference; }
    @reference class OperationAst { readonly name: string; readonly inputs: ExpressionAst[]; readonly type: TypeReference; }

- `type` is the type at this place, after narrowing. In `u => u.score !== null && u.score > 0` the first `u.score` is `int32 | null` and the second one `int32`.
- `InputRead` has the position of the parameter and not its name. `(u, p) => u.age >= p.limit` reads the inputs 0 and 1, whatever they are called.
- `WrittenValue.text` is what `${x}` gives for the value: digits, `true`, `null`, or the characters of a text without quotes. The type tells `null` from the text "null". A minus before a written number belongs to the value, so `-128` is one value, and `-0.0` is `-0`. The type of a written number is the one that its place gives it: in `u.score > 1` with a `float64` it is `float64`.
- Brackets are not a node. The tree has the order already.

## 3. The operations of an expression

`OperationAst.name` is one of these. The checker selected the operation, and the types of the inputs say for which kind of value. The sign in the source is not in the node.

| Name | Written | Inputs |
| --- | --- | --- |
| `equal`, `different` | `===`, `!==` | two of one basic type, or one that can be `null` and `null` |
| `less`, `lessOrEqual`, `greater`, `greaterOrEqual` | `<`, `<=`, `>`, `>=` | two numbers of one type |
| `and`, `or`, `not` | `&&`, `\|\|`, `!` | `boolean`. The second input of `and` and `or` is evaluated only if it is needed. |
| `add`, `subtract`, `multiply`, `divide`, `remainder`, `negate` | `+`, `-`, `*`, `/`, `%`, `-` | numbers of one type, with the overflow and the division of that type |
| `convert` | `int64(x)` and the other number types of the language | one number. The result is the type of the node. The function that the name leads to decides: with a function `int64` of the file it is a call of a function. |
| `coalesce` | `??` | one that can be `null`, and the value in its place, evaluated only if it is needed |
| `join` | `+` | two texts |
| `contains`, `startsWith`, `endsWith` | the members of `string` | two texts. The second one is plain text, so `%` and `_` in it are letters. |

Everything else is a finding: a call of a function, an operator that a class defines, `is`, `has`, `? :`, bitwise operators, explicit checked arithmetic, an element of a list or a map, `new`, a nested arrow, `await`, a template text, and every other member of a basic type. `upper` and `lower` are left out because no database has the same rules for all letters.

A field that all members of a union share, as in `x => x.a` for `{ a: int32, b: int32 } | { a: int32, c: int32 }`, is AST04 until a test has left one member. **Reason:** a `FieldRead` belongs to one class or record, and here it would be more than one.

A library has to keep the meaning of each operation or refuse it. The document of the library for SQL says how it treats `null`, overflow, division and the order of texts.

## 4. Which types it shows

The list is closed, and holds for everything that a reference can lead to. `ast<T>()` follows the public fields, the members, the elements, the keys and the values of `T`, each closed type once, before it makes a node. So a reference that a library has always leads to a type that can be shown, and `ast(reference)` has no finding.

| Type | Shown |
| --- | --- |
| `boolean`, all number types, `string`, `null` | yes |
| `T[]`, `T[N]` with every length, also 0 | yes |
| ordinary table class | ordinary ClassType graph, including its closed arguments. |
| unions, records | yes |
| a class of the program or of a Tsonic package, also one that is not exported, and with static arguments such as `Vec<3>` | yes |
| a class with `@reference` | no: it is an identity, and a copy of its data would be another one |
| a class of the platform (`declare class`) | no: nothing says what it contains |
| an interface, a function, `Slice`, and everything else that holds a loan | no |
| `Task`, `Sequence`, `AsyncSequence` | no |
| `Error` and raw machine carriers | no |
| `void`, `never` | no |

- Private fields are not followed, with one exception: a loan is found in them too, at any depth. A function and an interface count as a loan there, as everywhere in the language: their type does not say whether they hold one. A class with `@reference` holds none. The finding names the public path up to the class and says that a loan is inside of it.
- An argument that no public field uses is not followed: `Box<Task<int32>>` with only `n: int32` is shown.
- A class cannot contain itself as a value, also with `| null` (SIG06). A type that contains itself does so by a list or a map, as in `class Menu { title: string; children: Menu[]; … }`, and is shown. A class with `@reference` that is linked to its own kind is not shown, like every other one with `@reference`.
- The search through the types is paid before a node is made: one unit for each distinct closed type and one per field of a record or class, member of a union, element type of a list or array, and key or value type of a map. Count each such position even when its type has already been seen. Pay separately for preparing the order and for each comparison. One type that is asked for can lead to as many closed types as the project can have instances (the limit `instances`). The number belongs to this one type, so it does not depend on what else the project asks for, and what was found before is not a reason for another answer. The next type is AST06 at the class that leads to it: "the limit for types was reached while following …", with the first types of the way. Without a class, as in `ast<{ a: int32, b: string[] }>()`, it is at the type that was asked for or at the parameter of the arrow, with the path, as AST02. Show at most the first eight steps of a path and relate at most its first three distinct classes. The finding does not say that there is no end. A class without an end, such as `class Grow<T> { next: Grow<T[]>[]; … }`, is refused where it is declared (SIG12). `class Stable<T> { children: Stable<int32[]>[]; … }` comes once with a larger argument and then with the same one, so it is shown.
- If several types are not shown, the finding names the first one. The search goes through a type before the next one, in the order of section 5.

## 5. The order

An order that a library sees is the same for every target, every order of files and every name of an alias. For a class with a file for a target, [part 13](13-modules.md#4-the-file-of-a-module) preserves its declared name, public field order and constructor input names. The class may reach that file through a named re-export. Order the resolved class by the package and logical path of its common declaration through the same correspondence used for signature comparison. This applies also to direct uses of the implementation class. The one exception to "the same for every target" is `hidden`, because private fields can differ.

- **Fields of a class:** as they are declared.
- **Fields of a record:** by their names, in the order of the numbers of the characters. That is their order in the layout ([part 20](20-records-and-patterns.md)).
- **Members of a union:** `types/rows/unions` puts them in the order of their numbers, which depends on what the compiler has met first. The AST never shows it. `signatures/descriptions/described-order` compares two types so:

1. The kind: basic, array, list, record, class, union.
2. Basic types: `boolean`, `int8`, `uint8`, `int16`, `uint16`, `int32`, `uint32`, `int64`, `uint64`, `int128`, `uint128`, `float16`, `bfloat16`, `float32`, `float64`, `char`, `string`, `null`.
3. Arrays by element, then length. Lists by element. Ordinary table classes use the class rule.
4. Records by the names of their fields one after the other, a shorter list first, then by the types of the fields.
5. Classes by the package, the logical path of the module, the name of the class, and then the arguments from left to right. The package is the text that the target gives to the installed copy ([part 21](../../../../../cli/command/design/21-command.md)): its name, its version, and its place if a program has two copies with one version. A static argument is compared by its value, `false` before `true`. The fields of a class are never opened, so the comparison ends also for a class that contains itself.
6. Unions by their members in this order, one after the other, a shorter list first, and then the one without `null` before the one with it. `(int32 | null)[]` stands before `(int32 | string)[]`, because `int32` alone is the shorter list. `null` decides only between equal lists.

All arguments of a class are compared, also one that no public field has: `Key<int32>` stands before `Key<string>`, although both show only `n: int32`. A library gets the order and no reference to such an argument.

The comparison knows no other kind of type:

- For a pair of members the first part in which they differ decides. If one of the two there has a kind that is not in the first row, the pair cannot be decided. Equal parts are skipped, also of such a kind: `Pair<Task<string>, int32> | Pair<Task<string>, string>` has an order.
- The kind of the type counts, and not whether a public field has it. So the comparison looks at the arguments `int32` and `string` of `Key`, which nothing shows.
- Before a union is sorted, every pair of its members is compared. If one pair cannot be decided, the union is AST02. So the answer does not depend on the comparisons that a sort happens to make. The place of a member is the number of members before it, so the pairs are compared once and nothing is sorted afterwards. Each place must have exactly one member. Check this as the members are put in order. Each comparison is paid.
- Two unions are compared by their members in order. So if one of them has none, the pair of unions cannot be decided either.
- The finding names the two members and the type arguments in which they differ, and no private name. Of several such pairs it is the first one by the texts of its members. In such a text the members of a union stand in the order of their own texts, so every finding of this part has the same words for every order of the source.

A member whose own kind is not in the first row, as in `string | Task<int32>`, is a type that is not shown, and the finding names it and not the union. Of several it is the first one by its text.

Two examples of AST02 are `Key<Task<int32>> | Key<string>` and `Key<Read> | Key<Take>`, where `Read` and `Take` are function types that pass their input in two ways. **Reason:** an order for every difference between two types would be a lot of code that no program here needs.

The logical path and the name are used, and not the position in the file, because the file of another target can have another order.

A position in this order is not a number for a file or a network: a new member moves the others. The handbook says so.

## 6. From a type to its AST

    ast<T>()         // the AST of a type that the source names
    ast(reference)   // the AST of a type that a reference leads to

Both give a `TypeAst`, one level deep. So a library goes down by asking again:

    function columns(type: TypeAst, before: string): string[] {
        let all: string[] = [];
        if (!is<RecordType>(type)) throw new Error("a row has to be a record");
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

    type Address = { city: string, street: string };
    type User = { name: string, address: Address };
    const names: string[] = columns(ast<User>(), "");   // "address_city", "address_street", "name"

What a reference can be asked: `ast(r)`, whose class is the kind of the type, and `a.same(b)`. A library that goes down by itself needs `same` to stop at a type that contains itself. There is no number, no text and no list of all types.

## 7. Where an AST can be

A type **leads to an AST** if it is one of the classes above, or if one of its fields, parts or arguments does. `{ text: string, types: TypeReference[] }` is such a type.

A **place of the compiler** is
- the operand of `comptime`, the argument of `code`, and the value of a constant of a module,
- the body of a function whose written parameters, `this` or result lead to an AST. This is a **function of the compiler**. A class with an AST in a field is a type that leads to one, so its constructor and its methods are functions of the compiler, except the static ones without such a parameter or result.

An arrow in such a place belongs to it, also inside of another arrow, and its body has the same mark. So it can hold nodes and references, and call `ast<User>()` without a capture. Two rules together keep it from a program that runs: its body is a place of the compiler, so only an evaluation can make it, and an evaluation gives no function back ([part 7](07-evaluation.md)), not alone and not inside of another value. Within the evaluation it is an ordinary function. It can be given to a helper with a callback, or be kept in an object.

An `ast<F>` parameter does not make a function one of the compiler. `where` runs, and its call can stand everywhere. When it runs it has the signature without this parameter, and the other inputs keep their order and are evaluated in it. In its body the name of the parameter can be read only in a place of the compiler, as in `comptime(sql(test))`; elsewhere it is AST01. A function whose parameter is written as `FunctionAst` is one of the compiler.

`ast<T>()`, `ast(r)`, a name or an expression whose type leads to an AST, such a type itself, and the call of a function of the compiler, can stand only in a place of the compiler. Everywhere else it is AST01. The rule needs only the source of one function, so the finding comes in the definition and does not depend on who calls it.

**A function of a library that only needs a text.** Its signature has no AST, so its body is not a place of the compiler:

    function header<T>(): string {
        return columns(ast<T>(), "").join(",");              // AST01 at `columns(…)` and at `ast<T>()`
    }

    function header<T>(): string {
        return comptime(columns(ast<T>(), "").join(","));    // the text is a constant of each instance
    }

    function header(type: TypeAst): string {
        return columns(type, "").join(",");                  // the caller is in a place of the compiler
    }

The second form is for functions that a program calls when it runs, the third one for parts of a library that compute a text for `code` or `comptime`. The message of AST01 names both. **Reason:** without a word in the source nobody could see whether `header<User>()` costs something when the program runs.

- What leaves the place is decided by the rules of `comptime`: a constant whose type leads to an AST is CONST03. In a record, a union or a type argument it is the same.
- Inside of the evaluation lists, records and classes of a library can hold nodes and references.
- A function of the compiler, such as `columns`, is checked and verified like every function, and no backend gets it. If a library exports it, it is no entry. Other sources can still import it. Keep an exported alias that leads to an AST available for Tsonic imports and omit it from the [published aliases](05-generics.md#closed-aliases-of-a-library).
- No node and no function takes a value of the type that it describes. `field.name` is a text, and nothing reads the field of an object by a text. So no reflection comes from it.

## 8. The argument of an `ast` parameter

`ast<F>` stands where `mut<…>` and `owned<…>` do: directly at a parameter of a function or a method with a body, and nowhere else. `F` is a function type. In the body the parameter is a `FunctionAst`, and can be used in the places of the compiler there. Nobody can assign to it, and it has no parts in a pattern.

**The signature does not have the parameter.** The type of a function is that of the function that runs. So a position in a signature is not a position in the source, and `names/bindings/quoted` is the only place that goes from one to the other. The mode is found by what its name means, so a module that re-exports `ast` can supply it by `import { ast as Quote }` or by `import * as p` with `p.ast<…>`. The name of the parameter has a binding of its own. It is no local, no arrow captures it, and `borrow<T, test>` cannot name it.

1. The argument is a synchronous arrow, written at the call, with one expression. Give each input one name. A pattern is AST04. A name, a call, `move(arrow)` and a block are AST03.
2. The number of the arguments counts this one too. If some functions of one name take a value where others have an `ast` parameter, the form of the argument decides before any type is looked at: an arrow belongs to the `ast` parameter, and everything else to the value. So `orderBy("name")` and `orderBy(u => u.name)` can be two functions. The others are then chosen by the arguments that are left. Two functions of one name with the same number of parameters that are equal without their `ast` parameters are refused where the second one is declared (AST05). The type arguments have to be known without the arrow, or from the types that the arrow writes at its parameters and its result. Its body says nothing about them.
3. The arrow is checked against `F` like every arrow, after the call is known, in a scope that has only its own parameters. Every other name of a value is AST04 at the name, and says that the value can be passed as a parameter.
4. It makes no closure, no loan, no capture, no move and no release, and the function around keeps every right that it had.
5. `typing/values/quotations` turns the typed expression into rows. Here everything outside of section 3 becomes AST04. A private field is refused by the field that was resolved, also inside of its own class. A test has made a type narrower at a use: the node there has the narrower type, and no node of its own shows the step.
6. The types of the parameters and of each term follow section 4. Check the parameters first, then the terms in the order of section 11. Use the arrow as the place for a term.
7. In an instance the types of the rows are closed. `program/projection/applications` does that when it projects the call into the instance.
8. A function with an `ast` parameter cannot be a value, implement a member of an interface, or be a member of one (AST05). The same holds for a constructor, an arrow, a function type and an operation without a body.
9. Such a function is always a template, also without a type parameter, because each place of a call gives it another body. It is no entry of a library.

One call in the source is one place, and the place is a part of the identity of the instance: `where<User>(u => u.age >= 18)` and `where<User>(u => u.age >= 65)` are two.

## 9. What happens when the language grows

- **A new kind of type or expression** gets a class of its own in the union. `LaterType` and `LaterExpression` stand there from the beginning. They are classes of the inner source that no name leads to, and no value of them exists. So no test can take the last member away, and the checker asks every library for an end: a `default` in a `switch`, or a `throw` after the last `if`. A new class takes that way in an old library, and its author does not have to change anything until somebody uses the new form.
- **The language makes sure that this way exists, and not that it refuses.** A library that returns `"<>"` there gives a wrong text for a form that it does not know. It has to throw. The error is then a finding at the call that asked for the text. Its message tells the caller which form the library cannot handle. The related places start at `code` and lead to the operation that failed. The handbook shows this in its first example, and the three libraries of the tests do it.
- **A new operation** is a new `name`. A comparison with a text always has another way, so a library gets there and has to throw, as above.
- **A class that exists never gets a field whose neglect changes the meaning.** If such a thing is needed, it is a new class. For example, an addition with another overflow would be another name and no flag at `add`.
- What is a finding today can become a node. What is a node stays one.

## 10. Names

Import `ast` and `typeid` from `lang:ast`. Import graph classes and unions from
`common:ast` or an equivalent module. LaterType and LaterExpression
are private reserved alternatives for future graph versions.

`ast` as a type is a mode of a parameter, and as a value a function. `ast<User>()` and `test: ast<(row: User) => boolean>` are both valid syntax of TypeScript.

### Closed type identity

`typeid<T>(): uint32` accepts every closed type in every body. Defer a
request on an open parameter until substitution. Give the same canonical
type one constant across the linked program, including aliases and
calls in different modules. Give distinct types different constants even
when their target representations coincide. Require no graph schema,
graph walk, layout inspection, host type test or runtime table lookup.
The number carries no order or stability across programs or builds.
Never use it as a persistent identifier. A `TypeReference` still has
no numerical projection.

## 11. How it is made

**Graph binding.** Bind the graph vocabulary of the selected automatic imports
as a single typed result schema for `ast`. A unit with explicit imports
can supply the same vocabulary. Require one coherent declaration family,
including all node references, discriminants, modes, mutability and
constructor restrictions. Follow aliases to their actual exports.
Resolve the family before requesting the following typed operations.
Reject missing, conflicting or incoherent graphs at the request.
Only the two callable signatures belong to the language. Their open
names and the result of a quoted arrow come from the requesting module.
Look up `TypeAst`, `TypeReference` and `FunctionAst` through explicit
bindings first and automatic imports second. Continue through re-exports
and aliases. All requests in one program must agree on a single family.
Report LINK07 at the request for missing, conflicting or malformed data.
Keep the resolved identities for escape checks. A same-spelled unrelated
class has no effect. No graph declaration comes from compiler source.

Check both unions, including their private future alternatives. Follow
the fields back to the very same family. Require the read-only fields,
read and owned inputs, private constructors and reference modes of §2.
The two private read-only uint32 fields are `TypeReference.type` and
`ClassType.declaration`. The evaluator writes the closed type and nominal
owner identities respectively. Only `same` and `sameDeclaration` compare
them. Keep these methods ordinary checked code.

The reserved function has these two applications.

    export declare function ast<T>(): TypeAst;
    export declare function ast(reference: TypeReference): TypeAst;

So overloads, type arguments, templates and instances treat a call of them like every call of an external function, and no table of the checker or of core has a case for it. `names/declarations/language` gives them their contract: they need nothing, never fail and can be called on every thread.

- **Whose AST.** `Demand.external` closes the call of `ast<T>()` in an instance, like every other one. For a function of the language it asks `signatures/descriptions/described` for the rows of `T` and of everything that `T` leads to. In the definition of a generic function an open `T` waits for the instance, and a closed one, as in `ast<User>()`, is checked there.
- **Rows.** `types/rows/described` has a row for each class (the public fields, `construction` and the flags) and for each union (the members in their order, and `absent`). For the other kinds the table of the types says everything. The rows go with the program that an evaluation gets. `ast(reference)` finds them there, because every type that a reference leads to was followed before.
- **Nodes.** `evaluate/control/call` gives a call of `ast` to `evaluate/operations/describe`. It builds objects in the checked public layouts. Follow mandatory edges first. Follow generic arguments with the same work budget and retain a reference only for a complete, showable graph. Unsupported arguments leave null at their own index. Do not suppress a limit or a refusal on a mandatory edge. The nodes are made again for each call, and each time they count in the account of the evaluation: the fields of the node, the elements of its lists and the length of its texts.
- Evaluation gives each closed type one opaque local identity. A `TypeReference` holds it in a private field. No text, no order and no result can come from it.
- Section 7 keeps both calls in evaluation. For the finished program, `program/assembly/validation` rejects any external declared in the source of the language. Only the two language functions above have such declarations. The operand check in `verify/checks/coverage` rejects `Quoted` in every published body, including closures.
- **Quotations.** `types/formation/quotations` has a row for each arrow of an `ast` parameter: its node, which is its place, the types of its parameters, and its terms. Terms are in left-to-right postorder. A term stands behind those that it reads, so nothing that goes through them needs recursion. The rows of a call belong to the body of the caller, and `DirectCall.quotes` says which they are. They are no arguments of the call. The rows with closed types stand in one table for the whole compilation ([part 23](23-code.md#6-the-place-of-an-ast-argument)), for the instances of the functions with such a parameter.
- `Quoted { result, type, quotation: QuotationId }` reads an `ast` parameter. In a template the number is its position among the `ast` parameters of the function, and in an instance a row of that table. `evaluate/operations/describe` makes its objects in the same way, all of the arrow at once.

## 12. Findings

| Code | When | Where |
| --- | --- | --- |
| AST01 | something of an AST outside of a place of the compiler | at the expression or the type |
| AST02 | a type that is not shown, with the path to it, such as `jobs`, element, and the reason from section 4 | at the `T` that is written, or at the parameter of the arrow; in an instance at the call that asks for the instance, related to the `ast<T>()` or the parameter in the library |
| AST03 | the argument of an `ast` parameter is not one synchronous arrow with one expression | at the argument |
| AST04 | an expression that an AST does not have, or a name from outside | at the expression |
| AST05 | `ast<F>` in another position, an `F` that is no function type, a pattern as such a parameter, a function with such a parameter as a value or for an interface, two functions that are equal without it | at the type or the name |
| AST06 | the limit for types was reached while following the public fields, members and elements of a type | at the class where it was reached, or as for AST02 if there is none, related to the place that AST02 has and to the first classes of the way |

## 13. Tests

These three examples belong to the tests and the handbook. The JSON example generates code from a type. The separate package `@tsonic/json` described in [part 16](16-our-libraries.md) has its own implementation.

| File | Contents |
| --- | --- |
| `test/cases/corpus/ast/types.json` | the rows of section 4 that are shown, `construction`, flags |
| `test/cases/corpus/ast/nodes.json` | nodes and references, `same`, and what nobody can do with a node |
| `test/cases/corpus/ast/order.json` | section 5, with modules and with members that have no order |
| `test/cases/corpus/ast/not-shown.json` | the rows of section 4 that are not shown, under every public way |
| `test/cases/corpus/ast/type-limits.json` | the limit for types: exactly, one less, one more, AST06 |
| `test/escapes/described.mjs` | made unions with a model of section 5, each in several texts, and those without an order |
| `test/cases/corpus/ast/arrows.json` | section 8: which arrows are taken, functions of one name, type arguments, and where the parameter can stand |
| `test/cases/corpus/ast/arrow-code.json` | names from outside, every form of section 3 that is refused, and the operations with their inputs and types. `sql.json` uses the rows that are shown. |
| `test/cases/corpus/ast/places.json` | section 7 |
| `test/cases/corpus/ast/json.tsonic.ts`, `test/cases/corpus/ast/xml.tsonic.ts`, `test/cases/corpus/ast/sql.tsonic.ts` | the three libraries |
| `test/cases/corpus/ast/json.json`, `xml.json`, `sql.json` | programs that use them |
| `test/cases/corpus/ast/json-classes.json` | construction of classes and errors for unsupported classes in the JSON example |
| `test/evaluate/described.test.mjs` | unknown forms in the example libraries |

- **JSON**, writer and parser: each row of section 4 that is shown, a class with a list of itself, `int64` beyond 2^53, escapes, a quote and a control character in a text, `NaN` as an error, fields in any order, an unknown and a missing one, a union of two records, and the same names with other types. Refused by the library: a class with `missing` or `hidden`, and one with `finish` in the parser.
- **XML**: elements for fields, a list as repeated elements, escapes in texts, a nested record.
- **SQL**: `where` with values as parameters, `null` with `IS NULL`, a nested record by one level after the other, `startsWith("A%_")` with escaped `%` and `_`, and an operation that the library refuses.
- Refused by the compiler: a private field in an arrow inside of its class, `+` of a class, a value from outside, a task inside of a list of a record, a loan in a private field three levels down, a node in the result of `comptime` directly, in a record and through a generic function, and `ast<User>()` in an ordinary function.

These cases belong to single rules:

| Rule | Programs | File |
| --- | --- | --- |
| an `ast<F>` parameter and the function that runs | `where` with inputs before and after the arrow, whose order is seen in marks, in a function that runs; its parameter read outside of `comptime`; a helper with a `FunctionAst` called there | places.json |
| an arrow in a place of the compiler | an object that is changed and gets a reference, a local callback that calls `ast<User>()`, a helper that takes a callback, and a callback as the result of `comptime`, alone and in a record | places.json |
| the order | `(int32 \| null)[] \| (int32 \| string)[]`, `Key<int32> \| Key<string>`, records whose names begin alike, two classes of one name in two modules. Refused: `Key<int32> \| Key<Task<int32>> \| Key<string>` in every order, alone and inside of a list, a record and an argument, and `Key` of two function types that pass their input in two ways. An equal part of a kind that is not shown | order.json, `test/escapes/described.mjs` |
| owners | two trees of one type of which one ends first, and a field in `fields` and in `missing` | nodes.json |
| unknown forms | The test widens the inputs of the example helpers in memory with a private class. JSON and XML must throw for an unknown type. SQL must throw for an unknown expression and for an unknown operation name. Each finding must identify the throw in the example. | `test/evaluate/described.test.mjs` |
| names and numbers | an own function `int64`, `-0.0`, a written number in a place of each number type | arrows.json |
| the account and the first finding | `Stable` with a limit of exactly its types, one less and one more, many fields and deep types, long texts, two fields that are not shown, with the files in both orders | type-limits.json, not-shown.json |
