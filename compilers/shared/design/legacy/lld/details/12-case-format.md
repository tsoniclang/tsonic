# [12. Cases of the language](../12-cases.md)

## 2. Format of a file

A file is a list of rules. A rule is a sentence of the language and the cases that show it. This example is one case from `loans/access/permission.json`. The reader gets its program from `loans/access/permission/writable-grant-never-widens-storage-10.ts`.

```json
{
  "rules": [
    {
      "rule": "a writable grant never widens storage, silently creates a temporary or retries a losing overload",
      "cases": [
        {
          "name": "writable-grant-never-widens-storage-10",
          "refused": [
            { "code": "ACCESS02", "at": "x", "start": 95, "end": 96, "related": [{ "at": "x:mut<int32|null>", "start": 15, "end": 32 }] }
          ]
        }
      ]
    }
  ]
}
```

The reader rejects unknown fields of a case or diagnostic and unknown dimensions in `limits` or `cuts`. The name of a case is unique in its file. Its full name is the path below `test/cases/corpus` without `.json`, followed by `:` and its name, for example `constants/failure/cleanup/inputs:pass-or-keep`. The path includes every subject folder between the group and the file.

### Input

| Field | Meaning | If absent |
| --- | --- | --- |
| `source` | the text of the only module: `app`, `entry`, with the paths `entry.ts` and `src/entry.ts`. Written only for a text with repeated parts | `modules` is present, or the program is in its file |
| `modules` | a list of `{ instance, module, logical, path, text or bytes, form }`. `bytes` is base64 for texts that are not UTF-8. With `form: true` the reader supplies a common form. | `source` is present or the reader loads it from the case file |
| `roots` | a list of `[instance, module]` | `[["app", "entry"]]` |
| `library` | `true` for a library | an application |
| `graph` | Only `true`. Include the five modules of the installed graph fixture. | no reader package |
| `ambient` | The `autoImport` lists by package instance. Preserve an explicit empty list. | `["lang:all"]` in shared cases |
| `maps` | a list of `[instance, specifier, [instance, module]]` | none |
| `libraries` | a list of described modules: `{ instance, module, native, content, items, refers, passes, omitted }` | none |
| `statements` | further calls of the interface after all others, each `[function, input, …]`, for statements that are wrong | none |
| `limits` | the limits that matter, by dimension | the shared case budgets in `read.mjs`, including 10000 diagnostics |

**Graph fixture.** Only `projectOf` expands `graph: true`. Take the five
modules of `test/project/graph-schema.mjs` in its reader instance with
its own module names. Map the application import `foreign` to the
fixture's entry. The case imports the declarations by name. No graph
name is implicit or selected by the runner. Each compiler sees the same
ordinary project, including the same origins and source limits. Reject
any other value for graph and any duplicate module identity in reader.
A case without the field gets no additional module, mapping or cost.

The corpus reader supplies `lang:all` once per source instance when
the case omits `ambient`. A case about imports or the setting itself
supplies its own map. An empty map requests ordinary package defaults.
Leave the compiler default and projects outside the corpus unchanged.

The JSON, XML and SQL examples read scalar numbers through `char.code`.
JSON recognizes a map by comparing its class declaration with that of
a known map. The two visible type arguments supply the key and value
types. An unrelated class with the same spelling follows the ordinary
class rule. Keep probes of unknown graph variants in the example's
own dispatch. Test names in scope and diagnostic positions against the
actual case text, including generated expressions and repeated sources.

Keep each subject together within the file limit in section 10 of the high-level design. Write short calls, places and lists together on a line. Source lines in a list remain separate strings so that their line breaks and offsets are exact.

A program is in files of its own. The case `name` of `loans/origins/kept-inputs.json` has its text in `loans/origins/kept-inputs/name.ts`. If it has `modules`, a row without `text`, `bytes` and `repeat` has its text in `loans/origins/kept-inputs/name/<instance>/<module>.ts`. The file has exactly the characters of the program, so offsets count from its first one. A case stays complete in the JSON file if it has a text with repeated parts, bytes that are not UTF-8, no module, or two modules with the same name. The reader refuses any other program in the JSON file, a missing file and a file that no case names.

A text is a string, a list of lines, `{ "file": "ast/json.tsonic.ts" }` for a file of the corpus, or `{ "parts": [...] }`. A part is a string or `{ "repeat": text, "times": n }`; `{i}` in the repeated text is the position of the repetition from 0, `{i+1}` a later number, and `{399-i}` a number that falls. A row of `modules` can also be `{ "repeat": module, "times": n }`, with the position in its texts. Apply the substitution to text, preserving non-text fields such as the `form` flag. Large programs are written with parts.

A declaration without a body has its description in the text of the module, as `attr(native({ … }))`. An item of a library is `{ id, name, native, text, facts }`. A type also has `members`, a list of `{ id, native, text, facts }`, even when empty. An absent `native` means the item name or the member id. Absent facts are empty. `refers` and `passes` are lists of `[name, id]`.

`omitted` lists `{ id, owner, name, count, reason, inputs }`. A member names its owner. Absent `owner` and `count` mean null. Each input is `{ at, type or kinds, values }`. The input list defaults to empty.

`facts` uses the fields of [part 11](../11-interface.md), including `fails`, `failslater`, `failsclose`, `ends`, `reenters`, `thread`, `requires`, `receiver`, `inputs` and `result`. Each input has `{ keeps, escapes, accepts, writes, calls, requires, values }`. The words are those of [the interface](../11-interface.md); `true` and `false` stand for `yes` and `no`, `{ "text": … }` for a condition with a text, `{ "input": n }` for the thread of an input, and `calls` lists what is possible. A field that is absent is not stated. `bootstrap/statements.mjs` turns this form into calls, also for the functions of the platform.

### Expectation

A case has exactly one of these:

| Field | Meaning |
| --- | --- |
| `accepted` | `true`, or the list of exported names of the roots in the order of the program |
| `refused` | all diagnostics in their order |
| `limited` | `{ dimension }`, and `used` and `requested` for `modules`, `bytes` and `diagnostics`. `requested` is a text, because the number can be larger than 2^53. |
| `invalid` | `{ code, field, instance, module, path, item }` of the issue; absent fields are null |

A diagnostic has `code`, `start`, `end` and `related`. `module` is present if it is not the first root. `at` repeats the text between `start` and `end`, shortened with `…` after 40 characters, so that a reader does not have to count. The reader of the cases compares it with the source. `expected`, `actual`, `spelling`, `production` and `reason` are present where the detail is part of the rule. The reader also accepts `expectedSource` and `actualSource` for written types. A requested detail missing from the result is a difference. A field absent from the expectation is not compared, except `module`, `related`, `text` and `applications`.

For a place in a text of `code`, the place is that of the `code`, and `text` has `at`, `start` and `end` in the text. `applications` has the `name` and the place of each application that leads to the text, the innermost first.

### Lower limits

`"cuts": ["work"]` selects the case that checks the boundary for work. Select one case per dimension. Each compiler finds its own smallest sufficient limit. At that limit it must give the same answer as the ordinary check. With one less it must report only that limit, with neither a program nor diagnostics. A regression in a particular operation has an ordinary case that names the defect.

### Calls

An accepted library can have `calls`, a nonempty list. Omit the field when there are no calls. The reader refuses an empty list. Calls run in their order in one instance of the module. If `accepted` is a list, the reader refuses a call of a function that is not in it.

```json
"calls": [
  { "call": "divide", "with": [7, 2], "gives": 3 },
  { "call": "divide", "with": [7, 0], "throws": "Division by zero" }
]
```

Numbers up to 32 bits and floats are JSON numbers. A 64-bit integer is `{ "integer": "9007199254740993" }`. A float that JSON has no number for is `{ "float": "NaN" }`, also `Infinity`, `-Infinity` and `-0`. A fixed array is a list. `throws` is the text of the error, for example `Division by zero` ([failure](../08-failure.md)). A `void` result is absent. If the function is `async`, the result is that of its task, and the next call starts afterwards. An object cannot be an argument: the program makes it. A result that depends on order is best a number or text that the program builds step by step.

The shared check in `cases.test.mjs` asks the interpreter for every call. It adds one constant for each to the first root of the case. The constant calls the function and compares its result or the message of the error it throws. If the root only passes the function on, import its exported name for the check.

A call that reaches an operation forbidden in the compiler has one more field, `"evaluation": "CONST03"` or `"evaluation": "CODE03"` ([part 7](../07-evaluation.md#7-what-may-not-run) and [part 23](../23-code.md)). Require exactly that finding at the added constant of this call. A missing, misplaced, additional or different finding fails the test. A call without this field must give the requested answer. A call that gives a task asks for the task itself during evaluation, because its later result belongs to the running program.

The test of every backend runs all the calls and checks their results or errors, including the calls that evaluation refused. For JavaScript this is `test/cases/cases.test.mjs` in `tsonic-js`.

A call with a mutable input needs a place. The interpreter test initializes a separate mutable local of the underlying type with the supplied value, then passes that local. Check both a correct result and a wrong one after mutation. Keep the calls that require native recording or an arrow made by `code` in the cases that run on each target. A generic function can reach `code` through one or more nested arrows. The target runs the result in both cases. The evaluator reports CODE03 at the added constant ([part 23](../23-code.md)). Include a read of the matching exported arrays in both forms.

For each constant check the added text belongs to the first root. Use the same extended text for its bytes and for naming its native declarations. A description whose text already differs is still invalid ([part 11](../11-interface.md)). Find the declaration by the exported name in the root. Follow any renaming and forwarding to read the input and result types. Call the public export even if a private function has the same spelling. Compare the number of elements of an array or list through a slice of the whole value, then compare each element in order, also when an element is itself a collection ([part 17](../17-arrays.md)).

## 3. Where the expectations come from

Derive the expectation from the rule under test. Keep the source bytes, module keys, calls and positions of every case. Compare both texts of the module key as in [part 11](../11-interface.md), including for generated text. Compare diagnostics in order, including the related places, applications and the specified details. Exercise the full current input, including native facts, descriptions, ambient modules and target forms. No earlier spelling, shifted position, alternative diagnostic or internal error can stand in for the expected outcome.

## 4. The command

```sh
node test/cases/run.mjs current [NAME ...]
```

A name selects a case, a file or a group. Without a name run them all. Print each difference and counts of agreements and differences by group. Report call coverage separately. Exit with status 1 on any difference or internal error. `npm test` runs `cases.test.mjs` and checks the required evaluation of each call. Keep the case and the correction that makes it agree together.

### A case with a text added

A made function comes after the checks of the project, so each check has to be right for rows that are added later ([part 23](../23-code.md#10-checks-that-run-once)). To find a check that is not, a case is checked once more with a [`code`](../23-code.md) added. `addedTo(compiler)` of `added.mjs` makes a compiler from a compiler, with the same two functions, so `judge.mjs` compares as always.

- The project gets one more module beside the first root. It has a class with a bound and a function that calls a `code`. The text writes a record type and applies the class to it.
- The first root gets one more line at its end, which imports this function. So the search comes to the text, and no place in the case moves. A finding at the end of the root, such as a missing `main`, is compared with the end as it was. Leave positions in every other module unchanged.
- The outcome, all findings with their places, and the results of the calls have to be those of the case.
- An accepted case has to have the finding of a wrong text, if the added text is wrong. So it is known that the text was read.

One project with two causes is not a case. Without a text only the first is found, and with one both are ([part 7](../07-evaluation.md#independent-failures)). `added.test.mjs` has it as a test of its own, which states both outcomes with their places.

Left out are

- the cases with `limits`, `cuts` or `limited`, because the added module counts in every account,
- the cases that are `invalid` or have a finding of the grammar (`SYN…`), because no text is read then. The line would also belong to a construct that has no end.

A case whose first root is not UTF-8 stays as it is.

## 5. What is no case

- Rows of the `Program`: `test/program` and `test/verify`.
- Exact numbers of steps: each compiler counts its own. `cuts` checks one below the first sufficient limit.
- What only a caller in JavaScript can do wrong: `test/project` and `test/public` ([interface](../11-interface.md)).
- Reading files: the command of a backend does it.

### Programs that are made

`test/escapes` makes programs for rules that hold for many combinations. Some sets compare different forms of the same program. Others judge one program at a time by the rule or by a model.

For a row given to `check` in `outcomes.mjs`, the compiler must refuse the wrong program with the given code. It must have exactly one finding unless the row says `more`, in which case the code must come first. Its twin differs only in what makes the first program wrong and must be accepted. The row has `right: null` only when the language refuses the operation for every choice of the value.

**Loans that try to get out.** Each program puts a value with a loan of a local where it would outlive the local. It has to be ORIGIN02, once, or LOAN02 if the value is used in the same function after the local. Where the operation allows a value without such a loan, the twin uses it and has to be accepted. So a way that the compiler forgets shows up as an accepted program, and a rule that refuses too much as a refused twin.

| File | Has |
| --- | --- |
| `test/escapes/ways-in.mjs` | the ways to a place in an object: fields, loans one after the other, functions, methods, closures, bounds, views, interface values, the tests of a union, elements, slices, parts of a split. Each with the owners of the object: a result, the caller, an object with identity, a `Mutex` |
| `test/escapes/ways-out.mjs` | the containers, also one in another, and the ways out of a function: results, blocks, functions, patterns, fields, elements, maps, constructors, closures, functions that may keep the value, tasks, sequences, shared storage. What is held is a class with a loan, a function, an interface value or a slice |
| `test/escapes/open/types.mjs` | a loan of a local that comes into a value of an open type: `T` alone, in a record, classes, a list, a map, a union, with a bound and with a second parameter. Each with a function value, a method, an interface method, a generic function and the method of a bound as what lends the place, and with the uses of the value afterwards. Here the twin is the same program with a class in place of `T`, and an instance with this class. All three have the same findings |
| `test/escapes/threads/transfer.mjs` | what cannot go to another thread, in every container, by every way that asks: a handle, `Arc`, `Weak` and `Mutex` of one, an object with identity, a function, an interface value, a task, a sequence, `Unknown`, a class with a loan, and a class whose method or release is tied |
| `test/escapes/threads/bodies.mjs` | what a method does that ties it to its thread: calls, functions as values, functions for a library, every way to release something, and what stays unknown. Each in a method, behind a function, in a part, in a generic class and in its definition |
| `test/escapes/threads/library.mjs` | the library that these two use |
| `test/escapes/given-away.mjs` | what can happen to a place after its value was given away: 19 kinds of places, 35 ways to give a value away or to give it on some paths, and 13 uses, with 4 more for an object that has lost a part. The right program fills the place before |
| `test/escapes/unions/known-arms.mjs` | sequences of steps with a union that has an arm that somebody has to finish: writes, tests, branches, loops, returns, calls that can fail, loans for change, the end of the value, moves away and back. The place is a local, an input, a field of an object that ends or that is being made, and a field of a record. The file has the rule in its simplest form and says with it which programs are wrong |
| `test/escapes/no-owner.mjs` | places that do not own their value, or whose owner needs it later: elements, everything behind a loan, shared values, captures of a function that can run again, the fields of an object with a hook |
| `test/escapes/led.mjs` | what a function does in a handler or a finalizer that only a failed release leads to: 42 operations, in 8 places, with 8 callers. 13 things lead there, 3 of them returns whose result waits. The function gives a number or an owner. The twin gets there by a written `throw` |
| `test/escapes/open/ways.mjs`, `test/escapes/open/shapes.mjs` | generic functions in which only the error of a type parameter leads somewhere, with types whose release fails and with others. The twin has the types written into it |
| `test/escapes/results.mjs` | one to four results that nobody gets, one after the other in one body: 7 ways from one to the next, 5 forms of the return, 3 owners beside it, 3 ends. They have no twin |
| `test/escapes/unions/bodies.mjs` | random bodies with places whose type is a union: one arm has to be finished, one cleans itself up, the others need nothing. They have tests, `switch`, loops, handlers and finalizers in each other, jumps, calls and releases that fail, results that nobody gets, and loans. The places are locals, inputs, fields of an object that ends or is being made, a loan of a place, or stand in a task, in a sequence that can be closed early, or in a generic function: of the type parameter itself, or of a class with it. Two forms have no such place. Their bodies are only about regions, results that nobody gets, and releases that fail, in a function and in a task. They have no twin, and can be wrong. `least` makes a body smaller as long as it shows the same error |
| `test/escapes/unions/judge.mjs` | what such a body does, for every input and every place where it can be closed, and what is wrong with it: a value that nobody finishes, or a place that is used without a value |
| `test/escapes/unions/conditions.mjs` | conditions of several parts about a union of which somebody has to finish an arm, built at random. For each way of the condition one program needs the narrow type there, and the other one that nothing is owed: both are right, or both are wrong. The file runs the condition itself for all values. So it also says where nothing may be free of the duty. `small` gives all conditions with up to three tests, with `&&`, `\|\|`, `!` and `? :`. For these the answer of the compiler is exactly that of the values |
| `test/escapes/unions/writes.mjs` | a write behind such a condition, with a statement in between: a change of the place or of the one beside it, directly, by a `mut` input, by an arrow, in a loop or beside an error, or a way out. The places are lent, and in one form the union has a type parameter that is one of the other arms in the instance. The two programs of each condition are both right or both wrong, and a value is never lost in one that is accepted |
| `test/escapes/unions/model.mjs` | what these programs do by the rules of the language |
| `test/escapes/outcomes.mjs`, `test/escapes/escapes.test.mjs` | the comparison, and the tests |

**Released exactly once.** Every object in the programs of `given-away.mjs` counts when it is made, when it is released, and when it is released again. A backend runs the right programs, for both values of a condition, and compares. The JavaScript target does this in `test/emit/releases/given-away.test.mjs`. The ordinary tests take a stride of eight. Include the first legal example of each pair missing from that sample. Cover every place and transfer, place and subsequent use, and transfer and subsequent use that can occur together. Include the four uses of the enclosing object where there is one. Check the pairs against the full set. `EVERY=1` takes all of them. The right programs of `known-arms.mjs` count in the same way, for every answer of their conditions: each object has ended once.

**Two ways to the same place.** The programs of `led.mjs`, `open/ways.mjs` and `open/shapes.mjs` come in pairs of another kind: both are right, or both have findings of the same codes. So nothing has to be written down about what is right. Each has values with a cleanup method that cannot fail beside those that can, because an error that is taken for possible is a mistake too.

**A second opinion.** Two forms of a program can have the same mistake, and then comparing them shows nothing. So a backend also compares what a program gives with `model.mjs`. This walks over the source and does what [RESOURCES.md](../../../../../../docs/language/RESOURCES.md) and [part 8](../08-failure.md) say, with one place for each value. It shares nothing with the compiler: no types, no facts, no exits. It knows only the part of the language that these programs use. What it gives has the order of all releases in it. The comparisons belong to the shared generated sets. The ordinary tests take a part of the programs. `EVERY` and `FROM` choose others, and `EVERY=1` takes all.

**Bodies that can be wrong.** The bodies of `bodies.mjs` are random, so the judge has to say which of them are right. The rule has one direction: a body that the frontend accepts is not wrong for any input, and a backend gives for it what the judge says. The other direction does not hold. The judge knows only the ways that a program takes, and the frontend also refuses for a way that no input takes. So the test asks only that more than half of the bodies are accepted and a fifth refused. The JavaScript target runs them in `test/emit/frame/bodies.test.mjs`. `COUNT` and `SEED` choose others.

**What cannot be written.** These combinations have no program, because the language does not have them:

| What | Why it cannot hold or carry a loan |
| --- | --- |
| `Set`, and the keys of a `Map` | keys are texts, truth values and integers (BOUND01) |
| `Atomic` | integers and truth values only |
| an error that is thrown | only `Error` can be thrown, and it holds a text |
| a constant of a module | the compiler works out its value, so there is no local |
| a value for another thread | a class with a loan, a function and an interface value are not `Send` (BOUND01, SEND01) |
| a live MutexGuard inside a container across await | SUSPEND03 at the wait |
| a pin | it has no name in the source and ends with the write that made it |
| a name of a pattern for change | a pattern lends for reading only (PATTERN03), except the parts of a `split` |
| an item of `for…of` for change | the loop owns the item or lends it for reading |
| a function that goes to another thread, with what it has captured | no function type is `Send`. The work is a method of an object |
| an error that goes to another thread with something inside | `Error` holds a text |
| a class with a type parameter bounded by `Send`, as the input of a type function | the kinds do not fit (KIND02) |
| a function type whose result has a loan, for the result of a thread | it would have to name the origin (ORIGIN01) |
| a value that is given away by a `throw` | `Error` holds a text. The programs give it away and throw afterwards |
| a value that is given away by a `split` | a `split` only lends |
| an item that a loop takes and gives away | the loop owns the items and lends them (MOVE01) |
| a field that a constructor gives away | the object is not finished (MOVE01). It is in `no-owner.mjs` |

A combination that the language cannot write has its reason beside the list. The positions of the findings are in the corpus, in `loans/origins/places.json`.

### A value at a change of control

The unit is a holder in a particular control path. It is easy to test every way to hold something and every kind of exit separately, and still miss a release when that exit belongs to the scope that holds it. Use the full product, six rows by eight columns. Each pair has a runnable case. Each forbidden crossing has a second program with the operation on the wrong side. Refusing the runnable case fails the test too.

| Holder | What it keeps | How the program observes it |
| --- | --- | --- |
| function with a borrowed capture | a local object until the call | invoke the function and read the number of the object |
| function with an owned capture | the object given to the arrow | invoke the function and observe the release of the capture |
| loan | a read of the local object through an explicit loan | read the number through the loan and then observe release of its owner |
| owner | an object with a drop method | read its field directly |
| interface | an object reached through an interface value | call the method of the actual supplier |
| guard | a loan for change of the payload of a mutex | change the number and read it through the guard, then take the same lock again |

Use one object with the number of the occurrence. The drop method records that number with a distinct offset. The name of a guard can only occur before its value, so passing it to a logging function would test a different program. Instead a finalizer outside its scope takes the same lock and reports what it reads. A guard still held at that point would cause reentry. A stale payload would give the wrong number. Both observations are required.

| Place | Paths that have to run |
| --- | --- |
| if | choose the first and the second arm |
| switch | take a named case and the default. Each case ends by itself, so no break is written |
| loop | leave immediately, or continue into the next round and then break |
| try | leave normally, or throw to a handler. Both go through the finalizer |
| await | resume after a turn of the target and use the saved value, or use two scopes as below |
| yield | take the first item and stop, or advance to the last item and the end |
| task | await completion after a real wait |
| thread | run the body on another thread. Test the capability of what it receives separately |

The two arms have different numbers. An occurrence in the first round or the try has number 1, the next round or handler has number 2, the finalizer has number 3. Every path sums the numbers it actually reads. The program calls an external recorder and returns the sum or the yielded items. The test then asks for the ordered log, which empties it before another call. No source inspects a counter to choose the next branch.

#### What can cross

Keep the frame-owned object, its named read, the borrowing and owning closures and the owning interface across the wait or yield. Apply the [four crossing conditions](../09-concurrency.md#5-what-lives-across-a-suspension) to the named read and borrowed capture. Read each holder on resumption. Closing at the yield must retire the loan and end its owner once without resuming the body. Retain the separate-scope controls. At await test unsupported caller storage both directly and through a borrowed capture. Check possible conflicting replacement separately in the crossing cases of part 12.

A synchronous guard cannot cross. In its accepted case end the first scope before suspension and start the second on resumption. Keeping the guard live for cleanup gives SUSPEND03 at the suspension. Reading its payload after resumption gives another SUSPEND03 at that use.

The task column has a different question. The task starts on this thread, suspends and then makes the holder in its own frame. Even a holder that cannot cross a suspension is allowed there. The shared caller awaits the result and checks acquisition, use and release. Targets with immediate close also test each holder with a caller that gives up the pending task before resumption. No holder has been made at that point. See [ending ownership of a task](../09-concurrency.md#ending-ownership-of-a-task). The task stays on the thread where it began ([part 9](../09-concurrency.md#a-task-stays-on-its-thread)).

The language has no operation to start a thread. For this column the target runs the emitted body on another thread. The runner sends the inputs to the target's adapter. Never send an active task, a closure, an interface, a guard or a loan to that thread. The positive program demands a `Send` argument. It uses a concrete owner where one is transferable and otherwise a number from which it makes the holder locally. A second program for each forbidden transfer demands the capability of the holder itself. A function value, even with an owning capture, an interface value and an object containing a loan do not satisfy the bound (BOUND01). A naked loan used as an ordinary input would just lend its referent to the call. Use a field holding the loan to test sending the loan itself. An adapter that cannot start a thread has no evidence for running this column. A call on the program thread alone cannot supply it.

#### Calculation and failures

The calculation has no input from the compiler or a target. For occurrence `i`, its four records are `10 + i` for acquisition, `20 + i` for use, `30 + i` for release or successful reacquisition, and `40 + i` for leaving the surrounding finalizer. Use the following order of occurrences.

- The selected branch alone for if and switch.
- 1 alone, or 1 then 2, for the loop.
- 1 and 3, or 1, 2 and 3, for the try.
- The first acquisition, marker 8 on resumption, then use and both closing records for a holder that can stay. For a holder that cannot stay, occurrence 1 in full, marker 8, then occurrence 2 in full.
- At an early close of the sequence, the first item is 8. For a holder that can stay, keep just the acquisition and the two closing records. Otherwise keep the complete first occurrence. There is no resumption marker. A full iteration also gives the sum as the last item.
- In a completed task the resumption marker precedes the complete occurrence. Only the immediate-close target suites require the exact log `[7]` when the caller records 7 and leaves before resumption. On JavaScript the pending task can still resume.
- In the thread, one complete occurrence with the received number.

A program that requires immediate task close lives once in `test/cases/generated` with its own comparison, runs in shared preparation, and executes only in the C#, Rust and Mojo suites alongside the complete common corpus.

The runner compares the returned values, any failure, and every record in order. It checks six holders at each place, both sides of each choice and the specified refusals. No leg of the product depends on a random sample. Each program names its holder and place so a missing pair and a wrong comparison identify the same small source.
