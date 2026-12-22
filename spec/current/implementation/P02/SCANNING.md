# P02 | Lexical decisions

The [source syntax](../../LANGUAGE.md#syntax-boundary) and
[value rules](../../VALUES.md) determine accepted spellings. Use the
existing cursor, token range and diagnostic account. Retain each boundary
in source coordinates; neither normalization nor host numeric conversion
is a scanning operation.

## Names

Use the Unicode ID_Start and ID_Continue properties, plus dollar and
underscore and continuation-only U+200C and U+200D. The seed library
provides property membership for a non-ASCII scalar, not keyword or
binding decisions. Match the ASCII path without allocating a string for
each scalar. A backslash can introduce only a Unicode escape: four hex
digits, or a nonempty braced hex scalar not exceeding U+10FFFF.
Check its value at that exact start or continuation position, including
rejection of surrogate code units. An escaped keyword does not serve as
a keyword. Apply reserved binding restrictions to the **decoded** name.

Distinguish lexical bindings from property names. At a class member,
interface requirement, field-origin key, operator selector or dotted
selection read the same TypeScript IdentifierName, including keyword
spellings. Keep each occurrence's existing source role. Thus
`readonly(): int32` declares a method, `readonly class: int32` declares
a frozen field called `class`, and `value.class` selects the same name
as an escaped spelling of that field. Neither admits `const class = 0`.
Use the lexical binding rule for declaration heads, parameters and
locals; the base of an operator key names a value, not a property.
Keep the separate reserved constructor position on instance members.

In the supported modifier positions only, a plain modifier spelling
introduces another name or the existing bracketed operator slot.
A colon, parameter opener or type-parameter opener instead follows
the member name itself. A line break, including in a comment, stops a
visibility or readonly modifier, not static. Never interpret an escaped
spelling as a modifier.

At declaration start, a contextual head must introduce its own following
token on the same line: the name after `interface` or type-alias `type`,
or `function` after `async` or `declare`. Comments containing a line
terminator also separate these tokens. A type-only export list is a
different production. Ordinary `class` and `function` do not require a
same-line name. Recover at the next complete module-item start at brace
depth zero, retaining a leading decorator, modifier or export.

Never intern the raw prefix. A raw name keeps its range until storage
admission. Decode escaped segments once. Intern one spelling per distinct
name and carry the original range independently. A raw and escaped
`main` name select the same entry and conflict as duplicate declarations.
A binding containing U+00E9 and one containing U+0065 U+0301 are distinct.
A malformed escape is SYN07, not a valid prefix plus a guessed delimiter.

## Strings and numbers

Quoted literals have an exact range including quotes and a decoded scalar
value. Decode ordinary and hex escapes, Unicode escapes and escaped line
continuations without changing the next token's line-before bit. CRLF is
one continuation. Reject octal, incomplete escapes and unpaired surrogates;
two escaped code units that form a scalar are acceptable in a string.
An actual CR/LF or EOF before the closing quote is SYN09. Keep a malformed
string opaque to recovery; SYN10 describes invalid escape or scalar data.
An absent quoted token means the closing quote was never reached.
A closed token carries its decoded string or absence for a malformed
escape. An empty string is a successful value. The scanner assigns SYN09
or SYN10 from these two decisions. Allocate a text buffer only on the
first escape. Keep the raw substring path for an unescaped token.
Module specifiers use the same token decision, not a path-specific decoder.

Consume numeric separators only between two digits of the same component
and radix. A prefix requires digits. A decimal point or exponent changes
the token to floating form. The exponent sign belongs to the token; a
leading sign remains an operator. Preserve source digits without computing
a value, even for enormous exponents. SYN08 covers malformed boundaries,
including JS bigint suffixes, leading-zero integers and invalid digits.
The scalar owner decides magnitude, defaulting, fit and rounding.

Each component starts with an immutable indication of whether the first
digit has already been consumed. Update a local flag after each digit
or separator. Return absence for a malformed token. Otherwise report
whether a dot or exponent selected floating form. The scanner publishes
the corresponding Integer or Float token. A failed lookahead restores
the input position and the previous line-break decision.
Token recognition returns a lexical code on failure. Lookahead stops
at that failure without reporting it. Only the consuming scan submits
the code and current token range and installs an Error token if the
report was admitted.

## Interactions

The scanner distinguishes delimiters and operators without deciding a
type application. Keep right-angle tokens separable in a type position;
compose an adjacent shift or comparison only in operator context. Retain
line-before and offsets through comments and strings. A token must
advance or be stable EOF. A denied report stops all subsequent consumption.
Exercise the existing resource controls with zero and exact diagnostics
and the first and last token boundaries in the presence of surrogate
pairs. Confirm the raw source text, UTF-16 ranges and decoded names
independently. Never treat escape spelling, casing, or a shared short
name as evidence of a compiler role.
