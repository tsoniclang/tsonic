# 23. Code from a text: `code`

[Design index](README.md) · [Code as data](22-ast.md) · [Generics](05-generics.md) · [Evaluation](07-evaluation.md) · [Modules](13-modules.md)

Evaluation runs in the compiler, so a target gets only the functions that were made.

`code<F>({ text, types })` is a function of type `F` whose source is computed while the compiler runs. This part says when the text is computed, how it becomes a function, and what stays as it is. What an AST is, and where a program can have one, is in part 22.

    function writer(type: TypeAst): { text: string, types: TypeReference[] } {
        if (!is<RecordType>(type)) throw new Error("only a record can be written here");
        let parts: string[] = [];
        for (const f of type.fields) parts.add(`'"${f.name}":' + stringify(x.${f.name})`);
        return { text: `x => "{" + ${parts.join(' + "," + ')} + "}"`, types: [] };
    }

    export function stringify<T>(x: T): string {
        const write = code<(x: T) => string>(writer(ast<T>()));
        return write(x);
    }

For `T = { age: int32, name: string }` the text is

    x => "{" + '"age":' + stringify(x.age) + "," + '"name":' + stringify(x.name) + "}"

The function made from it is an ordinary function, and calls two other instances of `stringify`. Each of them needs a text of its own, here for `int32` and for `string`. So texts are computed in rounds until no new one is needed. The example shows the first round; a complete `writer` has a case for each kind of type in place of the `throw`.

**Words.** A *place* is one `code<F>(…)` in the source. An *application* is a place with the closed types of the function around it. A *made function* is what an application gives. The *home* is the module with the place.

## 1. Files

| File | Owns | Must not |
| --- | --- | --- |
| syntax/declarations/computed | one arrow from a text, with the names of its type parameters, up to the end of the text | know the types of `F` |
| names/resolution/computed | the names in such a text, and the names that it may not use | look into the function around |
| signatures/types/computed | the header of a made function from the closed `F`, and the comparison with what the text writes | check the body |
| typing/expressions/computed | the expression `code<F>(…)` in a definition | compute the text |
| program/assembly/rounds | which applications are waiting, the rounds, their order and their end | decide a type or an effect |
| program/rows/made | from an application to its made function, for the search and for the program | make one |
| program/search/waiting | the applications that the search meets and that have no made function yet | compute one |
| program/search/search | the closed instances that a set of definitions needs, for a private group and for the rounds | keep one of them |
| evaluate/operations/computed | the text and the list of types out of the memory of a finished computation | make a constant of the program |
| diagnostics/made | from a place in a text to the `code` that asked for it | choose the words of a finding |

## 2. Writing it

- `F` is written and is a function type without type parameters. Without `F`, or with another type, it is CODE01. It can name the type parameters of the function and the class around.
- There is one argument: a value of the type `{ text: string, types: TypeReference[] }`. It is a place of the compiler ([part 22](22-ast.md#7-where-an-ast-can-be)). It follows the rules of an operand of `comptime`: no value of the running program can be in it, and a `comptime` inside of it is answered first. It is computed once for each application, so the text and the list come from the same work.
- `code` is found by the declaration that the name leads to. A function `code` of the file comes first and stays an ordinary function.
- `code` as a value, without a call, is CODE01.
- `code` cannot stand in the initializer of a module constant, also not in an arrow there, and not in the operand of a `comptime` or of another `code`. That is CODE03 in the definition, at the place of `code`, whether that place would be reached or not. **Reason:** all of these are computed while compiling, and nothing computed there may reach `code`. The author writes a function. So `const n = false ? code<F>(…)(1) : 0;` is CODE03. `const n = false ? helper() : 0;` with the `code` in `helper` is right, because section 8 asks what is reached.
- The definition is checked once for all applications, whatever their texts are. The expression has the type `F`. The call of its result can do everything that `F` allows: it can fail, and what `F` says about its inputs and its result holds.

## 3. The text

    text    := [ "<" name { "," name } ">" ] arrow end
    arrow   := the arrow of the language, with an expression or a block. Behind names its inputs stand in parentheses.

- The names in `<…>` stand for the types of the list, in its order. There are as many as types, and no `<…>` if the list is empty. They are names of closed types, and the made function is not generic. So `new A(…)`, `is<A>(x)` and `new T(…)` can stand in a text, with the rules that they have for the type itself. The names give the class of `new` its type arguments, so none can stand behind them. Type parameters at an arrow exist only in a text.
- `<A>(x) => x` and `x => x` are texts, and `<A>x => x` is CODE02 at `x`. **Reason:** every form of the language is valid TypeScript, and TypeScript reads `<A>x` as an assertion.
- A lexical error supplies no token. In the list of names, behind it and at the end of the arrow the lexical finding stands alone, without CODE02. There is no next declaration to recover. A successful read has reached the end of the text.
- A bound, a default, an `async` arrow, an `await`, a `yield`, a second arrow at any depth, and anything behind the end is CODE02. Spaces and comments can stand behind the arrow.
- The arrow has no captures. `this` of the function around, its parameters and its locals are not visible.
- `comptime`, `ast` and `code` in a text are CODE04, before the body is checked, by the declaration that the name leads to. The classes of an AST and functions of the compiler are AST01, because the body of a text is not a place of the compiler.

**Names.** A name in the text is looked up in this order:

1. what the text declares: its parameters, its locals,
2. the names of the list,
3. the type parameters of the function and of the class around, with their closed types,
4. the names of the home, with its imports,
5. the [automatic imports](16-our-libraries.md#3-ambient-modules) of the home package.

Equal names in the list, a number of names that differs from the list, and a name of the list that is also one of 3, 4 or 5, are CODE05. **Reason:** the library chooses these names, and hiding `T` or a class of the module by accident would give another meaning without a word. A parameter or a local of the text can hide a name, as in every function.

A private function or class of the home can be named, because the text belongs to that module. A private member of a class cannot be reached, because the made function is in no class.

**Nothing is asked again from a package.** The modules, and the names that a target describes, are complete before the check begins ([part 13](13-modules.md)). A text can use every name that its home imports, and those members of `import * as n` and those ambient names that some source of the program names. Another one is CODE06 at the name. It says that the source has to name it, for example in a function of the library.

- A name behind `n.` and an automatically imported name are decided when the name is looked up. A member such as `x.format()` is decided when the type of `x` is known, in `typing/collections/members`, with the list of the members that the sources have asked for. So a method `format` of a class of the program is no finding.
- A name that does not exist keeps its present finding, and so does one that the target has left out with a reason. CODE06 comes only if the package could have the name and no source has asked for it.

## 4. The function in a definition and in an instance

A generic definition includes the proofs of the texts in its arrows, however deeply nested. Each body records its own requests. A body with none of its own can still contain an arrow with a request.

In a definition `code<F>(…)` is the expression of an explicit evaluation ([part 7](07-evaluation.md)) with a mark: the operand has the type of the record, and the whole has the type `F`. It lowers in the same way, to a call without inputs with an `EvaluationTarget` that names the place and has the mark. So a template has nothing new in core.

| Where | What stands there |
| --- | --- |
| a template | the open target |
| an instance of the program | the constant function (`CallableConstant`) with the `InstanceId` of the made function |
| a body that runs while compiling | the open target, because no answer is there. `evaluate` ends the computation at it with CODE03. |

A backend sees the constant function, as for a function whose name is used as a value. It has no new operation to write, no text and no AST. The check of a finished program refuses an open target, as before. So `demandGroup` in `program/applications/demand` is a role of its own: the bodies of a private group may keep the place of a `code`, and those of the program may not.

**The call.** `const write = code<F>(…); write(x)` calls a function value that is known. `ValueTarget.known` names the place in a template and the made function in an instance. So the instance takes the real effects of the made function, and a backend can write a direct call. The function has captured nothing, so nothing is released with its value: `verify/effects/suppliers` answers with the place, as with the constant of a function.

**What the definition assumes, and what stays.** The template takes the call as one that can fail. A handler around it is kept, as for the call of a required method ([part 5](05-generics.md#what-an-instance-takes-from-its-template)). The instance decides with the closed effects. For the rule that a cleanup method lets no error out ([part 5](05-generics.md#what-a-definition-lets-out)) the call does not count in a definition, and not in a body that runs while compiling, because only the instance of the program knows the function. If the made function of one instance lets an error out of such a method, the finding comes in that instance.

A finding that does not depend on the text comes in the definition, also if nobody uses the function. A definition cannot rely on a made function that does less than `F` allows.

## 5. The identity of an application

    MadeKey { site: NodeId, owner: InstanceKey | null }

`owner` is the instance of the function around. It is `null` if this function has neither type parameters, its own or those of its class, nor an `ast` parameter. Its key has the closed types of the class and the function and the places of its `ast` arguments (section 6). The key is complete before the text is computed.

- One key has one made function. Two places never share one, also if their texts are equal.
- The text and the list are attached to the key when they are computed. The list keeps its order and its repetitions. Two applications with one key would have the same list, because the computation depends on nothing else.
- The list leaves the computation as numbers of types that `evaluate/operations/computed` reads out of the private field of each `TypeReference`. No constant is made of it, so it cannot get into the program.
- The made function gets a declaration and an `InstanceKey` of its own, without type arguments. From there on nothing knows that it was made, except the places of findings.
- Its signature is the closed `F`. It is there before the body is checked, so the body can call the function that contains the place with the same types. That is how a type that contains itself works: the made function for `Menu` calls `stringify<Menu>` for each child, and that one calls the made function when the program runs.

## 6. The place of an `ast` argument

A function with an `ast` parameter is a template, also without type parameters. In

    function holds(test: ast<(n: int32) => boolean>): (n: int32) => boolean {
        return code<(n: int32) => boolean>({ text: written(test), types: [] });
    }
    const adult = holds(n => n >= 18), retired = holds(n => n >= 65);   // in a function

the two calls are two instances. So such a function is no root of the search, and `offered` in `program/applications/entries` leaves it out, like every function of the compiler ([part 22](22-ast.md#7-where-an-ast-can-be)): neither can be called from outside of the program. Its export stays, also through `export { holds } from`, for other sources.

A function with `ast` parameters gets the places of its arguments into its key:

    InstanceKey { declaration, owner, actuals, quotes }

`quotes` is null, or the place of the first arrow that the call gives to an `ast` parameter. An arrow is written at its call, so this node belongs to one call only, and the arrows of the other `ast` parameters follow from it. It is a node of the source, so the keys of the search, of a private group and of the program can be compared. `program/projection/applications` makes the key of a selected call and projects it into an instance; both keep the place. The definition of such a function has the key without a place.

**Why the key does not have the function around the call.** Everything in the rows of an arrow follows from its text and from the closed `F`, and `F` follows from the receiver and the type arguments in the key:

- The types of the parameters are those of `F`. A type that the arrow writes has to be the same, or it gives the type argument, which is then in the key: `p((n: U) => true)` is `p<int32>` in one instance and `p<int64>` in another.
- Every other type is that of a field, or the result of an operation, of such a value. `convert` names a number type of the language, and no type parameter can stand there.
- A value is written in the arrow, as a number, a text, `true`, `false` or `null`. A name from outside is AST04, also a type parameter with a value, `this` and a constant of the module. So are `comptime(…)`, `is<U>(…)` and every call.

So in

    function g<U, N extends comptime<int32>>(): string { return holds(n => n > 18); }

`g<int32, 3>` and `g<string, 4>` use one instance of `holds`, and `n => n > N` is refused in the definition. The same is true for a method of a class with type parameters. The key needs neither the caller nor the chain of callers, and it does not grow when a function calls itself. If an AST gets an expression that can depend on more than this, the key has to get it too.

**The rows.** `Types.quoted` has the rows of all calls, by the place, the receiver and the type arguments. A call whose types are closed puts its rows there when it is found. A call in a generic function puts them there with open types, and when the key is projected into an instance, the rows are copied with the types of that instance. A second request with the same key would give the same rows, so nothing is copied then. Two calls `where<User>(u => u.age >= 18)` at two places are two instances, always. The table stays for the whole compilation: a private group computes the text of an application although the call that asked for it is not in this group. An instance takes its rows from there, and evaluation reads them.

## 7. Rounds

The driver has them between the check of all headers and the program. A project in whose sources no name leads to `code` has no text round. The search may still have sizes to compute.

    declarations, headers, storage, constructors, constants of headers      as today
    rounds                                                                  new
    bodies of all definitions, constants, instances, effects, program       as today

One round:

1. **Search.** It starts from the definitions that are not generic, in the order of the path of their module and their position, and from the made functions of the last round. It follows the instances that these need, as the search for `comptime` does. Blocks that a closed type rules out are left out by the same function as in the program. Each `Made` that it meets, and that has no key yet, is waiting. The claims about threads belong to the search: a new claim of a header or of a body can ask for a method that nothing calls ([part 9](09-concurrency.md)). So the search answers the claims, follows the methods, and goes on until neither an instance nor a claim is new. When an application needs a size or an associated constant, keep the texts already found, compute the outstanding prerequisites and resume the same search. These steps do not count as text rounds. Only when no prerequisite is left does the search hand over the texts or decide that nothing is waiting.
2. **Order.** The waiting applications are sorted by the path of the home, then the position of the place. At one place they have the order in which the search first asked for their instances (section 11), even when a prerequisite delayed one of them.
3. **Compute.** All of them run in one private group ([part 7](07-evaluation.md)), in this order. So a `writer` is verified once for each round, and not once for each type. The text of an application is the answer to the request at its place. The argument can have other requests, also in an arrow, and their numbers can come before or after.
4. **Append.** Each text is parsed and gets its nodes, names and header, in the same order.
5. **Check.** The bodies of the new functions are checked and verified as definitions.

If step 1 finds nothing, the rounds are over. After a finding the round is completed, so that its other findings are reported too, and there is no further one. The program is not made. What the rest of the project has to say is found as after every refused header.

**What is kept between two rounds.** The keys that the search has followed, how many claims and definitions it has seen, the checked and verified bodies, the types, the headers and the finished applications. A body whose check gave a finding is not kept, also if it was checked to the end, as after FIELD06 or AST01: the search says nothing, so the program has to check this body again. A later search begins with the new functions and the new claims, and stops at every key that is known. The tables of nodes, names and headers grow while nobody has a loan of them, so the search, the group and the driver of a round end before step 4.

**What is dropped.** The instances that the search has collected, the group with its results, and the findings of the search, as today. The program collects its own instances at the end. The rounds have reached each application that the program needs: both follow the same bodies, and an application that they meet has an answer or the program is refused. A missing one is an error of the compiler, and not a finding.

**What is done more than once.** The number of rounds does not change how often the source of a body is checked: a body without a finding once, and once more at the end if it waits for a value ([part 7](07-evaluation.md#bodies-that-were-checked-before-a-value-was-known)). A body with a finding is checked again after each search that drops it. The functions that compute a text are translated, verified and counted again in the group of each round, as today for each private group. A `writer` that is not generic counts one instance in each round that uses it, and its effects are solved there again. [Part 7](07-evaluation.md) says that each group pays for its own instances. This is not shared, because a group is numbered by itself. Section 12 has the cost.

**Order of nodes and numbers.** New nodes, names and types get their numbers in the order of step 2. So the numbers follow from the source and not from the time at which something was finished. Nothing that a program can see depends on them.

**A made function is in the program** only if something that runs needs it, as for every private function. It is checked in any case.

**Effects** are solved when the rounds are over, with all closed bodies together. No effect and no finding of a search or of a group is used for the program.

**Unfinished parts.** An application is waiting until its round, and then finished or refused. Its computation cannot wait for another one, because of section 8. The result type of a function whose body has a `code` can be left out, because the result of the call follows from `F` and never from the text.

## 8. What may not reach `code`

There are two rules:

1. `code` may not be written in an initializer of a module constant, in the operand of `comptime` or in that of another `code` (section 2). The definition says so.
2. No computation while compiling may reach a `code` in a function that it calls: not the text of another application, not a module constant, not `comptime(…)`, not the size of an array or another static argument, and not the question of a header. The machine meets the open target of the place and ends with CODE03, related to the calls that led there. It does not matter whether the made function would be called. A branch that is not taken is no finding, as for `comptime`.

**Reason:** so a text depends only on its key, and the order of the applications cannot change it. A library that wants to share work between two texts writes a function that gives a text, and calls it in both.

## 9. How a text becomes a function

**The definition.** The arrow of a text becomes a definition of its own kind:

    ComputedFunction { names, own, parameters, annotation, body }

`names` is the list of section 3. Behind the `own` names that the text writes, `syntax/declarations/computed` adds one hidden node for each visible type parameter around, with its spelling. So one lookup finds both, and each of them has a closed type. A static method does not see the type parameters of its class, and an inner name hides an outer one, as in the source. A hidden node has no place of its own, and no finding points to it.

**Nodes.** `Syntax.append` adds one unit behind the last node. A node keeps its number for the whole compilation. The key of the unit is that of the home with the number of the text, which counts from 1, so a place in a text leads to its unit without a search. The unit has the home, so that the lookup goes on there. The number of modules does not grow: a text is no module of the program. The outlines of other targets, the exports, the names of the output and the modules of the result do not have it.

**Names.** The words of a text get the numbers that they have in the home; a new word gets a new number. So names, including private declarations and explicit and automatic imports, resolve in the home without a second catalog search. The resolver runs over the new nodes. After it, `names/resolution/computed` looks at each resolved name and reports what section 3 refuses. All that comes before any type.

**The header.** `signatures/types/computed` gives each name of the list its closed type, and each type parameter around its closed type of the application. Then:

1. A parameter without a type gets the one from `F`, with the way of passing and the origins.
2. A type that the text writes is formed, with the records, the static values and the bounds in it, and has to be the same as that of `F`, with the same way of passing. The same holds for a written result.
3. The number of parameters has to be that of `F`.
4. The declaration gets the signature of `F`.

What does not fit is CODE07 at that part of the text, before the body is checked.

**The body** is checked like the body of a declaration, with the result of `F` as the expected one. An arrow with an expression is a function with this result; for `void` it is an expression without a value, as for an ordinary arrow. Then it goes through lowering and verification like every definition.

**Constants.** Before the body is checked, the driver gives it the values of the module constants that it names, as for every other body. `new uint8[size]()` with a constant `size` of the home works in the body and in a written type of the header.

**The inner sources.** The source of the language has two parts, that of `Indexed` and that of the AST. If a name of the program leads to `code`, both belong to the program. What nothing uses is not in the output. So a text can be the first one that names `Indexed`, and no round has to load a source.

## 10. Checks that run once

Most checks of a project run once, over all declarations, nodes or applications of a type. For a made function each of them has to go on, or there has to be a reason why it does not. Without a row this goes wrong without a word: the bound of `Holder<Cat>` in a text would not be checked, and a record type written in a text would have no names.

The tables have each function in `names`, `signatures`, `typing` and `program` that asks for the number of all declarations, nodes, names, files, modules, tasks, constants, checked bodies or applications of a type. `test/architecture/once.test.ts` finds these functions in the source and compares them with these tables. A new one without a row fails, and so does a row without a function.

**Goes on**, from the first new row:

| Function | What |
| --- | --- |
| `Declarations.collect`, `Resolver.run`, `Resolver.nodes` | declarations and names of the text |
| `Heads.constructor` | the tables of types, values and exports have a place for each name; a new word gets an empty one |
| `declareRecords` | the names of record types that the text writes |
| `HeaderInputs.request` | static values in the types that it writes |
| `Order.functions`, `Order.results` | what its body needs before it is checked |
| `Sources.select`, `Sources.selected` | which bodies have requests |
| `Templates.prove` | the body |

**Only for a text.** These ask where the new rows begin:

| Function | What |
| --- | --- |
| `Rounds.add` | the text of one place |
| `Surroundings.append`, `Bindings.append`, `Declarations.append`, `Resolver.late`, `allowed` | the nodes, the declaration and the names of one text |
| `SignatureFormation.append`, `Order.further` | its header |

**Has a completion of its own.** These steps end a state of the whole project, and cannot run twice: `validate` uses up the claims, and `finishDomains` closes the table of applications of types.

| Function | For the project | For the types that a text writes |
| --- | --- | --- |
| `HeaderTasks.declare`, `HeaderTasks.collect` | all declarations | the header of the made function |
| `Order.headers` | all tasks, then `validate` | the new tasks alone |
| `HeaderTasks.settle`, `Applications.check`, `HeaderTasks.shapes` | all applications of types, then the table is closed | the new applications alone |

`HeaderTasks.settle` does what the last column says, for one group of new rows. It asks the facts about classes that the project has: their bounds, claims, capabilities, storage and layouts. It does the values that the rows need, their bounds, their shapes, and the requirements that wait for them, in this order. The rows of a text are in no other group, and a finding of an earlier group is not reported again.

**Runs over everything after the last round**, so it has the new functions:

| Function | What |
| --- | --- |
| `checkedAttributes` | module directives after the last round, with the values of their constant arguments. A generated function has no module directive of its own. |
| `subjectLinks` | [written attribute uses](target-access/27-attributes.md#publication) after the last round, including signatures and uses inside generated functions. Skip this pass for a program without requests. |
| `Bodies.collect` | the bodies of the program. A body that was checked before a constant had its value is checked again here: `x => x << k` with `k` from a function is NUM04 at 32 and right at 31 |
| `Execution.again`, `Execution.note`, `Execution.distribute`, `Execution.answers`, `Execution.requested` | the constants of the program |
| `sites` | the places of operations; a place in a text becomes that of `code` |
| `checkRemaining`, `Intact.names`, `Intact.after` | after a finding |

**Not needed**, because a text cannot declare it:

| Function | Reason |
| --- | --- |
| `typeOrder`, `declareContents`, `declareLayouts`, `PathRequest.descend`, `SignatureFormation.declareAggregate`, `Storage.declare`, `Storage.components`, `Frame.take`, `collect`, `HeaderTasks.inferParts`, `checkConstructors`, `Contracts.add` | only classes, interfaces, their members and aliases |
| `declareCapabilities`, `preventsClaim`, `checkCapabilities`, `Witnesses.check`, `provide`, `requirements`, `headersOf`, `reliedMethods`, `Derivation.project` | only what belongs to a class or an interface, or implements one |
| `checkPublicForms`, `Surface.declaration` | a generated function adds no public export or member to the common module signatures |
| `publishClassForms` | a generated function declares no class whose form must be published |
| `checkOverloads` | a made function has no name, so it is in no family |
| `declareNumbers`, `expectDefaults` | only the bound and the default of a written type parameter: the names of a text have neither, and the parameters around it are closed |
| `checkContents`, `checkCallbacks` | only external declarations, and a text can name only those that are there |
| `Components.constructor`, `constructors`, `compareForms`, `Forms.members`, `Forms.fields`, `Counterparts.constructor`, `compareValues`, `FixedValues.members`, `exportedConstants`, `lines` | only files and modules, and a text is neither |
| `Initializers.number`, `Order.types`, `Order.initializers`, `PrivateGroup.constructor`, `PrivateGroup.count` | only constants of a module |

A loop over all declarations is not the only way to miss a late function. An old declaration can get a new request, as a method behind a claim about threads, and a step can use up what the next one needs. `rounds.json` and `bounds.json` in section 14 have a program for each of these.

**Looks at the sources only:**

| Function | What |
| --- | --- |
| `Discovery.activeUses` | choose dependencies of the supplied modules and automatic imports before checking bodies. A generated function cannot add an import |
| `asked` | whether some source has a name behind a point. A target was asked for these names, and never for one that only a text has |

**Not needed**, because it is over before the first text comes:

| Function | What |
| --- | --- |
| `Heads.languageNames` | the language identities available to links of the home module |
| `stateLanguage` | the facts about the functions of the AST |

**Only the size of a table**, which grows:

| Function |
| --- |
| `bindProject`, `HeaderTasks.constructor`, `HeaderTasks.extend`, `HeaderTasks.taskCount`, `HeaderTasks.argumentCount`, `Execution.start` |

Tables with a row for each type are not in the list. Types are made at all times, also after all headers are there, so each of these tables has to grow already. The layout, the origins and the hook of a type are asked for when an instance needs it, for a text as for every other body.

**Class constants declared before the first text**

| Function | What |
| --- | --- |
| `Bindings.associate` | The uses of the original class constants determine which declarations need a class application. |

A generated function adds no class constants. Check its new references when appending it. It has no implicit class application, even when a method provided the text. Pass a size as a static argument instead.

**Runs again in every round**, over everything:

| Function | What |
| --- | --- |
| `waitingIn` | the places of `code` without a function and the static quantities needed before projecting calls |
| `Early.sizes` | starts at the constants and the current question only. Leave all other definitions, including those from generated text, to the project walk |

## 11. Limits

There is no new limit and no new option. A project has one account of each kind.

| Account | What a made function counts |
| --- | --- |
| `bytes` | the UTF-8 bytes of the text once per application, at the name `code` (operation `function`) before parsing |
| `nodes` | its nodes |
| `instances` | one for the function, and what it needs, as every instance |
| `evaluationSteps`, `evaluationBytes`, `evaluationFrames` | the computation of the text |
| `work` | the search, the check and the comparisons, as today |
| `depth` | the number of rounds before its own, compared with the limit and not added up. The first round has 0, and the search at the end, which finds nothing, does not count. |

- On completing source admission, `Problems` hands its byte counter to `Reports`. Descriptions and generated functions use the same UTF-8 measurement in `platform/text`.
- The applications of a round are computed and appended in the order of step 2. So the same application is the first that does not fit, whatever was finished first, and whether something was kept from an earlier compilation or not. The time counts nowhere.
- The round of an application is the smallest number of texts on a way that leads to it. It does not depend on the order of the search.
- A library whose text for `T` needs `stringify<T[]>` never ends by itself. It ends at `depth`, at the place of `code`, with the chain of the applications that led there, if no other account ends before.
- A limit that is reached in a text, or in the check of a made function, is reported at `code`, related to the place in the text where the work stopped. That is where it stopped, and not what took the work.
- Each search counts its instances from zero, as the search of a private group does. Nobody pays for them again: the group and the program pay for the same instances when they make them.
- If more than one account is nearly used up, the first one that ends is the one that this order comes to first. There is no further rule for it, and no test.

**Applications of one place.** They have the order in which the search first meets them. No types are compared. This order is the same for the same project, whatever the order is in which a caller gives the files and the roots:

- `names/modules/discovery` puts the files in the order of their keys before anything is checked, and the numbers of definitions follow from the files and the positions in them.
- The search begins with all definitions that are not generic, in the order of these numbers, and not with the roots. It takes the instances in the order in which they are first asked for.
- What asks for them is the checked source of each body, from its first operation to its last. Where one operation asks for several, as the release of a value of a union, they have the order of the types. The types have their numbers from the same work in the same order.

## 12. Cost

Measured with a first version, before `code` had its own expression, on the front end of the compiler itself (about 7,700 instances), three times in one process, on a machine with other work. The text has a loop, two conditions and a call. It was given and not computed.

| Applications | All rounds together, ms | Whole compilation, ms of the processor |
| --- | --- | --- |
| none | | 17571, 14308, 11579 |
| 1 round of 1 | 5111, 2940, 2614 | 16406, 12536, 10919 |
| 1 round of 10 | 5152, 2860, 2692 | 16216, 12567, 11098 |
| 1 round of 50 | 5116, 2909, 2826 | 16182, 12404, 11609 |
| 10 rounds of 1 | 5580, 2988, 2678 | 17545, 12595, 12133 |

- The first search costs 2.6 to 5.1 s. The whole compilation does not get longer by more than the measurements differ, so most of it seems to be work that the program would do later, such as the check of the definitions.
- Each later round costs 3 to 10 ms in the first compilation and up to 2 ms in the third. A search that begins again cost 2 to 4 s for each round. So the kept keys are a part of the design and not an improvement for later.
- 50 types in one round cost at most 0.2 s more than one.

**The computation of the texts,** measured with the writer of a JSON library, `stringify`, on 1, 10 and 50 types beside each other and on chains of 10 and 20 types. Counted is what a round translates and verifies although an earlier round has done it in its own group:

| Types | Rounds | Done again, part of the whole compilation |
| --- | --- | --- |
| 1, 10 and 50 beside each other | 2 | 1 to 8 % |
| a chain of 10 | 20 | 34 % |
| a chain of 20 | 40 | 33 % |

On the machine of the measurement this was about 14 ms for each further round. The rounds follow from the depth of the types, and not from their number.

In the chains this is a third of the work. It is not shared. A group is numbered by itself. To share its work, the keys, the effects, the verified code, the waiting bodies and the execution would each have a part that stays and a part of the round, and `verify` would give its numbers in another way. This holds: a function that computes is verified once in each group, and translated at most twice: by the search, which has to read the body of a generic function to find the requests in it, and by the group, which has numbers of its own. The number of the types whose texts the group computes changes neither of them, and no search follows a known key again.

## 13. Findings

| Code | When | Where |
| --- | --- | --- |
| CODE01 | `code` without a function type `F`, with another number of arguments, or as a value | at `code` or at `F` |
| CODE02 | the text is not one plain arrow | in the text |
| CODE03 | a computation while compiling reaches `code`; `code` in the initializer of a module constant | at the constant, the `comptime`, the size or the other `code` that is computed, related to the calls and to the place that was reached |
| CODE04 | `comptime`, `ast` or `code` in a text | in the text |
| CODE05 | the names for the types: another number, twice the same, or a name that is there already | in the text |
| CODE06 | a member of a package, or an ambient name, that no source names | in the text |
| CODE07 | the arrow does not fit `F` | in the text, at the parameter or the result |

Every finding of the language can come in a text too, with its own code.

**An error while the text is computed** is one of the program that computes: CONST04 with the message of the error, as for `comptime`. For an application the finding is at the call that selected it, with `code` as its first related place. Otherwise the finding is at `code`. In both cases the calls down to the `throw` follow. No text is produced. **An error in the text** has these data:

1. the place of `code` in its home. This is the primary place, and the order of all findings uses it;
2. the text, with the start of the place in it and the first position behind it, counted in units of UTF-16, like every place outside of the compiler;
3. the chain of applications, from the one that leads to the text directly to the one that the program calls. Each has the place of the call and the closed types;
4. for a finding about a quotation, the place of its arrow.

A related place can lie in the same text, for example the first use of a moved value.

**How it is shown.** Three things, one below the other:

    src/write.ts:12:19 FIELD04: `User` has no field `nam`
      12 |     const write = code<(x: T) => string>(writer(ast<T>()));
         |                   ^^^^
      in the text of this `code`, at 34:
         | x => "{" + '"name":' + stringify(x.nam) + "}"
         |                                  ^^^^^
      stringify<User> · src/list.ts:8:12
      show<{ name: string, user: User }> · src/main.ts:5:3

1. The place of `code`, as for every finding.
2. The line of the text with the mark below it, as for a source. Of a longer line there are at most 120 characters around the place, with `…` where something is cut. The number is the first position in the text. A related place in the text is shown in the same way.
3. The chain of applications with their closed types, the text itself first. There are at most five members. If there are more, the first three and the last two stay, with "… and 4 more" between them.

- A record without a name is written with its fields. A type that is longer than 80 characters is cut there, with `…`.
- Control characters of the text are escaped as in a source, such as `\n` and `\u{1b}`, and count as one character each. A mark stands below the whole escape.
- A name that is private in another package is not shown. The type is then called "a type of `package`".

The words and the drawing belong to the command; the diagnostic has the text, its positions and the chain as data.

`Reports` translates each place in a text when a finding or a limit arrives, so no check knows about it. A finding with the same code, the same place of `code` and the same piece of the text is reported once, for the first application, as the findings of instances are today.

**In the program that runs**, a made function is a function of the output like every other one. A trace names it as the backend does, in JavaScript `code`. A text has no file, so each operation of it has the place of the `code` that the program wrote. `Program.site` gives that place, also for source maps.

## 14. Tests

| File | Contents |
| --- | --- |
| `test/architecture/once.test.ts` | section 10 |
| `test/program/typing/computed.test.mjs` | texts without `code`: a client gives the text, the types and `F`. The grammar, with each refused form and its place, also behind characters beyond ASCII; the order of names, CODE04 to CODE07; the comparison of the header; bounds and shapes of the types that a text writes |
| `test/cases/corpus/code/texts.json` | one text: `F` with each way of passing, origins, `void`, a block, `new A(…)` and `is<A>(x)`, no type, one, two equal ones, two in both orders, a record without a name, `Vec<3>`, `uint8[size]` in the header and the body, `Indexed` only in a text, a record type only in a text |
| `test/cases/corpus/code/rounds.json` | types beside each other, nested types, a type that contains itself, two that contain each other, one that is reached after one text and after two, a method that only a claim about threads asks for (`send<Box<int32>>` with `T extends Sendable`, and the same with a type that gives SEND01), a generic function between two texts, two places with equal texts, one place reached on two ways |
| `test/cases/corpus/code/wrong-texts.json` | CODE02, CODE04, CODE05 and CODE07, each with its place in the text |
| `test/cases/corpus/code/text-positions.json` | names and references in the header, a local around the call, private members, `await` and `yield`, owned inputs, one text through two wrappers and two types |
| `test/cases/corpus/code/text-values.json` | a text that is known only at run time, own functions named `code` and `ast` |
| `test/cases/corpus/code/closed-inputs.json` | texts of constants, references in every position of a text, calls of one made function from several places |
| `test/cases/corpus/code/reached.json` | `code` behind three calls, reached and not reached, from a constant, `comptime`, a text, a size and a static argument |
| `test/cases/corpus/code/refused.json` | CODE01, CODE03, and an error while a text is computed; FIELD06 and AST01 in a function beside a text; an own function `code`; `code` reached by a text, a constant, `comptime`, a size and a static argument, directly and through three calls and a method of a bound; a branch that is not taken; one wrong text through two wrappers and two types; an unused function with an error that does not depend on the text |
| `test/cases/corpus/code/requests.json` | an argument with a `comptime` in an arrow, in a function that is generic and in one that is not; a cleanup method that calls a function of a text; CODE06: a text names only what a source asks a package for |
| `test/cases/corpus/code/later-values.json` | a width and a position with the value of a constant or of a `comptime`, in a text and in a function that it calls |
| `test/cases/corpus/code/bounds.json` | in a text: bounds of `Holder<Cat>`, also with a header elsewhere that waits, `uint8[size]` in a header, a shift and an index with a number from a function, a name that nothing has, moves, loans, a class with `@finish`, thread rules, unreachable code. Each program stands beside the same one with a written function, and both have the same finding |
| `test/cases/corpus/code/effects.json` | a handler around a made function that can fail and one that cannot; a `@drop` method whose text fails for one type and not for another; a text whose types add an instance with a release that fails, seen in every caller |
| `test/program/rounds.test.mjs` | the files and the roots in several orders give the same texts, the same first finding and the same output, also with several types at one place; the growing library ends at `depth`, one round earlier with one less; more rounds do not check the source of a body more often |
| `test/cases/corpus/code/quotes.json` | functions with `ast` parameters: two places with equal types, a generic function between the call and the arrow, two such parameters, a method, a function that calls itself, an arrow around the call, constants, a function without another parameter, a module constant, and `code` with the text of an arrow |
| `test/cases/corpus/code/quote-contexts.json` | what an arrow cannot have of the function or the class around it; AST02 for the types of an instance |
| `test/program/typing/quotes.test.mjs` | which calls have an instance of their own; a function with an `ast` parameter and one of the compiler as exports of a library, and through a re-export |
| `test/program/made.test.mjs` | the output has no AST, no text, no function that computes, no open target and no module more, and no made function that nothing runs; a project without `code` has no search |
| `test/evaluate/instances.test.mjs` | the operations of section 4 |
| `test/cases/corpus/code/findings.json` | the place in a text, also behind characters beyond ASCII, a related place, the applications through texts, functions and methods, one mistake in several texts, the private names of another package and of the own one |
| `command/contract/code.txt` | how the command shows a finding in a text: a long line, characters beyond ASCII and control characters before the place, a place at the first and the last character, a chain of five and of six, a record without a name, a related place in the text |

The cases of the whole language run once more with a text added to each project ([part 12](details/12-case-format.md#a-case-with-a-text-added)). It finds a check for which section 10 has a wrong decision, because then a right program gets a finding, or the compiler throws.
