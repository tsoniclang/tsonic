# P01 | From a source unit to syntax

Owners: scan and declarations, independently testable. Read
[the language boundary](../../LANGUAGE.md#syntax-boundary), [LLD section 3](../../LLD.md#3-syntax-and-binding)
and [the counter schedule](DIAGNOSTICS.md). The scanner never recognizes
a declaration; the parser never reads or rewinds a byte stream.

## Grammar actually implemented

```text
Module       := Declaration* EOF
Declaration  := Export? Function BindingName LParen RParen Colon Result Block
BindingName  := Word                         (ordinary binding position)
Result       := Void | BooleanType
Block        := LBrace RBrace
```

Trivia can precede any token, including EOF. A function body is mandatory.
A semicolon is not a body or an implicit implementation. Do not decide
entry status here. `function main(): void {}` is well-formed syntax even
though it does not export an entry.

## A. Scanner contract

`syntax/scan` owns `Scanner(unitText: SourceText)`. Compose the real
P00 `SourceCursor`. Peek via `SourceText.scalarAt(cursor.position())`;
advance only via `cursor.read()`. The cursor owns byte and UTF-16 counts
and line starts. Never implement another CRLF tracker. No splitting a
surrogate pair. `scan(this: mut<Scanner>, reports: mut<Reports>): boolean`
fills **one** current token, from an initially unprimed state.
False means a recorded limit. True includes EOF and a reported lexical
error. EOF is stable. Do not prefetch the token after the requested one.

`kind()`, `start()`, `end()` and `lineBefore()` read the current token.
Copy only needed scalars before the next scan. Use fixed named token
codes from `model/token`, not string dispatch at the parser. Only the
scanner recognizes the following classes; it does not issue SYN06.
The immutable unit plus `[start,end)` is the raw slice. No stored token
list, substring per token, callback stream, parser-controlled character
position or allocation of a token object for each advance.

| Kind | Recognition |
| --- | --- |
| Export, Function, Void, BooleanType | Match the complete word `export`, `function`, `void` or `boolean` with `SourceText.matches` |
| Word | ASCII letter, underscore or dollar, then zero or more of those or decimal digits |
| LParen, RParen, Colon, LBrace, RBrace, Semicolon | `( ) : { } ;` respectively |
| End | `[length,length)` after trailing trivia |
| Error | Exactly one lexical issue already reported, nonempty span; never diagnose it as another missing token |
| Other | One unsupported scalar. The parser diagnoses the production; there is no second lexer for excluded syntax |

Recognize the entire word **before** keyword comparison. `exported` and
`main2` are each one word. Keep `main` ordinary. No classification from
file path, locale or normalization. The first slice stops on non-ASCII
identifier characters or identifier escapes, including after an ASCII
prefix: never accept a truncated name or diagnose it as a different
declaration. P02 owns full identifier decoding. Unicode in trivia is
already supported.

1. Clear line-before. Skip TAB, VT, FF, space, U+00A0, U+1680,
   U+2000–200A, U+202F, U+205F, U+3000 and U+FEFF. For LF, CR, U+2028
   or U+2029 set line-before. CRLF sets the bit only once; the P00
   line map advances after LF. Do not treat U+0085 as whitespace.
2. On `/` consume the slash and inspect the next scalar. For `//`
   consume through the last non-break scalar and loop. For `/*` consume
   through the first `*/`, setting line-before for embedded breaks.
   No nesting. At EOF report SYN01 over opening slash through EOF and
   return Error. A slash not starting either form is Other with width one.
3. Otherwise record the post-trivia start. Read a word or single delimiter
   as above. An isolated NUL in token position gives SYN02; no sentinel
   interpretation of zero. An unimplemented token returns Other, not End.
   Do not scan into a string, template or regex searching for a later brace.
4. The cursor may inspect the next scalar to decide the current boundary
   but must not consume the next token. This matters when the current
   closing brace is followed by a bad comment but node admission fails.

## B. Parser contract

`syntax/declarations` owns
`parseModule(unit: UnitSource, reports: mut<Reports>): Syntax | null`.
Null means terminal limit only. A syntax error is represented by reports
and an incomplete private tree containing only intact declarations.
`Syntax` is owned by the session, not caller-mutated through a shared loan.

1. Admit one module row at `[0,0)` before constructing/priming the scanner.
   The module span is `[0,unit.text().length)` including trivia. The row's direct
   children are the committed functions in authored order.
2. At top level, End completes parsing. Otherwise remember the first token
   start. Consume optional Export, then require Function and a binding name.
   `export` preceding anything other than Function is outside the slice
   if it starts another declaration form; EOF after export is SYN03.
3. In a binding position the four word-like keyword tokens still denote
   their raw spelling. `boolean` is legal as a **name**, while `function`,
   `export` and `void` are not. Reject the following at the actual word
   with SYN05, including the strict-module binding restrictions. Use whole
   words, not prefixes. Contextual names such as `type` remain legal.

```text
arguments await break case catch class const continue debugger default
delete do else enum eval export extends false finally for function if
implements import in instanceof interface let new null package private
protected public return static super switch this throw true try typeof
var void while with yield
```

4. Require `(` then `)`. A parameter or generic opener starts unimplemented
   syntax (SYN06), not a zero-argument signature. A colon directly after
   `(` is SYN03 expecting RParen. Require `:` and a result token; a different
   type form is SYN06, an absent result before a delimiter or EOF is SYN03.
   An Other immediately after a partial binding, such as a backslash
   introducing an escape, is SYN06 in BindingName at that scalar. Do
   not publish the prefix. A `<` opener there is SYN06 in Parameters.
5. After the result, `;` or EOF is SYN04. Require `{` and `}`. EOF inside
   the body is SYN03 expecting RBrace. A nonempty statement is SYN06 at its
   first token. No invented empty block. Syntax following the last function
   must be checked: a valid prefix is never sufficient.
6. On a complete closing brace keep it current. Ask the builder to commit
   **before** the next scan. If successful advance once and repeat.
   No optional trailing empty statements in this implementation slice.
7. Finish with the actual cursor line index retained for diagnostics and
   the exact unit text. If grammar recovery has stopped scanning, advance
   the existing cursor to EOF for coordinates only, without inventing
   additional tokens or issues. Transfer the completed cursor once to
   the tree for read-only coordinate lookup. After a limit, do not finish
   or advance.

The parser owns its scanner and syntax builder. Parsing consumes the
parser. Each declaration uses a writable completion buffer and appends
through exclusive access to the open rows. Closing consumes both
components. The parsed file owns the completed cursor and the tree rows,
with no live mutable builder published alongside them.

**Recovery order.** First propagate a limit. An Error token already owns its
diagnostic. Otherwise recognize SYN04, SYN05 and an explicit SYN06 case before
SYN03. Use SYN06 for Other and unimplemented top-level forms; use SYN03 for
a wrong or absent required delimiter. Never emit another diagnostic for
the same incomplete construct. A rejected binding word belongs to that
header, even when spelled `function` or `export`; consume it after the
diagnostic is admitted. Mark syntax incomplete. Keep the next
top-level Export or Function unconsumed if it is already a trustworthy
restart after a malformed header. On a bodyless `;` consume it and
resume. On EOF stop. Otherwise skip known tokens to a top-level semicolon
or the end of the erroneous balanced body, tracking only brace depth;
restart only at depth zero. If the boundary is unknowable (Other beginning
opaque syntax, unclosed body/comment), stop grammar recovery, never parse
nested text as a sibling. Every retry consumes input or returns to the
top-level loop with a *new* restart token. Keep reporting independent
intact siblings; no root-absence inference from an incomplete module.

## C. Owner and storage

`syntax/tree` owns `Syntax` and its sole builder. Public readers never
see the builder. Give the parser only `appendFunction` with the export
bit, four spans and result kind, plus completion of the module. The
function span begins at Export if present, otherwise Function, and ends
just after the closing brace. The name, result and block spans cover
respectively the word, type word, and both braces including interior trivia.
Record module incompleteness separately from valid rows, never as a fake
declaration.

| Node | Data | Direct children in order |
| --- | --- | --- |
| Module | Unit, full span | Ordered function IDs |
| Function | Span, export bit | BindingName, result type syntax, Block |
| BindingName | Span and exact interned `NameId` | None |
| VoidType or BooleanType | Span and syntax kind, **not** semantic TypeId | None |
| Block | Span | None |

Append in preorder: module first, then each four-node group in table
order. Do not derive a relationship from id arithmetic. Store child
ranges into ordered ID storage. A function's children must not break up
the module's child range: retain a distinct dense top-level list, and
three child IDs in the function payload. All other child counts are zero.
Use packed typed columns for start, end, kind and kind-specific row index;
no parent mutation, sparse object graph or unused semantic columns.

Check the [four-node debit](DIAGNOSTICS.md) first. Only then intern the
name. For this ASCII slice use one scalar-aligned range extraction at
the retained name, not a file conversion. Add `slice(start, end)` at
`platform/text`; require ordered, scalar-aligned bounds as in `matches`.
Return the exact string, including an empty string for an empty range;
invalid bounds return null. Do not add a second
decoder. Reuse `TextIndex` with capacity bounded by admitted syntax;
a representation failure is a limit, not an unknown name. Compare
keywords and punctuation without allocating spellings. No later token
or declaration may see an uncommitted ID.

Supply `unit()`, `complete()`, `root()`, `count()`, `kind(node)`,
`span(node)`, `childCount(node)`,
`child(node, position)`, `isExported(functionNode)`, `nameId(nameNode)`,
`findName(text)`, line/column and exact text reads. Interned names are
unit-local. No string-to-global-symbol lookup. Internal reads require the
correct node role and admitted index. Externally invalid references are
handled by [publication](PUBLICATION.md).

**Exit controls:** [V10–V19](VERIFICATION.md). In particular demand
`main2`, `boolean` in name and type positions, CRLF in comments, EOF after
`}`, a four-row undercut followed by a lexical error, and a recovered
missing-body error followed by an intact function.
