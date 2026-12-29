# 27. Attributes

An attribute asks the target to describe or represent a declaration in a
particular way. A directive has no execution, value, calls, effects,
ownership transfers or cleanup. The three language annotations remain
`@reference`, `@drop` and `@finish`.

## Files

| File | Owns | Leaves to others |
| --- | --- | --- |
| `syntax/declarations/declarations` | reading a module directive as a call | deciding its subject |
| `names/declarations/core`, `names/resolution/resolve-names` | identity of a language marker and refusal of its use as a value | the marker's argument |
| `source/facts`, `source/items`, `signatures/inputs/external` | marker facts and consistency of the reader's item | platform metadata |
| program/assembly/attributes | the subject of consecutive directives and the checked markers | evaluation of module constants |
| program/assembly/subjects | declaration and member positions, suggestions for unknown names | marker signatures |
| program/assembly/arguments | scalar and text arguments of attributes, including named ones | target constructors |
| program/rows/attributes | the requests and lookup by the origin of a closed declaration | emission |

## Source

```ts
import { attr, inline, deprecated } from "lang:attributes";
attr(inline);
attr(deprecated("Use twice instead."));
export function double(x: int32): int32 { return x + x; }
```

```ts
import { attr, align } from "lang:attributes";
import { Table, Column } from "System.ComponentModel.DataAnnotations.Schema";
attr(align(64));
attr(Table("users"), { name: Column("user_name") });
export class User {
    name: string;
    constructor(name: string) { this.name = name; }
}
```

The next declaration or statement at module level in the same file
is the subject of the entire run. Comments and whitespace may intervene. Use the ordinary call,
object, array and literal syntax of [part 22](../22-ast.md). A directive at module
level must resolve to `attr` from `lang:attributes`, including through an alias. Inside a
body a user's own function of this name has the ordinary meaning of a call.
A loop needs a marker that its target supports. No target supplies one.
Report ATTR01 at a directive without a suitable subject, including a
directive inside a function. There is no directive statement inside a class.

The core markers `inline`, `align`, `packed`, `cname`, `deprecated` and `native` belong to `lang:attributes` with `attr`. Bring them into scope by explicit or automatic import. Neither the parser nor a target supplies these names.

Each argument requests a marker. One last object can instead map names to
markers or nonempty arrays of markers. A name denotes an explicit class
member, including `constructor`, a record field or a written function
parameter. Reject an inherited or ambiguous member, a computed or repeated
key, a spread, an empty directive or a marker that cannot apply. For an
unknown name include the nearest spelling if its edit distance is at most
one third of the longer name. Otherwise give up to three available names.
Report ATTR02 at the bad name or marker. Name the subject and the problem
in the hint and relate the first occurrence for a duplicate.

A method or constructor can also carry one last object mapping its
written parameters to markers. Use the object alone for parameters only,
or as the last element in the list after the method's own markers.

```ts
import { attr } from "lang:attributes";
import { HttpPost, FromBody } from "web";
attr({ save: [HttpPost(), { user: FromBody() }] });
export class Controller {
    save(user: string): void {}
}
```

Resolve `save` on the declaration and then `user` in that single written
signature. Apply the existing parameter rules, including type, placement,
repeatability and constant checks. Exclude the receiver and compiler inputs.
Refuse a deeper map, empty map, non-final map, field as parent, ambiguous
method, missing parameter or repeated key with ATTR02 at the failing part.
Do not treat a named argument inside a marker call as a subject map.
Two methods may use the same parameter name. Their subjects differ.

A quoted member selector in a directive can name an overloaded member by
signature, as in [part 14](../14-descriptions.md#authored-contracts).
Only this member position permits a quoted key. Compare the selected
declaration and parameter slot when testing for a duplicate. An interface
method can have a native precondition. The directive supplies no metadata
to its callers beyond the checked condition.

## Markers

| Marker | Place and obligation |
| --- | --- |
| `native(facts)` | [Authored contract](../14-descriptions.md#authored-contracts). Resolve the marker and its subject with the other directives. Validate its literal data before checking the affected signatures. Consume it there without an emitted attribute. |
| `inline` | Function or method. Request inlining. The optimizer decides which calls it can inline. |
| `align(n)` | Class or record. Require a positive power of two in bytes fitting uint32. Native targets prove the alignment for each placement and stride. |
| `packed(n)` | Value class with a Plain layout only. For a record, report ATTR02 and suggest a value class. Cap field alignment at n bytes. Require a constant positive power of two fitting uint32. [Packed storage](../details/01-wide-and-packed.md#3-packed-storage) fixes field placement and requires proof for every address-forming use. |
| `cname(s)` | Single nongeneric function. Require a unique portable identifier. The target checks the calling convention and symbol availability. |
| `deprecated(s)` | Declaration, member or parameter. Supply a message to tooling and the target's deprecation facility. |

Report ATTR03 for invalid arguments or a duplicate symbol. Resolve literals
in the specified domain. Read constants from the ordinary evaluator's table.
Require a closed value. A reader or a target must never execute a marker to
obtain a contract, invoke its constructor or infer effects from its name.
A marker cannot stand for a value, call, safety proof or language annotation.

## Described markers

Use [the declaration interface](../11-interface.md) to describe an imported
marker. Give one exported external function returning void per supported
constructor, with its positional input types and no type parameters.
Overloads of the same name have different signatures. Their item ids
identify the respective constructors across imports and aliases. For each fact use `stateFact` with subject `whole`
and position zero. These facts constitute the whole description.

| Fact | Value |
| --- | --- |
| `markerSite` | One of `function`, `class`, `record`, `constructor`, `method`, `field`, `parameter`. Give one fact per permitted place. |
| `markerRepeatable` | `yes` or `no`, default `no`. |
| `markerNamed` | A writable named argument as `name:kind`. Names are distinct. |

A kind is `string`, `boolean` or a numeric type. A marker with named
arguments takes the supplied names in a final object in its own call.
Each positional argument is required. Names may be omitted. Match the arity
and constant types against every constructor. Prefer the default numeric
domain of a literal when several fit. Report ATTR03 for an ambiguous match
or no match, listing the available forms. The reader
retains the target identity at that id, such as the assembly, declaring
type and constructor row for C# or a path for Rust. No native name alone
establishes a marker. Ordinary module and import checks apply.

## Publication

`Program.attributes` has `count()`, `at(index)` and
`find(subject, marker)` for a closed `CoreMarker` on the given origin.
`AttributePlace` identifies the permitted destinations.
`parameter(subject, position, marker)` indexes a core attribute by its
written parameter number, starting at zero and excluding the receiver.
A row carries `label` (the written subject name, qualified for a member),
`declaration`, `subject` (the origin of the function, class
or field), `site` (the marker origin), `place`, `member` (the field name of
a record or a parameter name), `parameter` (its written index or null),
`marker` (core name or item id), `library` and `count` constant arguments.
`Program.attributes.argument(row, index)` gives the argument name (empty
for positional arguments), text or scalar value, and origin.
`Program.attributes.text(row)` and `alignment(row)` read argument zero as text or as a byte count.
The same source identity covers all closed instances.
For a method input, `declaration` is the enclosing declaration,
`subject` is the method or constructor origin, `place` is parameter,
and `member` and `parameter` identify the written input. Include the
method in the label. Preserve that binding across receiver lowering.
The shared compiler checks the described signature and passes the item
identity through unchanged. Only the target interprets a described marker.
 While bindings are
available, keep sparse links from written uses to the declarations they
name, including through aliases, type arguments and fields. Keep no such
links when the program has no requests. During [selection](../24-native-targets.md#2-selection),
start at selected declarations, their signatures and layouts, and reached
uses. Follow each source once and take the requests on the subjects found.
This includes parameters of a selected function and fields of a selected
record. The requests and their arguments remain in one table.
 Structural records
do not grant their alias's requests to every equal layout. A target unable
to preserve that distinction must refuse the request.

A target reports a marker it cannot implement at its site, naming the
target and marker. JavaScript accepts `inline` and `align` without output,
emits escaped deprecation documentation and refuses `cname`. Where a
target has no deprecation facility for the subject, keep the message in
an escaped comment at the corresponding declaration or use the subject
name in a comment when the declaration is erased. No target may
change a layout behind a loan or expose release flags as data.

## Cases

Exercise stacking, an intervening declaration, a body, no following
declaration, an imported alias, shadowing, named places and wrong names.
Check the first occurrence of a duplicate, bad constants, a duplicate
symbol and a marker used as a value. Check unchanged results, effects
and cleanup, including a generic call. Targets check their output and
their refusals separately.
Cover method-only and parameter-only maps, both together, constructor
inputs, aliases, multiple parameters, repeated names on different methods,
receiver offsets, a wrong place, a duplicate and excessive nesting.
