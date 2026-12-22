# P02 | Declaration families and positional signatures

The syntax owner records a function name, ordered parameter declarations,
result and block. A parameter has a binding name and annotation. A trailing
comma contributes no slot. The parameter node spans its name through the
end of its annotation. Reserve three nodes at the first name token before
reading a colon or later token: parameter, binding and type leaf. Charge
nesting and subsequent type structure at their own sites. Optional, rest
and default declarations are not fixed-arity parameters.

## Binding and equality

One decoded name can be bound in different scopes or appear only in a
parameter. A name lookup is **not** a declaration lookup. Keep one exact
binding per (function scope, parameter name); report BIND01 on a duplicate
against the first local definition. Shadowing a module binding is legal.
Seal the module families in authored order before resolving signatures.
Use the declaration's own syntax and scope, not the family head's.

Resolve all input annotations in order and the output independently. The
built-in types are Boolean, String, Never, Void and Absence; null and
undefined retain distinct source nodes but denote the same type. Void is
no value, so SIG01 points at an input annotation that resolves to Void.
A parameter type is never inferred from that function's body.

Canonicalize an ordered input vector by extending the empty sequence
with each exact type identity. Two extensions are equal only for the same
prefix and same next type. Within a family, equal input vectors collide
even with different results, visibility or parameter names. BIND01 points
at the later definition and relates the first *matching* definition.
This test belongs to signatures, not lexical binding. For generic
declarations apply the static arities and normalization specified by
[Overloads](../../GENERICS.md#overloads) before comparing domains.

Callable equality **also** includes the result and the access convention
of each input. Intern each distinct signature once, keyed by type domain,
ordered non-read positions with their distinct modes and result. Keep
contiguous parallel ranges for referents and modes. A change of access
alone is not an overload. Do not retain
a mutable scratch vector, a list per signature or a serialized type key.
The seed pair index stores two unsigned keys, one unsigned payload and a
bucket link. Hashes select buckets only. Native compilations can use an
exact dictionary over two fixed-width fields. Iteration order, hash width
and growth never choose the first declaration.

Represent input access once. Read, mutable and owned inputs have codes
zero, one and two. Use those codes for parameter sequences, equality
and the signature mask. Decoding a stored position selects one of the
three immutable modes. A parameter supplies a read loan, a mutable loan
or an owned local respectively. This conversion is distinct from the
origin contract for a result. Keep the public argument names at the
checked observation boundary. An instance method and its requirement
use the same input modes for their receiver. An omitted instance receiver
is read. A static selection has no receiver mode and keeps the qualifier
as its source base. Compare the receiver mode by value before linking a
requirement to its implementation.

The core declarations `mut` and [`owned`](../P06/OWNED.md) have no value
binding. Resolve each by identity through the usual prelude and links.
In an input each modifies the outer
convention of the actual parameter, receiver or function-type input;
parentheses are transparent. Resolve its sole operand as the referent.
SIG08 rejects wrong arity or an application outside an authorized
position. Do not manufacture a nominal wrapper, or give a same-named
ordinary alias authority. Substitution maps referent types and preserves
every mode, including those of nested callbacks. A stored or returned
loan requires its separate origin decision under [Ownership](../../OWNERSHIP.md);
it cannot use an input convention as storage authority.

## Entry and checked observations

A repeated identical entry domain already has BIND01. ENTRY04 relates a
distinct overloaded main to the first main. For one exported main, ENTRY03
marks its first disallowed parameter; ENTRY02 marks a non-Void result.
Missing and private entries still have ENTRY01. No entry is selected by
ignoring a private competitor.

Callable observations expose parameterCount(), parameterType(position)
and resultType(). Each Parameter, ParameterName and parameter Annotation
use reports its owning parameterPosition() and type(). A result Annotation
reports no parameter position and its own type(). All intermediate grouped
annotations retain the corresponding source role. Check owner, index and
context before yielding any of these observations. A parameter name is
not a second module declaration.

Exercise at least one function before main with a parameter called main,
an escaped duplicate, reversed input order, equal canonical input with a
different result, exact nesting and node cuts, and two genuine entries with
crossed contexts. Use an independently installed declaration consumer; do
not construct the answer from a guessed node offset in the backend.

## Nested annotations

Use an explicit stack for groups and right-associated arrow results.
Keep the current type in the top row. Only the rows beneath it count
as enclosing levels when admitting a new group, argument list or map.
Start a fresh row for each nested production and retire it only when
its own closing event is complete. Keep the enclosing diagnostic
production separate from the current delimiter and union state.
After an opening parenthesis consume a possible first name once. A colon
introduces an input; an empty pair requires an arrow. A callable's result
extends through a union. Group a callable used as an arm. Type arrows
permit line breaks, unlike expression arrows.

An opening parenthesis pays one level and one node (group or callable).
Hold the level through the output. Each signature input has the same
three-node cost as a function parameter. A single leading `|` is ordinary
union punctuation. Preserve it in the UnionType span and charge that node
before scanning its first arm. The first arm already has the ordinary
type admission. Without a leading pipe, the first separator pays for
UnionType. Each separator pays for one more arm. This does not add a
nesting level. Apply this rule in all type slots, including grouped types,
origins, function signatures and explicit arguments. The ordinary angle
trial commits or discards the whole occurrence. An initial pipe cannot
prefix a parameter name or admit an ungrouped callable as a union arm.

After `extends` only, allow a single introductory `&` before the first
requirement. Its parent already represents the ordered conjunction;
there is no extra occurrence, depth, bound or access. Keep the usual
per-requirement charge. Neither a union of requirements nor an intersection
at a value type, argument or `implements` site is legal. Require a member
after every delimiter, including one at the front.

Bind inputs within their own signature. Traverse each header's contiguous
preorder range in reverse so every child precedes its immediate consumer.
Record a type per occurrence, including SignatureInput and SignatureName.
An invalid dependency leaves the enclosing signature unresolved, never
an invented Void or empty list. Keep independent diagnostics.

SIG02 points at a no-value union arm. Never contributes no inhabited
alternative. If none remain the result is Never. Flatten nested unions,
remove duplicates, collapse singletons and intern other sets by sorted
local type identity. A sole written arm in `| T` undergoes the same value
checks, then denotes T directly. A callable returning a union remains one callable.
Source order stays in syntax. alternativeCount() and alternative(position)
expose distinct semantic arms, not copies of the source children.

Test reordering, repeated and nested arms, one absence, different callback
parameter names, duplicates in a nested scope, invalid arms with independent
sibling failures, deep right-nesting and the first refused opening.

## Transparent type aliases and checked contexts

Bind every head before linking any type occurrence. A TypeAlias has its
own declaration, defining name and right-hand annotation. An explicit
semicolon ends its source range; implicit termination ends it at the
annotation. Reserve the three base nodes at that boundary. A binding in
the value namespace cannot satisfy a TypeName. BIND02 names the missing
decoded type at the authored occurrence. Record the selected declaration
against each use, not an instruction to perform lookup during a read.

Expand transparent dependencies on an explicit work stack. Each frame
resumes at the next unread reference within its own header range. An
edge back to an active alias reports BIND03 on the reference with the
active declaration name as related evidence. An edge to a completed one
shares its result, including failure. Resolve in dependency order. Do not
enter a function body to resolve an alias. This rule is not a ban on
recursive storage behind a handle; containment has its own owner.

For `type A = B; type B = boolean;`, A and B have different declaration
references and the same declared type. A TypeName use exposes the actual
declaration at its edge and the normalized type. CheckedDeclaration exposes
definition() and declaredType() for either declaration kind. Each alias
has a declaration checking context; it creates **no executable entry,
block scope or exit**. Context and entry ranges have distinct bounds. A
main following aliases must still select the correct entry and reject a
real alias context paired with its block.

## Type parameters and alias applications

A TypeParameters group follows the declaring name. Charge one opening
level and one node for the group, then two nodes per slot (TypeParameter
and binding). A TypeApplication contains a TypeHead and every supplied
argument in order. Reuse the prepaid name leaf for the head. Charge the
opening angle for the parent and one leaf per new argument before descent.
In nested applications consume one closing angle per open list. Keep both
source ranges. Never split a shift operator in an expression by this rule.

Bind a variable by its declaring identity and zero-based slot. It shadows
an outer type name only in its own declaration. Reject duplicate slot
names with BIND01. A variable occurrence is not an alias dependency.
Expose each binder and its type through the checked declaration. A
TypeHead retains its declaration, not a pretend value type. SIG03 gives
the expected and supplied arities at the application (or bare name) and
relates the declaration. SIG04 at a nonconstructor head relates the
declaration of that ordinary type. Constructor parameters and bounds are
subject to the separate kind rules in [Generics](../../GENERICS.md).

Substitute simultaneously. Key environments by the declaration and
ordered canonical arguments, and each image by environment and original
type. A replacement is an answer, not another term to substitute. Rebuild
callables and unions in explicit child-first order, sharing repeated
children. Charge one work unit per supplied position before checking and
interning the vector and one per request before lookup. On a miss charge
each reached structural edge before descent. Rebuilding unions also pays
their usual normalization costs.

Keep the live header inventory with the session. The body builder
borrows the completed lexical bindings. It receives the current headers
when fitting an expression, including candidate checks, committed
arguments, initializers and each arm of a choice. A pending arrow keeps
its source site and movement operation. Supply the active bindings and
headers during inference, ranking and commitment. Do not retain another
header inventory across retries. At body closure supply the session
type table to seal the selected environments.

Inspect the active formation through a read loan. Save a delayed range
by value. End each lookup before evaluating its input or recording the
term. Resume that range against the same type table. The header owner
also supplies disjoint tables to the member check. A query of a formal
value requirement returns its reason. Only a selected handoff adds a
forwarding edge, subject to rollback at the enclosing attempt.

The session owns the type table. Inspect it with `types()` and obtain
an exclusive grant with `editTypes()` at an operation that interns or
changes data. Keep access local to that use when the same computation
also consults the headers. An inspecting consumer cannot install a type
or an origin binding. Only the parameter list updates its parallel type
and access sequences. Only the type table interns a result binding.

Assign environment identities in the session type table. Header formation
and body checking can keep distinct image caches, but must address a
given environment by the same key. In particular a bound method may
use its header's enclosing environment during inference. Include the
claim receiver in the key and carry it in the environment. When
projecting Self for that interface, use this receiver even if the
current cache has never seen the claim. Keep other owners' Self types
unchanged.

Keep argument ranges immutable and directly indexed. Reuse an applied
receiver's existing range. For a fresh argument vector, retain its
ordered type keys on first admission. Stack frames, claims and instances
may copy the environment descriptor without retaining the input list.
Discard the interning directory at body closure. The checked program
can read the argument ranges without opening a substitution cache.

Keep a value requirement's original role as it passes through binders.
Distinguish ordinary input, union arm and storage until reporting at
the supplying application.

Check value positions **before** normalization. A variable in an input or
union arm must eventually denote a value. Propagate the requirement to
another variable passed into that slot. For example, `T | never` may
normalize to `T`, and `Ignore<Consumer<T>>` may discard the whole
callable. Neither cancels the original obligation. Report SIG02 or SIG01
respectively at an application supplying Void. A result-only use in
`() => T` carries no such restriction.

Propagate along the selected call's actual arguments as well as type
applications. A caller can precede the body that establishes a value
requirement. Retain only pending edges to variables and Void, wake a
variable's dependents once on gaining a requirement, and drain both after
headers and after body selection. Debit each reached edge before following
it. Then compare generic implementations against their requirements:
a body that stores U in a local cannot implement `apply<T>():void`
for unrestricted T. Report IMPL02 even with no calls. An input T, transfer
bound or interface bound already excludes Void. Release the work lists
before publishing.

Exercise nested and reordered applications, a non-injective alias,
distinct same-spelled binders, a shared graph with exponentially many
paths, deep arrows, and all lower work limits including a second use
of a previously computed image.

## Transfer bounds

An ordinary type parameter may carry requirements joined by `&` in its
`extends` clause. Place the ordered constraints after the binding leaf
under TypeParameter, never construct an intersection value type. Distinct
resolved names for the same capability are a duplicate (BIND01). A
constructor kind is exclusive of ordinary bounds (KIND01). Restricting
the domain of a family also prevents its use as an unrestricted constructor.

The strongest declared transfer permission belongs to the binder's actual
declaration and slot. Expose it through variableCapability(); null means
no explicit permission. Use the same implication order for class claims,
generic method conformance and variable reads. Strengthening a caller
obligation in a method implementation is IMPL02. Copyable alone does
not admit an implicit copy. Check field rights on generic classes even
with no instantiation.

Remember the authored application site before alias reduction. Discharge
its bounds against the resulting argument types after class capabilities
are known. Include constructors, forwarded arguments and arguments omitted
from the alias result. BOUND01 points to the offending argument, related
to the bound parameter. A forwarded variable required to denote a value
must carry the ordinary SIG01 obligation to its suppliers, including
through an unused alias. A pattern wildcard is not an actual value.

## Constructor kinds

A binder may carry one compiler-bound `typefn<N>` constraint. Preserve the
bound, its TypeHead and its exact integer-token span under TypeParameter.
Charge the literal width before decoding a positive unsigned arity. Do
not allocate an array of that arity: compare it against the number of
supplied arguments. KIND01 rejects a malformed kind or a look-alike
declaration. Bind the actual core declaration even under a renamed import.
Record each declaration's ordered kind signature before projecting
members or aliases. A positive arity denotes a constructor. For arity
zero distinguish an ordinary parameter from a static value by its domain.

For `Twice<Box,int32>`, use Twice's first binder to check Box **as a
constructor**, not as a value type with missing arguments. Inspect exactly
that position (allow grouping). A constructor argument is the identity of
an unrestricted family of the required arity or a matching constructor
variable. No implicit partial application. KIND02 relates the expected
binder to the offending argument. A family whose own domain requires
constructor, constrained or static inputs cannot serve this purpose.
A value-producing constructor takes proper type arguments, not bare
constructors or Void. Do not permit a Void-only alias to create a value
in a parameter, union or field. Ordinary result-only aliases still
admit Void under the ordinary rules.

Intern named constructors by original declaration. Expose their arity
and declaration, not a runtime type token. An open application stores
the constructor variable and ordered arguments. Apply substitutions to
the head as well as the operands. For a new variable, retain an open
application. For a concrete family, enter its own substitution with the
already-substituted arguments, and resume the enclosing operation with
the exact result. Keep the continuation and both environments on the
iterative stack. A suspended application records the outer image it
must fill and the inner scope and template whose image it will read.
Resume only after that inner image has been installed.
Charge the head edge as well as the arguments, even
for a family that later discards them. Share subtrees by the same
substitution cache as ordinary applications.

## Static value parameters

Bind `N extends comptime<uint32>` by declaration, including under a
renamed import. The same core identity supplies the expression intrinsic
and the type bound. A static binder takes exactly one boolean or fixed
integer domain and no additional bound (KIND01). Include that domain in
the ordered kind signature for overload and implementation matching.
An instance member sees enclosing class slots; a static member does not.
Reject redeclaring the slot as a positional parameter or root local.

Reserve aggregate and variable identities first. Order transparent alias
targets and static domain annotations together by their type dependencies.
Charge one dependency unit per inspected name, sharing each completed
declaration. Resolve domains by ordinary annotation formation, including
substitution; require the resulting concrete scalar, never a spelling.
For example, `type uint32=boolean` denotes the boolean domain, not the
core integer. A static parameter does not become a type even inside its
own domain. Do not add dependency edges through ordinary class fields.

The generic term store interns a closed StaticValue by scalar domain and
exact bits, never a text key, untyped integer or runtime singleton type.
An open Variable keeps its declaration and position. Its staticDomain
identifies the required domain. The closed term supplies that same domain
and either staticBoolean or the two integer words. The ordinary scalar
type itself has no staticDomain. Ordinary substitution and instance keys
use these terms, including in a nested nominal argument and an alias.

Associate a declared application with the actual binder of each argument
before resolving the child. A typed static input must have that exact
domain. Fit literals to the selected slot, with the same width and sign
rules used for expressions. A mismatched input or a static term used in
an ordinary type position reports KIND03, relating the binder when known.
Do not infer a value from a runtime operand or a return type. A structural
match of an input such as `Dim<N>` against `Dim<4>` can bind N directly.

For explicit calls, bind a simple name in both namespaces before overload
selection. Keep the actual local, parameter or module constant at the
site. A type slot uses the type binding; a static slot uses the value
binding. A runtime parameter or mutable local hides an outer constant
but cannot supply the value. A static parameter forwards its own variable.
For immutable locals use the scalar evaluator's ownership and domain
rule at each binding. Follow a direct chain of checked constant reads
and copies to a symbolic input without evaluating it or replacing its
binder. Each alias is an independent value once initialized. Only the
actual supplying local must still be live at the application. A borrowed
local cannot supply a static value even with a constant initializer.
For other expressions use ordinary static knowledge, never a mandatory
request to execute an arbitrary call.
For module constants demand the defining declaration's typed value.
Do not issue a type-bound diagnostic for a discarded type alternative.

Only the selected application commits the argument use. Retain the
source declaration or local separately from the normalized typed value:
`width<size>()` can identify the declaration of size and still share
the same entry as `width<4>()`. The argument is not a runtime operand.

Distinguish three cases at a named static input. A declared target
carries the actual source binder for its domain and related location.
A library extent has the fixed UInt32 domain and no authored binder.
An absent target contributes neither. Bind the extent only at the
verified extent position of the selected library declaration. Preserve
a wildcard there as a pattern.

For a declared type application or constructor, identify the argument's
slot on the actual bound declaration. Do not follow an alias edge through
a value argument. An immutable local supplying a type argument becomes
available only after its initializer is checked. Keep the containing
annotation range pending at its exact use. Append its named input sites
in source order to one packed sequence. Finish the immutable range,
including its role and complete input interval, before indexing it.
Track opened ranges by position and rewind only their assigned sites.
Resolve the named inputs with
the same scalar and lexical rules as direct calls. Form the complete
annotation with the ordinary type machinery before checking that use.
This includes nested applications in patterns and explicit call arguments.
A pending dependency or a repeated flow round discards provisional
annotations and obligations together. A signature mark covers the
first value requirement and reason per binder, newly ready variables,
pending forwarding edges and the substitution images produced since
the mark. Rewind all four prefixes. A cached higher-kinded expansion
must never suppress replay of a discarded requirement. Preserve
canonical type and environment identities and all spent work. Link
pending edges to waiting suppliers only at domain settlement, outside
these speculative marks.

Check application bounds on the
completed arguments before closing domain obligations. A named argument
retains its source and its normalized type in the actual checked context.

For a unique, non-generic callable of matching arity, finish a suspended
header before contextualizing its operands. An unresolved input domain
is not evidence that an operand has no context. For example, when a
named static argument selects an alias of uint32, `4294967295 + 0` must
fit that domain even if checking this call supplies another declaration.
If no unique signature applies, do not guess an input domain.

## Declaration inputs

Bind the argument against the original declaration before following
type dependencies. In `type size=Dim<size>` with a same-named module
constant, a static slot needs the value; an ordinary slot would be an
alias cycle. Register aggregate and variable identities before forming
domains. Process domains and aliases in type dependency order. Record
only unresolved prerequisites: a domain, an alias, or a bound constant
at its exact occurrence. A domain can itself contain `Domain<size>`.
A parameter's type must not guess a value from another runtime parameter.

The session, not the signature producer, schedules dependencies.
For each waiting input, retain the ordered cursor. Use the same module
value and scalar-domain check as explicit call slots. Complete the type
by normal application, substitution and interning. Expose the original
value declaration separately on the argument. A failed value cannot
supply a partial declaration. Keep other declarations checkable.

Record known claims as their signatures become ready. A required call
can need a particular interface requirement or its actual implementation
before an unrelated signature has closed. Suspend for those members
only. Use the same matching and projection at final conformance; never
infer a missing member from an incomplete table. Resume the instance at
the unfinished occurrence without repeating earlier linked operations.
Close overload domains, interface checks, storage and copy obligations
in canonical order after the last waiting header. Discard dependency
cursors before publication. Keep one type table and one set of
annotation decisions for the session. While forming signatures, use
the active annotation owner for both writes and reads. After checking
all applications and closing the last domain obligations, transfer the
decisions into the completed headers and release the formation scratch.
Storage checks and published readers use those decisions directly.

Optional declaration work and claim groups are selected by their
positions. Absence belongs to the key lookup. Only a present key can
lend a task or group. Read task progress and cycle depth from the active
header owner. Preserve the selected key across suspension. A completed
claim carries only its checked head, receiver and argument environment
with the original site.

## Open function headers

Parse the same binder group on a function, between its name and the first
input. A group is not an input, including when the function has no inputs.
Bind the type and value namespaces separately. Check the result and body
once with symbolic parameters even when no invocation exists. An exported
application main with a binder list fails ENTRY05 on that list. Repeated
names still undergo duplicate or overload diagnosis before entry shape.

For a family of one spelling and type arity, compare input types by slot.
Use the first resolved declaration's variables as a common comparison
domain. For another declaration, pay for a renaming vector and use the
same iterative type image operation on the **inputs only**. Comparison
does not impose one declaration's constraints on another. The real types
and uses keep each declaration's own binder identities. Report against the
first equal domain, not necessarily the first overload. Application entry
selection consumes this decision instead of comparing raw variable IDs.

FunctionTemplate is a declaration use. Its context owns the checked
signature, parameter uses, block scope and exits. It cannot yield an
executable entry. Store the concrete entry order as indices into checked
contexts. Verify the association from declaration to scope and back, and
each concrete entry to its owning context. Interleave non-executing and
executing declarations in tests. Check generic main, a missing return with
no callers, same-spelled aliases across scopes, permuted callback inputs
and renaming under union normalization.

## Nominal declarations and identity

A class enters both namespaces at the defining name. Its value is a
constructor binding, not a function overload. Preserve that distinction
through exports and named imports. A type-only link does not import the
value. Record one declaration and one context, not two declarations or
an artificial executable entry. A class accounts for its root and name.
Its optional decorator accounts for two separate nodes before the name:
the annotation including the at sign, and the decoded value use.

Resolve a bare decorator through module value lookup after linking.
Only the actual core `reference` role on a class grants identity. Only the
core `drop` and `finish` value declarations on an instance method select
the [resource contracts](../../RESOURCES.md). BIND05 reports a
missing or wrong role on the identifier with the conflicting source site
when present. Diagnose duplicate annotations and invalid placements.
A dangling at sign requires a binding name at the next token. Never run a
decorator or use the prelude to repair a failed or type-only link.

For a method, put the optional Decorator before the optional access
modifier, then its ordinary name, signature and body. Preserve the
identifier's exact span separately from the whole annotation. The
binding of `import { drop as release } from "tsonic/core"` followed by
`@release private close(this: mut<Lease>): void {}` is DropDecorator,
even if a formal or a field is also called release. A user function named
drop, a type-only import, a factory call, a decorated field, constructor,
static method or requirement, or two annotations is not a hook. Preserve
ordinary visibility, receiver, generic positions and declaration order.
Check shape, cleanup and endpoint obligations at the resource owner,
not by parsing a method name.

One checked declaration reader `decorator()` returns the actual site or
absence. Both Decorator and DecoratorName uses expose the same bound
core identity via `core()`. Before publication check the site's exact
declaration, placement, module value and role again; no class-only
accessor, synthesized call or decorator execution.

Declare nominal templates before expanding aliases. Key a nominal type by
declaration and the complete ordered vector of canonical arguments. Its
children participate in the same iterative, charged substitution as
function inputs and alternatives. Expanding a transparent alias can end at
a nominal identity without traversing the fields. Compare identity only
for compatible identity-bearing types. This grants neither field equality
nor an implicit copy. Publish the nominal declaration, ordered actuals,
decorator site and resolved core role in their original domains. Check
the template's own variables slot by slot before publishing.

## Class members and storage closure

Register members as declarations in source order within the containing
class. Their names do not enter the module namespace. A field has a
declaring class, a name, explicit type and visibility and mutability
from its modifiers. The constructor has a dedicated slot, a real
parameter scope and a body; there is no written result type. Resolve the
whole header before checking a use, even if the constructor precedes a
field. Instance members see the class binders. A method's own binders
shadow them only in that method. Static members see module and local
binders, never the class's type parameters.
Do not confuse a member and a parameter named alike. When the receiver
comes from a different module look up the spelling in **its** name table,
not by comparing module-local ordinals.

Allocate one root, name and annotation root for a field or one root,
name and block for a constructor. Charge each authored modifier separately.
Class members retain their exact positions under the class, with separate
checked declaration contexts. An instance member of an open class is a
template, not a ready entry. The constructor signature has a Void result; the enclosing `new`
expression produces the actual nominal instance. Keep both decisions.
Bind an explicit initializer to its own declaration and exact signature
after substituting the receiver's arguments. Use ordinary argument fit,
literal commitment and candidate costs. No function-family selection for
construction. A private constructor requires access from its own class.

### Methods

Bind instance methods in the instance namespace with fields. Keep static
methods in the class namespace, not the instance or module. An identically
named instance and static member can select different declarations. A
method has its own lexical block. Select the instance or static table
before the lookup. A name ordinal is reusable only within the same
syntax file position. Across files resolve its decoded spelling in the
declaring file's name table. Use the same four fixed nodes as a
function and charge each visibility or static modifier separately.

Only an instance method can declare an explicit receiver. Its first
`this` slot owns a receiver node, name and annotation, charged as an input.
Keep it out of the positional parameter domain, ordinals and arity.
Check its referent against the exact declaring nominal template, including
the declaring class's variables in order. A plain slot requests shared
access; `this: mut<C>` requests exclusive access to that exact receiver;
`this: owned<C>` transfers a prepared owner. SIG07 identifies a mismatch on
the receiver with the class name related. Do not infer a new declaring
class or a narrower implementation from a receiver annotation. An
omitted slot denotes the same read convention and has no synthetic node.
A static method is open only over its own binders.

### Operator slots

After `static`, a computed name has exactly the form `[base.selector]`.
Reserve the four ordinary method nodes plus OperatorKey and OperatorBase
before consuming the bracket. The key owns the base followed by the defining
name and occupies the name position. Preserve the spans of all three.
Resolve the base in the value namespace through the same prelude and imports
as an ordinary value. Retain the canonical table identity on both key and
base. A missing binding is a normal name error; OP01 points at a counterfeit
table or unsupported selector, not at the whole method.

Index separately by actual class declaration and canonical slot. There is
no named static property synthesized from the key. Apply ordinary duplicate
input-domain checking per family. OP02 rejects private slots, non-read
inputs or any arity other than two. OP03 requires the outer nominal owner
of at least one formal (after alias expansion) to be this exact class.
Both errors point at the selector and relate the enclosing class. A static
slot does not capture instance binders.

### Stored projections

SIG05 on an annotation rejects Void storage. Propagate a value requirement
from a formal to its applications even if those applications precede the
field or are erased by a transparent alias. While the requirement is
unknown, keep only edges to a variable or Void. A new requirement wakes
that slot's waiting edges once. Charge a substitution step before replay.
Closed value arguments need no pending record.

Compute a class schema's set of **stored** formal slots with an explicit
depth-first stack, independent of the instantiated type table. A field of
type T records its slot. For a direct loan field the class stores the
loan, so end this projection after charging the field. Consult the bound
access before using the referent type. A field with an origin map still
stores its own value and contributes that value's inline projections.
Thus a loan of the containing type has finite extent even though storing
that type itself would be recursive. The origin and lifetime checks
apply independently. A union contributes each arm. A reference handle
or function does not inline its referent or signature. For a nested value
instance, first finish the callee schema, then examine only its stored
actuals in the caller. Memoize visited projections by schema and canonical
type. Revisiting a still-active schema through such a field is SIG06 on
the closing annotation, related to the repeated declaration. A completed
schema applied to a smaller existing argument is not a cycle. Thus
`Box<Box<Point>>` can peel finite layers and `Empty<Bad>` need not store
Bad; a stored `Bad<Box<T>>` inside Bad never needs infinite instantiation
to be diagnosed. Charge a storage step on each examined projection,
including a resumed one, and reserve the actual expansion width before
queuing children. This test decides only finite inline containment; it
does not establish copy, transfer or cleanup capabilities.

Give each schema a position in the storage table. A pending frame
retains this position and its field cursor. Read the current owner and
instance before discovering nested schemas, then resolve any updates by
position. Keep active and finished state and the stored formal list on
the table row through table growth.

Constructor arguments can change which fields contain storage. For
`Hold<F,T>` storing `F<T>`, identity stores T, an ignoring alias may
store no T, and a reference family stops inline traversal. Key a storage
schema by its class and fixed constructor arguments, leaving ordinary
variables as projections. Unknown heads impose a deferred obligation,
not a storage guarantee. Queue each newly interned nominal that fixes
constructors, including those selected in a body. Drain the same schema
worklist after headers and before closing bodies, including transitive
demands. Charge the instance width before normalizing, its declaration
width before revisiting fields and normal substitution costs for every
specialized field. No actual type can publish an unchecked recursive
layout. For instance `K<F>` with an inline field of type `F<K<F>>` has
infinite extent for identity but not for a reference constructor.

## Interface requirements and conformance

Enter a named interface in the type namespace only. Its members are
named instance requirements. Bind a requirement's type parameters and
input names exactly as for a method, including shadowing the containing
type variables by identity. It has a declaration context and callable
signature, never a block scope or executable entry. A requirement's
distinct Self type denotes its as-yet-unknown implementer. It is **not**
the applied interface value type. In class instance annotations `this` denotes the enclosing
nominal application. SIG09 rejects a self type outside an instance header
or its body. Explicit receivers must denote the same self (SIG07).

At an ordinary type use, intern the interface declaration and ordered
arguments as an interface type, separate from Self and class applications.
Check [eligibility](../../GENERICS.md#interface-values) once from the
resolved requirements, including aliases and nested signatures. Check
receiver-origin references by position, not as occurrences of the Self
type. Report CAP01 on an ineligible value use, relating the offending
requirement; do not reject its declaration, bound or claim. Core
capabilities do not become value types. Binding still supplies no
constructor or module value for an interface.

Resolve each application from its actual TypeHead, including type-only
imports and renamed exports. Check arity (SIG03/04) before substitution.
Preserve the ordered source arguments. A repeated application of the same
contract to canonical-equal arguments is BIND01 even across aliases.
For each claim, bind the interface variables once and give the environment
the actual receiver as well: two classes implementing `Sink<string>` must
not share a substitution for `this`. Charge each requirement before
projecting it; use the normal substitution budget for its signature.
Match only a public instance method with the same decoded name. IMPL01
reports a missing instance member on the claim, IMPL02 an incompatible
member on its declaration name. Both relate the original requirement.

Use this same claim representation on a type parameter. Form the whole
binder vector before resolving dependent bounds such as `T extends I<U>`.
The receiver of an interface requirement is T; a `this` **inside the
authored bound argument** still refers to its lexical enclosing instance.
Validate applications even when an alias discards its input. A class
supplies its declared claims with its own arguments substituted; another
parameter supplies only its declared bounds. An interface value can
forward its own exact applied contract, not an unrelated requirement.
Match by interface identity and invariant argument identities, not by
fields or apparent shape. A
missing promise reports BOUND01 at the failing argument, related to the
required head. In an `is` pattern only, a whole-argument wildcard leaves
that position unspecified. Compare fixed constructors and arguments
without solving the wildcard or constructing an ordinary application.

Resolve a call on a parameter from its bound requirements only. Coalesce
the same requirement declaration at the same signature, not distinct
declarations with matching names. Use ordinary applicability, dominance
and selected access modes. Retain the bound head with the requirement
on the call, its callee and selected name; `requirementHead()` never
denotes a guessed class method. An uncalled method reports BODY05,
an unavailable member FIELD04. These are declaration decisions even if
there is no concrete call. Never give an interface requirement an entry.

Compare receiver access separately from positional inputs. Rename method
type binders by position after substituting the enclosing parameters
and self. Charge their arity before expansion. Compare canonical signatures
including arity, modes and result, never input spellings. For example,
`put<U>(item:U,owner:this):void` can be met by
`put<V>(other:V,parent:Bucket):void` on Bucket, but not by using
a variable from the enclosing class in place of V. Each bound required
by the implementation must already be supplied by the promise after
enclosing substitution and binder renaming. Conformance also
requires the [origin and exit contracts](../../GENERICS.md) when those
are present. Do not use argument conversions or inspect the callee body.

Retain the selected declaration under the actual claim head and exact
requirement declaration. The reader `implementation(head, requirement)`
validates both references against this program. An unrelated requirement
or an identical unclaimed method supplies no witness. The requirement
contributes no execution entry; specialization selects an actual class
member by declaration, not by looking up the spelling in a target.

## Selected callable instances

Check one body against the declaration's parameters. Keep its syntax,
bindings, selected operations and scope identities. An open body has no
entry. A concrete key consists of the selected declaration, the **whole
containing type** for an instance member, and the ordered arguments of the
callable itself. Keep constructor arguments by their supplied identity,
not their expanded results. Equal method signatures on `Cell<boolean>`
and `Cell<int32>` do not make these the same key.

1. Admit each non-template executable once in source order. Record its
   selected requests without expanding the callee. Do not seed from an
   unused template or from a type annotation. No request for an implicit
   empty construction or a class used as a static qualifier.
2. Process requests iteratively. Charge the selected edge and, only on
   a missing key, one instance before registering it. Register before
   visiting its dependencies. Re-entering the same key links directly;
   changing the arguments can exhaust the instance limit. Charge each
   requested argument vector, body range, substitution and ordering pass
   on the request account. No target or reader can create a new key.
3. Apply the recorded substitution to signature and occurrence types.
   A concrete predicate partitions its actual subject; do not reuse a
   template's conservative arms. For a class receiver bind through the
   same exact claim used to discharge the bound. Keep the requirement
   and its selected head on the use; its entry names the implementation.
   For an identical interface receiver forward the
   [closed slot](../P04/RESOLUTION.md#interface-delivery-and-invocation).
   Never rerun overload resolution. Retain occurrence links in the
   calling context, not on a shared syntax node.
4. Publish contiguous contexts per declaration, definition first, then
   concrete keys in canonical order (containing type identity uses
   the same order as union arms, followed by callable arguments in lexical
   slot order). Enumerate executable entries in
   that order excluding the template. Validate the entry/context bijection
   and closed signature. `containingType()` on an entry is the selected
   receiver for an instance member, null for a free or static function.
   Query its original syntax with that entry's context. Reject an unrelated
   context, including a different declaration with an identical signature.

In an open template context, a call selecting a source template exposes
`TemplateEndpoint`. The caller can read the selected declaration (the
initializer for a construction), signature and arguments without probing
`entry()`. Only the concrete contexts link that call to a `SourceEndpoint`.
A direct call to a non-template source keeps its existing entry even in an
open caller. Keep requirement and interface endpoints distinct. Before
publication check each concrete source link against the selected declaration,
closed signature, whole instance receiver and ordered actual arguments.
Include phantom arguments that do not appear in the signature.

## Required values in selected instances

A required call can demand its key before every other definition has
finished. Reuse the same declaration, argument order, instance table
and final ordering as ordinary calls. Admit the non-template executable
headers in source order before any initializer can open a concrete key.
When a generic call is inside another instance, follow its already resolved
edge. In particular a free type variable in an argument list is not a
new argument for lookup. This applies even when no variable survives
in the resulting signature.

Register a fresh key, prepare its type images, partitions and destinations,
then discharge its explicit requests before checking its dependent shift
counts. The body driver can wait for a declaration or a different instance
on its existing stack. Preserve a suspended request's actual operand frames,
local storage and consumed budgets. A runtime edge to a registered key
needs no execution; a mandatory value cannot use its own pending result.
After the static obligations close, recursive executions use fresh arguments
and local slots. A failed expansion must not publish an entry. Recovered
definitions used for diagnostics are not an executable closure.

Lookup supplies the registered instance key. Keep that key while
preparing a call or a release hook. A registered instance starts once.
After entry, the absence of a completion means expansion is active.
Record success or failure once, and publish an entry only on success.
An unregistered request still needs admission before it can start.

## Explicit class capabilities

Place one Implements list after any class type parameters and before
members. Charge one class node at the keyword and a type node at each
name. Bind each TypeHead in the declaration's own scope. Preserve the
ordered heads, including the source alias, and resolve each to its actual
contract. CAP01 rejects an ordinary value type in a constraint position
or a capability used as a value type. Repeated requirements use BIND01
against the first occurrence of the same declaration, even under an alias.

Register the strongest explicit copy right of each class in the type
table by declaration, not instantiation. Movable is the default and
does not grant a copy. Copyable permits explicit copying only;
ImplicitlyCopyable also permits implicit copying. CAP02 rejects a copy
claim on an identity class and relates its decorator. Expose the checked
right with `nominalCapability()`; do not infer it from field shape.

Validate every opted-in declaration before publication. After resolving
all headers and checking storage recursion, check every actual stored field
at the required strength, irrespective of visibility, including every
inhabited alternative of a closed union. Use the original declaration's
bound for a variable; an unconstrained variable cannot promise a copy.
An unused type argument does not contribute. CAP03 identifies the field
annotation and relates the responsible opt-in. Each class discharges
its own requirements once, so a diamond of shared component types never
requires expanding all paths. No implicit constructor call, structural
claim from a name, or copy of a uniquely owned reference.
