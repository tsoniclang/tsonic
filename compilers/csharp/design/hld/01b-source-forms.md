# C# forms for source constructs

These rules apply to every generated project. A row describes the required
form when the checked operation admits it. The selected result, order,
failure, lifetime, identity, rights and performance take precedence. The
[writer](LLD.md#source-forms) assigns each decision to one stage.

| Row | Source | C# form |
| --- | --- | --- |
| 1 | Directory | Namespace, preserving directory spelling and nesting. |
| 2 | File | Static class named for the file when it has free members. No empty class for a file of types. |
| 3 | Library | Package name at the namespace root. Keep different instances distinct. |
| 4 | Class | One struct or class directly in its namespace, with its fields and methods together. |
| 5 | Free function | Static method. Import the file with `using static` and use the simple method name. |
| 6 | Method | Instance method with unqualified fields where visible. |
| 7 | Constructor | Construct directly in source order. Preserve partial construction on failure. |
| 8 | File constant | `const` for a representable constant or `static readonly` for a materialized value. Use piValue for pi in pi.ts. |
| 9 | Interface bound | Interface constraint. |
| 10 | Type alias | Use the selected authored name wherever C# can name the type. |
| 11 | Union | Named cases, with type patterns where exact or a discriminator and payload. |
| 12 | Optional | `T?` when it distinguishes absence and every present value. |
| 13 | Test and use | Null guard or type pattern binding the tested value once. |
| 14 | Lazy operator | Native short circuit, conditional or null coalescing with work confined to its arm. |
| 15 | Loop and transfer | Native loops, break and continue. Use structured control for an outer transfer. |
| 16 | Local | Preserve authored variables. |
| 17 | Argument | Evaluate in the call. |
| 18 | List element | Checked indexer. Preserve explicitly authorized unchecked access. |
| 19 | Throw and catch | Throw and catch with the selected handler. |
| 20 | Ordinary end | `using var` or one try/finally per extent. |
| 21 | Generic | One generic definition for compatible applications. |
| 22 | Read | `in` or a small value. |
| 23 | Last owned transfer | Hand over only on the selected transfer. |
| 24 | Text parts | One interpolation or Concat preserving conversion and order. |
| 25 | Async and await | Async method and await. |
| 26 | Import | Sorted using directives, wrapping long groups. No source initialization on import. |
| 27 | Authored name | Default C# casing under N13, preserving spelling when disabled. Escape C# keywords. |
| 28 | Invented name | A noun for the value. Use a number only after distinguishing words run out. |
| 29 | Number | Exact literal without redundant suffixes or casts. |
| 30 | Fault location | No added source location or line directive by default. Preserve existing native origins on rethrow. |
| 31 | Comments and spacing | Keep source comments and member spacing without creating directives, attributes or documentation tests or changing return syntax. |
| 32 | Warning | One project rule for a deliberate policy. Never conceal a generated defect. |
| 33 | Interface value | Native interface when boxing preserves rights and cost, otherwise selected closed dispatch. |
| 34 | Switch and patterns | Native switch or patterns. |
| 35 | Text and numeric cases | Switch on the source value. |
| 36 | Place and reborrow | ref or ref readonly for a confined loan, stable owner and path for an escaping one. |
| 37 | Owned input or copy | Pass by value with the selected rights. |
| 38 | Function and capture | Method group or delegate with the selected environment. |
| 39 | Native operation | Bound member with one conversion at the boundary. |
| 40 | Yield, delegation and iteration | Iterator and foreach. |
| 41 | Async iteration and cancellation | Async iterator with disposal. |
| 42 | Finally or failing or awaited end | Explicit try/finally preserving the pending transfer. |
| 43 | Scoped thread, lock, atomic | Scoped job, guard or ordered atomic with the selected provider. |
| 44 | Compile-time forms | Resolve where clauses, conditional types, type functions, quotations and compile-time evaluation before emission. |
| 45 | Record and collections | Value type, fixed storage, list, span or view according to layout and lifetime. |
| 46 | Destructure, spread and rest | Ordered bindings. |
| 47 | Named scalar, conversion or operator | Typed operation preserving bits and overflow. |
| 48 | Assignment or update | Native assignment, compound operation or increment with the same checks and place. |
| 49 | Reference identity | One shared reference object. |
| 50 | Overload, static requirement or operator method | Native overload when selection is unambiguous. |
| 51 | Character, text and slash literal | Scalar, string and selected regex provider. |
| 52 | Entry, export and re-export | Public API and only the necessary imports. Erase type-only execution edges. |
| 53 | Kernel | Selected supported provider. |

## Limits and evidence

* 1–8, 26–28, 50, 52. Qualify only for ambiguity, shadowing, a foreign
  receiver or overload selection. Distinguish paths and packages by the
  shortest source component. Reserve child directories before file classes.
  Use frameModule for frame.ts beside frame/ and cryptoModule for crypto.ts
  declaring type crypto. Within one namespace distinguish
  duplicate type declarations by file. C# forbids members named for the
  enclosing type. Keep class parse and rename the function parse in parse.ts
  to parseFunc. Apply row 8 to constants. Reserve authored alternatives first.
* 4, 6–8, 36, 45, 49. A receiver that can be replaced needs its location.
  An escaping receiver or view retains stable storage. Isolate a constant if
  eager initialization can be observed. Initialize only live fields and end
  only the initialized part when construction fails.
* 9–13, 33–35. A closed alias changes spelling only. Expand an open alias
  that C# cannot express. Prefer the selected public name, then defining
  module and declaration order for equivalent aliases. Keep distinct modules.
  Do not add identity, constructors, cases or boxing. Overlapping cases need
  an exact discriminator. Keep an explicit option for an incompatible payload.
  A borrowed binding survives only over a proved stable extent.
* 14–18, 22–24, 36–38, 46, 48. Evaluate once in order. Check the destination
  before the right side. Keep an extra binding only for reuse, order, failure,
  address, lifetime, control join, suspension or cleanup. A range requires
  identical bounds, tests, steps and overflow on every iteration. Execute
  the step exactly once on continue. Keep capture mode, escape, one-shot
  use and the backing of returned loans. A last read confers no transfer.
  Copy when value semantics require it or when the loan cannot be proved.
* 19–20, 37, 40–43. Propagate directly only across equivalent cleanup.
  End owners in reverse binding order, temporaries in reverse acquisition
  order and fields in the specified reverse order. Preserve explicit finish,
  partial moves, the last escaping failure and release of an abandoned result.
  A failing or waiting end needs explicit cleanup.
* 21, 44. Share a body only with equivalent representation, passing,
  dispatch, failure, cleanup and speed. Separate incompatible applications.
  Emit only the selected residual value or operation.
* 24–25, 40–43. Keep a frame when native scheduling changes eager start,
  advance, suspension, delivery, cancellation or close. Retain unstarted
  owners and close the child before outer cleanup. Respect wait permissions,
  capabilities, joins, guard scope and memory order.
* 29–32, 39, 47, 51, 53. Use a suffix, rounding, conversion or exact
  operation when precision, encoding, bits or overload selection require
  it. Honor the ABI and error conversion once. Reject unsupported providers.
  Limit policy warning rules to the relevant code where possible.

Record each accepted departure here by row, cause and count on a complete
compiler generation. Keep outstanding violations distinct. The baseline
before the declaration changes (42e4207e01, 894 project files) has zero
line directives (30), 14,170 partial struct openings (4), 380 explicit
loan receiver parameters (6), 7,784 numbered constant references (8) and
897 warning pragmas (32). These are syntactic counts pending classification.

## C# naming and layout decisions

N1–N9. A directory distinguishes declaring scopes. A file using two
equal type names uses the shortest distinguishing directory or file word
as an alias. Replace illegal path characters by underscores. Preserve
closed aliases. Use one readable public and internal name plan, including
the file and member conflicts above. Public wrappers alone require an
inner implementation scope. Reserve existing directories first.

N10–N12. Use the authored import alias for a type. C# cannot alias one
method or field, so use its real member name and qualify only on conflict.
Preserve named constants. Name union cases for their payloads.

F1–F10. Prefer a call on its receiver. Reuse the proved binding and
avoid a duplicate check. Keep native conditions and direct record
construction. Use null for native absence, a typed borrowed input for a
confined read and only the necessary grouping and numeric conversions.
Group declarations and imports once. Omit source locations by default.

L1–L8. Limit visibility and mutability. Preserve order in each container
and place the file class at the first free member. Preserve member and
body spacing. Use standard C# indentation and braces, wrap at 120 columns
except indivisible tokens or comments and infer an obvious local with var.
Keep early returns.

L9–L18. Use direct booleans and text. Avoid unnecessary nesting.
Name helpers by operation, generated environments by function and role.
Emit only used imports, bindings, support and project files. Permit CS8981
once for the project to preserve lowercase authored names. Other generated
warning causes must be corrected. Add only a short comment for a surprising
departure.

N13. Before resolving conflicts apply the shared word boundaries and the
target spelling table. Default to PascalCase for namespaces, file classes,
types, methods, constants, properties and public fields. Use camelCase for
locals and parameters, _camelCase for private and internal fields. Prefix
interfaces with I and type parameters with T only when needed. Preserve
native bindings and spellings exposed as data. Without style conversion
retain authored spelling. Keep a matching authored spelling on a collision,
distinguish the other by a word or report both conflicting public names.
Place imports inside the file-scoped namespace. A type hidden by a child
namespace of the current scope needs a distinct alias.
