# Typed JSON

The package owns JSON syntax and conversion. The frontend owns type
descriptions, typed code generation and ownership checks under LLD 13,
20, 22 and 23. A shared parser preserves the spelling of numbers and
rejects duplicate names before construction. Converting numbers through
a platform floating-point value can lose 64-bit integers. Inserting
members into a dictionary first can hide duplicate names.

## Package boundary

One npm archive supplies `@tsonic/json` for JavaScript, Mojo, C# and Rust.
It includes the sources and build inputs below, the README and the
license. Check the README example against the archive on each target.

| File | Responsibility |
| --- | --- |
| package.json | Installed package contents and test command |
| json.csproj | C# provider project |
| Cargo.toml | Rust crate and runtime dependency |
| pixi.toml | Required Mojo compiler version |
| tsonic.json | Package name, supported targets and private modules |
| src/index.ts | The public functions below |
| src/reader.ts | Syntax, compact rows, lookup, positions and input paths |
| src/units.ts | Private text access at scalar boundaries |
| src/units.mjs | Read UTF-16 and slice the original string |
| src/units.mojo | Read UTF-8 and slice the original string |
| src/units.cs | C# UTF-16 cursor and text extraction |
| src/native.rs | Rust crate root |
| src/units.rs | Rust UTF-8 cursor and text extraction |
| src/units.rules.json | Text access and boundary conditions |
| src/__init__.mojo | Native package marker |
| src/generate.ts | Typed readers, union selection and typed writers |
| src/writer.ts | Output text, indentation and output paths |
| src/path.ts | String quoting, field names in paths and the path depth limit |
| test/support/structure.mjs | Compare the module map, public boundary, import order, inventories and limits with the checkout |
| test/support/run.mjs | Build and run independent clients in test/cases and check diagnostics in test/refused |
| README.md | Client example and supported values |

`parse<T>(source: string): T` reads one complete value and returns an owned
result. `stringify<T>(value: T): string` borrows its input and returns compact
JSON. `stringify<T>(value: T, indent: uint32): string` uses that many spaces
per level, a newline before each item and closing delimiter of a nonempty
container, and a space after each colon. Zero means compact output.

In a quoted control escape each hexadecimal digit comes from a number
between 0 and 15. Its code point must be ASCII. Failure of that conversion
is an internal error. Omitting a digit would produce invalid JSON.

## Structure

The package provides one importable module. The typed functions call a
generator which uses the reader and writer. Both use path formatting.
Imports between files must have no cycle. The table above gives the full
paths of the package and runner files. The test tables name the clients
and their companions.

| Module folder | Owns | May import | Public files | Part | Tests |
| --- | --- | --- | --- | --- | --- |
| `src` | Typed JSON input and output | — | `index.ts` | Typed functions, reading and writing, unions and failures | `test/cases`, `test/cost`, `test/native`, `test/refused` |

| Test folder | Files |
| --- | --- |
| `test/cases` | `test/cases/basic.ts`, `test/cases/classes.ts`, `test/cases/cursor.ts`, `test/cases/collections.ts`, `test/cases/construct.ts`, `test/cases/depth.ts`, `test/cases/errors.ts`, `test/cases/nested-unions.ts`, `test/cases/numbers.ts`, `test/cases/objects.ts`, `test/cases/optional.ts`, `test/cases/paths.ts`, `test/cases/syntax.ts`, `test/cases/unions.ts` |
| `test/cost` | `test/cost/json.ts`, `test/cost/json.mjs`, `test/cost/json.mojo`, `test/cost/json.cs`, `test/cost/json.rs` |
| `test/native` | `test/native/Probe.cs`, `test/native/probe.rs` |
| `test/refused` | `test/refused/finish.ts`, `test/refused/finish.txt`, `test/refused/hidden.ts`, `test/refused/hidden.txt`, `test/refused/incomplete.ts`, `test/refused/incomplete.txt`, `test/refused/internal.ts`, `test/refused/internal.txt`, `test/refused/private.ts`, `test/refused/private.txt`, `test/refused/set.ts`, `test/refused/set.txt` |

A file has at most 600 lines, preferably 500. A folder has at most 20
units, preferably 15. Count a file and companions such as `x.ts`,
`x.rules.json`, `x.mjs` and `x.out` once. Subfolders do not count.
Group three or more names starting with the same word under that word.
Divide by subject. Only test tools use `support`. The names `internal`,
`misc`, `common` and `helpers` give no subject. Tests belong below
their subject, never directly in `test`. The runner checks these rules,
the declared public files and all file lists before running the clients.

## Typed functions

At compile time, inspect one level of `ast<T>()` for each closed type. Use
`code` with a typed arrow and the ordered child type references. Child calls
use the same generic functions. A recursive class containing a list of itself
therefore reuses its closed instance. Quote field names in
generated literals. For known fields generate the quoted name and colon
at compile time. Dynamic map keys
use the same quoting operation at run time.
The input document never contributes program text.

### Generator cases

The compiler evaluates `src/generate.ts`. The installed clients exercise
the selected code. The table names the type forms used to select each path.
Case names refer to `test/cases` unless marked as refusals.

| Decision | Type forms and expected results | Clients |
| --- | --- | --- |
| Scalar conversion | null, boolean and string tokens, signed and unsigned integers of all four widths, two floating types. Check bounds, exact text and invalid tokens. | numbers.ts, syntax.ts, unions.ts |
| Sequence | Variable lists, empty and nonempty fixed arrays. Check fixed length, nested elements and selection within a union. | collections.ts, errors.ts, nested-unions.ts, unions.ts |
| Dictionary | String keys select objects. Other keys select pairs. Test both forms inside unions, duplicate keys, wrong lengths, empty and indented output. | collections.ts, objects.ts, nested-unions.ts, unions.ts |
| Member lookup | Required members, missing nullable fields, a null-only field, explicit null and nested nullable selections. | basic.ts, optional.ts, objects.ts, classes.ts |
| Object generation | Empty and populated classes and records, recursive and owned fields, constructor order, rest and nullable inputs, constructor failure, cleanup and exact field order. | classes.ts, construct.ts, objects.ts, paths.ts |
| Class refusal | Hidden fields, finish obligation, nonpublic constructor and constructor missing a public field. | refused/hidden.ts, refused/finish.ts, refused/private.ts, refused/incomplete.ts |
| Union dispatch | Single nullable member, several alternatives, exact and partial matches, ambiguous and missing alternatives. No construction of unselected members. Check each writer arm. | unions.ts, nested-unions.ts, optional.ts, objects.ts, construct.ts |
| Type descriptions | Set has no description and the compiler rejects it before generation. | refused/set.ts |

LLD 22 enumerates every basic name and reserves `LaterType` without a
constructible value. The two errors for an unknown scalar or description
name the unexpected BasicType or reserved LaterType and identify the
compiler type description as its source. The generator emits arrows for reading, writing
and ranking only.

## Reading and writing

Validate the complete input before constructing values. An iterative scanner
records a value’s kind, text or number spelling, input position, parent, name
or index, size and the first token after its subtree. Parent links track open
containers. Count UTF-16 code units as the scanner advances. An input
character above U+FFFF contributes two units, every other character one.
Store the current count at the start of a token and report it on errors.

A malformed suffix must win over a constructor error in an earlier
element. Therefore validate all syntax first. Store one sequential table
with numeric columns for kind, payload, parent, label, UTF-16 position,
size and end. Use a row number for each value. There is no object per
row and no separate stack of paths. The parallel lists grow by row count,
so the number of columns places no additional limit on the input.
At the start reserve each numeric column once. Estimate one token per ten
native text units, plus two slots for the sentinel and root. Cap the hint
at 1,024 rows (28 KiB across the seven uint32 columns). This bounds the
space reserved for a long string with no structure. Denser documents
grow normally. The private `unitCount` function reads the native length
without scanning the source.

The reader validates every token and stores rows before calling constructors.
A general reader that builds and traverses rows does more work than
a typed reader such as serde decoding directly into a struct. Compare
the same inputs and checks, allowing for this extra work.

The scanner owns one source string. Lend it to the native reads. Store
the first plain run directly, without concatenating an empty prefix.
Document.key and Document.text lend the stored string from the document.
The caller takes its own value when the result outlives the document.
For plain ASCII output append the opening quote, value and closing quote
directly to the writer. Use the shared escaping rules for other strings.
When converting a record or class, first compare the expected name at
the next child. On a mismatch search the object in the usual way. An
omitted nullable field does not consume the next child.

The scanner tracks a native position for slicing and a UTF-16 offset
for diagnostics. `unitCount` gives the native length. `unit` reports the
following codes at a scalar boundary.

| Input | JavaScript and C# (UTF-16) | Mojo and Rust (UTF-8) | UTF-16 advance |
| --- | --- | --- | --- |
| ASCII | 0–127 | 0–127 | 1 |
| End of text | 128 | 128 | 0 |
| U+0080 through U+07FF | 129 | 130 | 1 |
| Other non-ASCII BMP scalar | 129 | 131 | 1 |
| Supplementary scalar | 134 | 136 | 2 |

Subtract 128 from a non-ASCII code for a one-unit UTF-16 advance,
or 132 for a two-unit advance, to get the native width. Only a
high surrogate followed by a low surrogate gets code 134. An isolated
surrogate in a native UTF-16 input gets 129. Direct JavaScript callers
must supply well-formed text. The truncation test checks that even a
trailing high surrogate cannot advance past the end. The scanner still
rejects unpaired JSON surrogate escapes.

`plainEnd` skips ASCII 32 through 127 inclusive except for quotes and
backslashes. The two positions advance equally across that run. The
writer uses the same check. `part` returns the original range for a
number or an unescaped run. C# borrows a read-only span and Rust borrows
a string slice. Only `part` materializes a string on those targets.
No provider retains the borrowed input. All four operations may run
on any thread without callbacks. The three that take offsets require
scalar boundaries in the same immutable text. Under those conditions
they cannot fail. Parsing runs at runtime and type-directed generation
takes place at compile time.

Both directions admit at most 1,000 nested containers, counting each
object and array, including the outermost. Before entering another,
report "nested more than 1000 deep" at its path. This bounds the stack
depth of recursively generated code. The scanner counts open
containers even inside ignored fields. The writer uses the length of its
path when starting a container. A scalar at depth 1,000 is valid.
The same check covers a map encoded as an array of pairs.

For an object of at most eight members, walk its immediate child
tokens by their subtree end to find names and detect duplicates. The ninth
member creates an index of the decoded names including the earlier eight.
Each token stores a numeric kind. For strings and numbers the payload
is an index into the document's text list. For a Boolean it is zero or one.
For an object the payload is one plus its index in the table list, or zero
for a small object. Null and arrays have no payload. Each child's label
is its array index or the index of its decoded name in the text list.
The generator uses the scanner's kind constants when emitting tests.
Token zero stands for an omitted nullable field. The root is token one. Skip a validated subtree by
its end index. Typed readers borrow the document.

Reject malformed numbers, invalid escapes, unpaired surrogates, duplicate
decoded names and trailing input even in documents with ignored fields.
Read unescaped text with a single slice. For unescaped output, surround
the original string with quotation marks. Append escaped runs to the output string in order. Check other output
text by iterating scalar codes. Only a string with an escape needs
positions to slice it. The writer appends to one string
and builds its indentation unit on demand. A field or index is pending
until a container opens. Push only container labels, then pop at the
closing delimiter. Render the open labels and pending leaf only on error.
Write integer text directly. Only floating values need a nonfinite check. Read path
segments in reverse index order without popping them. Decode a high
surrogate only with a following low surrogate. The scalar conversion
rejects a lone low surrogate. A truncated escape reports the offset at
the end of the input.

| Type | Representation and rule |
| --- | --- |
| null, boolean, string | JSON literals and strings. Combine surrogate pairs. Escape controls, quotation marks and backslashes on output. |
| Integer | Require an integer token in the requested range. Parse the original spelling in the requested type. |
| Floating point | Accept decimal and exponent forms. Reject overflow and nonfinite output. |
| List or fixed array | Use an array in index order. Check a fixed length before construction. |
| Map with string keys | Use an object in iteration order. |
| Other supported maps | Use an array of key and value pairs in iteration order. Require unique typed keys. |
| Record or class | Use an object. Ignore unknown names. Omitted nullable fields become null. Require the other fields. Write records in layout order and classes in field declaration order. |

Read classes through a public constructor covering their fields. Pass values
in constructor order, moving owned inputs and spreading rest inputs. Reject
hidden fields, incomplete construction and a finish obligation on read.
Preserve ordinary cleanup on every exit.

## Unions

Recognize null through the absent flag. For multiple alternatives, validate
kinds, required names, nested values, lengths and scalar ranges without
constructing class instances. A match that recognizes every name in the
input outranks one ignoring any name. This includes names inside every
field, list or fixed-array element and map value. A child that fails rules
out its parent. A child that ignores names makes the parent a partial
match. An object that ignores a name of its own is also partial. Extra
names do not count towards a score. Select the unique highest match.
Zero matches and ties fail. For an object with a and b, a member declaring
both wins over one declaring only a. Two members declaring a and b separately
tie. Construct the selected value once and propagate any constructor failure.
Write the actual member using the language’s type tests. The typed reader validates
the winner once. After each earlier member has been excluded, the last
member is the only possible reader or writer. Distinct types with the
same representation may give ambiguous input.

The cases in `test/cases/unions.ts` and `test/cases/nested-unions.ts` cover
selection at the root and across containers, including ties and failures.
A record in an outer choice can itself contain a choice of two non-null
types. A unique match on the inner field selects the record. An inner
tie gives that record no rank, so the outer choice can fail with no
matching member.

## Failures

Throw an Error with a path starting at `$`. Use field names, zero-based
indices and quoted brackets for other names. Syntax failures include a
zero-based UTF-16 position. Report a missing field at its own path and a
constructor failure at its object. Report the first unwritable value at its
path. Reject unsupported types during generation. For a class rejected by a generator guard, require CONST04 at the client call with the reason thrown by the guard and the guard line in the related locations. Never include the full
input in an error.

## Public calls

The installed-client runner inspects resolved calls using the shared
JavaScript target reader. The default run uses
JavaScript. Setting `TSONIC_DRIVER` selects the Mojo installed client driver
and runs both an optimized build and one with the
[host memory check](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/08-tests.md#memory-checks).
Each run uses a fresh folder and checks all results, status codes and resolved
public calls independently. Successful programs have empty output. A
refusal requires build exit status 1 and the same diagnostic on JavaScript
and Mojo. Each public function in
`src/index.ts` has its own declaration location. The two writer overloads
must both be called. Missing calls fail the run. The tests in `test/refused`
exercise diagnostics and never count towards this check. Set `TSONIC_USES`
to the path of the JavaScript target’s `test/support/uses.mjs` and
`TSONIC_ROOT` to the compiler root when the checkouts are not siblings.

The check in `test/support/run.mjs` compares the public modules from `tsonic.json`
and the declarations of `src/index.ts` with the package boundary above.
The only public module is `index.ts`. Every exported function starts at the
beginning of a line. The example in `README.md` is the client in
`test/cases/basic.ts`. Its two writes compare the complete strings.
The full run checks the example, the signatures and the resolved calls
together. For sibling checkouts the reader and compiler are beside `libs`,
one level above the package's parent.

| Client | Required observation |
| --- | --- |
| `test/cases/cursor.ts` | Key order, omitted and escaped names, errors after multibyte input, a malformed suffix before a failing constructor and the path of a nonfinite list element |
| `test/cases/syntax.ts` | Truncated escapes, both surrogate errors, hexadecimal digits of both cases, escaped controls, supplementary characters at escape and text boundaries, embedded NUL and rejection of invalid UTF-8 at string construction |
| `test/cases/numbers.ts` | Every integer width and its limits, signed zero, exponent overflow, largest decimal exponent, minimum subnormal and a 17-digit round trip |
| `test/cases/depth.ts` | At depths 1,000, 1,001 and 100,000, read and write a chain of objects with child lists and check the path of the first rejected container |
| `test/cases/unions.ts` | First, middle and final alternatives on both input and output, malformed map pairs and nested kind mismatches |
| `test/cases/paths.ts` | Empty and quoted names, nested indices, the first nonfinite value, UTF-16 offsets after a supplementary character, and a failed constructor at its own path |
| `test/cases/objects.ts` | Empty class and map output, indentation of a map with key and value pairs, a borrowed input after both writer calls, selection by a nullable nested field, lookup and duplicate detection on either side of the ninth member |
| `test/refused/set.ts`, `test/refused/set.txt` | A set has no type description, so the compiler reports AST02 |

## Paired measurements

Run the [paired measurements](https://github.com/tsoniclang/node-js/blob/main/docs/design.md#paired-measurements)
on one core. Require identical results. Compare the best of 15 paired
measurements on each side under the [shared limits](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#cost-on-each-target). Keep
measurements separate from declaration coverage and ordinary tests.

Time class parsing, class writing, list parsing and list writing
separately. Construct the input before the timed loop. The same Tsonic
client runs on all four targets. Compare JavaScript to JSON.parse with
checked fields and a constructor and JSON.stringify. Compare Mojo to
direct json-c calls converting to and from the same typed fields.
The C# control uses System.Text.Json with its generated serialization
context. The Rust control uses serde and serde_json.
Exercise the same well-formed documents and verify all decoded fields
and exact serialized text. A successful comparison covers this input
shape only. Duplicate rejection and number spelling remain independent
correctness requirements.

The JavaScript limits for `parseClass` and `parseList` are 3.0 times
the handwritten time. The handwritten client uses the native
`JSON.parse` and loses duplicate names and the original number spelling.
The typed reader validates the entire document, rejects duplicate
decoded names and noninteger spellings of integers, and records UTF-16
positions before constructing the first value. The JavaScript
`writeList` limit is 1.5. The typed writer maintains the nesting depth,
error path and field order for each element while the handwritten client
serializes this known shape in one native `JSON.stringify` call.
The Mojo `parseClass` limit is 1.5. It includes the same full validation
and diagnostic positions when the handwritten json-c call reads only the
two expected fields. These limits leave all result checks in force.

## Measurements

The input was a 50,000,001-byte array of two million identical
`{"id":1234,"name":"abc"}` records. The typed calls read and wrote an
array of records with a `uint32` and a `string` field. The handwritten Mojo
control accepted only this shape and unescaped names. Each run compared
the written string with the input.

The machine ran Linux x86-64 on an AMD Ryzen 9 5900X. The JavaScript
runs used Node 26.13.1 and the JavaScript target 0.3.0. Optimized builds
used Mojo 1.3.0. The Mojo target was at `787b402` for the final Position
measurement and `7692c33` for the earlier UTF-8 comparison.
The table gives the best time for each operation in five separate
processes. Input construction and result checks took place outside
the timed intervals. The memory
column gives the range of peak resident sizes for the entire process.

| Implementation | Read (ms) | Write (ms) | Peak (KiB) |
| --- | ---: | ---: | ---: |
| JavaScript target, Position | 2543.9 | 916.1 | 1351392–1478852 |
| JavaScript target, UTF-8 byte offsets | 2972.5 | 1173.0 | 1563912–1676288 |
| Mojo target, Position | 1244.2 | 159.8 | 583512–584176 |
| Mojo target, UTF-8 byte offsets | 950.6 | 169.5 | 526704–527500 |
| Node JSON.parse and JSON.stringify | 380.2 | 120.0 | 372252–373528 |
| Handwritten Mojo | 73.3 | 86.5 | 211600–211880 |

These figures cover the `Position` implementation on JavaScript and Mojo. The byte-offset experiment
kept the UTF-8 bytes of the whole input and decoded numbers and unescaped
strings when requested by the typed reader. Both versions used the same
writer.

## Native cursor tests

`test/native/probe.rs` checks UTF-8 byte positions, UTF-16 counts,
substring boundaries and the ASCII scan, including DEL. The C# probe
in `test/native/Probe.cs` compares a 65,536-character run with a
direct scan over a read-only span.

Run the native probe from the package directory with
`dotnet publish json.csproj -c Release -p:Probe=true -o .temp/probe`
and execute `.temp/probe/json`. The normal build includes only the provider.
The probe checks results and prints provider and direct C# ticks for
15 alternating pairs after warmup. Divide the two minima. The limit is 1.10.
This measures the native entry, excluding compiler adapters.
