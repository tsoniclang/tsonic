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
| src/reader.ts | Typed places, member lookup, subtrees and conversion |
| src/scan.ts | Complete validation, duplicate names, container index and error replay |
| src/token.ts | Scalar boundaries, token consumption and decoded text |
| src/units.ts | Private text access at scalar boundaries |
| src/units.mjs | Read UTF-16 and slice the original string |
| src/units.mojo | Read UTF-8 and slice the original string |
| src/units.cs | C# UTF-16 cursor and text extraction |
| src/native.rs | Rust crate root |
| src/units.rs | Rust UTF-8 cursor and text extraction |
| src/units.rules.json | Text access and boundary conditions |
| src/__init__.mojo | Native package marker |
| src/generate.ts | Typed readers, union selection and typed writers |
| src/writer.ts | Output text, indentation and depth |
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
| `test/cases` | `test/cases/basic.ts`, `test/cases/classes.ts`, `test/cases/cursor.ts`, `test/cases/collections.ts`, `test/cases/construct.ts`, `test/cases/depth.ts`, `test/cases/errors.ts`, `test/cases/nested-unions.ts`, `test/cases/numbers.ts`, `test/cases/integers.ts`, `test/cases/objects.ts`, `test/cases/optional.ts`, `test/cases/paths.ts`, `test/cases/syntax.ts`, `test/cases/unions.ts` |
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
| Scalar conversion | null, boolean and string tokens, signed and unsigned integers of all four widths, two floating types. Check bounds, exact text and invalid tokens. | numbers.ts, integers.ts, syntax.ts, unions.ts |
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

### Validation and typed places

Validate the complete input before constructing any value. In particular,
a malformed suffix wins over a constructor failure earlier in the input.
An iterative scan keeps a stack for open arrays and objects. Count each
container on entry, including those in ignored fields. At depth 1,000
a scalar is legal. A further opening delimiter fails at its own path.

The token, the scanner holding it and the document borrow the same
immutable input for the duration of parse. A returned value owns its
strings. The only index retained for reading is a list in opening order. Each entry
has two uint32 values. The first points immediately past the closing
delimiter in the source. The second is the index after the whole subtree
in opening order. Set both on close. Keep no rows for scalars and no
permanent names, spellings, positions or parent links.

A typed place consists of a native offset and the index of the next
container at or after that offset. Each typed read leaves its cursor
immediately after the value. For a scalar this is the position reached
by the conversion. For a container use the index entry and give its
children their own cursor. Only skipping an unread scalar needs a scan
to its end. Skip intervening whitespace
and the comma, if present. A closing delimiter ends the child sequence.
Count immediate children this way for a fixed length, a key and value
pair or a union rank. Reject an incorrect length before converting any
child. Variable lists and maps can consume the children in order.

Reuse one mutable child place while reading consecutive elements or
members. A missing member marks that place absent. Restart the next lookup
at the object's first name if the hint is absent or does not match. A
container still has an independent place for its children, so a nested
read cannot move the enclosing cursor.

For classes visit constructor inputs in order. For records visit the
declared fields in order. Try the next member first. The generator
provides its exact compact label including quotes and colon. A prefix
match at a validated member boundary locates the value without scanning
that name again. On a different spelling compare the decoded name,
allowing whitespace and escapes. On a mismatch
search the immediate members of this object, jumping over nested
containers. A missing nullable member supplies null. The missing marker
cannot be a token start. Ranking uses the same places and does not
construct the alternatives.

For duplicate checks compare unescaped names by range. Decode an
escaped key for comparison.
The scanner keeps a stack of name ranges for duplicate checks. Reuse
its slots as sibling objects open and close. Only the replay for a
diagnostic needs the current name in each open object. While validating,
keep up to eight active name ranges per open object. At its
ninth member put the decoded names in a set and keep that set until
the object closes. A duplicate fails immediately after the closing
quote of the second name, before its colon. Check all unknown fields too.
Validation consumes string runs and number digits without building values.
At a validated opening quote, examine the first plain run. If it ends
at the closing quote, compare a name directly by range or copy a requested
value from that range. Otherwise continue with the same token routine at
the first exceptional character. It owns escape handling and scalar widths
in both passes. Accumulate integer digits with a check before each
multiply and add. Reject fractions and exponents for integer types.
All eight widths accept `-0` as zero. Pass the original spelling to the
floating conversion.

### Text access

`unitCount` gives the native length. `unit` reports the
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
writer uses the same check. `part` copies a range of the source. `same`
compares equal-length ranges without constructing text. `starts` compares
a complete prefix at a scalar boundary. A short tail or a mismatch inside a
scalar is a failed match. Only a successful match permits advancing by the
prefix length. All operations run on any thread without callbacks or
retention of the input. A range
must stay within its immutable text and its endpoints must be scalar
boundaries. C# borrows a span and Rust borrows a string slice.

### Failure locations

Use the same scanner to replay a prefix only when a diagnostic needs
a location. Stop before the offending value, after a duplicate name
or at the syntax failure. Keep the open containers during replay.
Each array contributes the index of its unfinished child. An object
contributes its current key only once the entire name has been read.
Use the existing field quoting rules. Convert the native position to
a UTF-16 offset, counting two units for a supplementary scalar. Format
syntax and typed errors in their original order. Missing fields have
their own path and no offset. Constructor failures point to the opening
delimiter of the constructed object.

### Output

Append to a single string. A depth counter checks the same limit as
input before any opening delimiter, including a map pair. Quoted names
and the colon, including the opening brace or leading comma, are constants for
declared fields in compact output. Indented output adds the comma
before a line break and a space after the colon. For dynamic keys quote the actual
name. Escape controls and copy unchanged runs directly into the result.
Create the indentation unit on demand. Write integers directly and
check floating text before appending it. When conversion fails, the
current output is a valid prefix ending just before the failing value.
Replay that prefix for the error path. No writer labels are retained.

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
| `test/cases/integers.ts` | Negative zero and one, maximum, overflow, fraction and exponent for each integer width |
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
decoded names and noninteger spellings of integers, and completes syntax checking
before constructing the first value. The JavaScript
`writeList` limit is 1.5. The typed writer maintains the nesting depth,
and field order for each element while the handwritten client
serializes this known shape in one native `JSON.stringify` call.
The Mojo `parseClass` limit is 1.5. It includes the same full validation
and diagnostic positions when the handwritten json-c call reads only the
two expected fields. These limits leave all result checks in force.

## Earlier measurements

These measurements predate the container index. The input was a 50,000,001-byte array of two million identical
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
