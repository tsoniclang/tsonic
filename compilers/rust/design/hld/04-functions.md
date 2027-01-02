# 4. Functions

Emission of a [closed typed body](../../../shared/design/hld/bodies.md) as a Rust function uses `src/emit` without the parts of bodies that wait, which are in [part 5](05-tasks-and-threads.md). Loans and releases are in [part 3](03-loans-and-releases.md).

## 1. Files

[The common outline](../../../shared/design/hld/writers.md#common-writer-outline) assigns the same form handlers to all four targets. [The Rust writer](writer.md) supplies the calling convention, cleanup and activation choices. See [output](01-output.md#1-directory-structure) for the only file inventory.

## 2. Operations

Use [the statement signatures](../lld/src/emit/statements/statement.ts) and [expression signatures](../lld/src/emit/expressions/expression.ts) for every closed kind. A generated declaration, callable, constructor, hook or producer has the same read boundary. Machine operations enter through Invocation.target. The primitive receives prepared arguments and its checked premise at invocation. Use [part 10](10-machine.md) for the native boundary.

## 3. Instances

Read the form, signature, definition, owner and actuals for every admitted use. Emit one item per [shared definition](01-output.md#generic-definitions-in-rust). Its body, including each nested arrow, carries the joined proof. A closed use retains its actual arguments, effects and call supplies. A generated function may have no definition name. Use its selected site, signature and private identity. A closure takes the indicated captures in order. A constructor uses its selected receiver. All routines enter the root sequence through writeBody.

## 4. Order of reading

Start with the selected expression. Emit its children in their required order with their actual modes and observations. Preserve receiver evaluation, selected conversions, short circuit and branch results. Use source names for written bindings. Use a native binding only for a saved observation, multiple uses, native ordering or lifetime, suspension, cleanup or a native expression limit. Place it at the original evaluation in the smallest enclosing scope covering its uses. Never declare a name for each proof event.

- Rust assignment evaluates its input before the destination. For `xs[i()] += f()`, save the checked index and old observation before evaluating `f`. Reacquire the proved place at the store. A fixed local needs no saved address. Preserve check sites and the specified arithmetic policy.
- A read by value and an input loan differ. Keep `let n = xs.len(); change(xs); use_count(n);` when the earlier count is required. Use the supplied original backing only for the granted observation and interval, including any intervening conversion. Never change a read to a move.
- Build a struct literal in the supplied field evaluation order when native field lifetimes and failure match. Otherwise bind completed fields and run their pending ends on a failed prefix. Assemble once on success. Use a typed conditional binding only for variable occupancy.
- Return the expression directly when the handoff and all effects match. Keep a held result across cleanup or a finalizer that can replace it. Split an expression deeper than 100 at a child evaluation without lifting it out of its arm or changing temporary lifetimes.
- **Taking inputs.** For `Pair(owner, fail())` evaluate places and earlier reads in order and preserve the checked owner until handoff. If `fail` throws, end the indicated value in the caller. For `Pair(load(), fail())` this includes the result of `load`. Name it before computing the next argument when its evaluation or end is observable. On entry to `Pair` transfer the inputs once. Failure inside `Pair` does not repeat their caller ends. Use native drop only where it implements that interval and order.
- **Slots.** Declare each local in the smallest Rust block covering every use, including support, cleanup and resumed uses. Use a single assignment at first write where possible. With a join or partial move use the storage in part 3.
- **Loans.** For `let t=c?view(a):view(b); use(t)` use `let t=if c { &a } else { &b }; use_view(t);`. If the selected backing is a temporary, declare it outside the branch. Keep its conditional initialization. A temporary argument before a later failure remains available to its failed-call route.
- End native temporaries at the required statement boundary. Bind the backing of any loan that must outlive that boundary.

## 5. Calls and results

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: &T` | `&place`, `&*p`, `x` if it is such an input itself |
| read, a number | `x: i32` | the value |
| read, a union with an arm that is no number | the loan of the union: `x: &V`, `x: ItemLoan` ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | the loan, made from the place or passed on |
| read, function or interface | `x: &Function_1`, `x: &dyn Shape` | borrow the owner, no end duty. For mixed deliveries see section 7 |
| `mut<T>` | `x: &mut T` | `&mut place`, `&mut *p`, `&mut list[i]` after the ordered check |
| `owned<T>` | `x: T` | `x`, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: &[T]`, `x: &mut [T]` | a part, or the whole |
| any of these, in an async function or a generator | [part 5](05-tasks-and-threads.md#4-await) | |

- Invocation.target distinguishes a selected BodyId, ExternalId, DispatchSlot, Callable and MachineTarget. The latter selects [part 10](10-machine.md#4-machine-call-ownership). Bind a known callable directly only with its supplied receiver and environment.
- Evaluate Call.callee, then receiver and inputs. Keep the receiver separate from input numbering when consulting Invocation.suppliers.
- **Inputs that lend to the result** use native lifetimes where expressible. Preserve the actual receiver and contributing fields. Reborrow from the original backing for the approved interval. Only erase when necessary under part 3. The declared ABI and callers must agree.
- **Result.** Use `T` or `Result<T,Failure>` according to the checked effect. For `borrow<X,x>` with a single external input use `fn get(x:&X)->&X`. Preserve independent origins on aggregates.
- Use `?` only for bare propagation. A discarded native result may drop at the statement only when its permitted end is exactly there. Otherwise retain its checked storage.
- **R3.** Use `?` where the failed departure is exactly propagation to the enclosing Rust result boundary. This includes infallible automatic ends that consume the checked owners at the required time in the required order. No outstanding guard change, explicit end, catch, lost result, suspension or closing transition may be skipped. A local immediately invoked closure returning `Result` can delimit a group of such sites only when it preserves captures, moves, borrowing and lifetimes. Otherwise use a labelled block and `match` to leave it with the pending outcome. Run its one cleanup after the block. Keep success and failure sites. Test return, discard, handler, finalization, cleanup and mandatory failure in `test/output/propagation.test.mjs`.
- **`#[inline]`.** rustc inlines a function of another codegen unit only with this hint, and each module of the program can become such a unit. The writer gives it to every small function: a synchronous body with `SelectedBody.cost` at or below 64 that is not pinned, so also a constructor that fills its fields and a function that returns one call; each native bridge `external_N`; and each generated release that forwards to another one or has at most eight actions or arms. A release by steps has none. `Release for Native<T>` in the runtime has it too. An `attr(inline)` of the author stands alone and gets no second one. The hint never changes a boundary or forces a second visit.

**R1. Local class members.** Use the checked application owner to place each
selected local class constructor and receiver method in an inherent `impl`.
The implementation stays in the defining module. Static functions have no
applied owner in the published program. Keep them with free functions. Do
not infer a class from source locations. Skip native aliases and trait
requirements. In `selection/members` resolve the home,
private worker and callable path once per selected instance. `project/emission`
passes the table to `layout/layout`. The rows are ordinary data in `tree/routine`.
The first input is `self` when its type is exactly the owner, `&self` or `&mut self` when it is a reference to it. A sequence
producer and a receiver with a slot of its own keep a named first input.

A constructor whose class has no field, no loan and no end needs no variable for the value under construction. It
returns the name of the class.

An inherent implementation needs a Rust-local owner. A method of an external type stays in the generating module with the receiver first. Keep generated identifiers distinct from authored members.
Use `new` for a constructor, the source identifier for other members and the
ordinary Rust escaping rules. A collision within a closed owner needs a
disambiguator from the selected instance identity. Keep generated Clone calls
unambiguous. Use each name unchanged on all references.

`emit/routine` and `printer/module` keep the ordinary constructor slot plan,
including partial field initialization. Use `self`, `&self` or `&mut self` when
the first receiver input has exactly that storage. An associated function keeps
the explicit first operand for a pointer, a distinct representation or a frame
worker. `tree/tree` and `printer/names` keep receiver binding identity. For
sequence entry functions close the implementation before the module's ordinary
producer and traversal workers. Preserve their original module and unique local
identity in `tree/expression` and `printer/frame`.

**[Rule 21](../../../shared/design/hld/output.md#declarations).** Record the self parameter once in the selected routine name, shared by the
definition and calls across modules. Use receiver syntax for an inherent method
when Rust lookup selects that method. For an inherent call, qualify the owner if dropping
an explicit borrow exposes an owned receiver to an applicable trait method taking self by
value before the inherent borrow. Use the actual receiver and the implementation it has.
The blanket prelude conversions apply to every owner. A release trait applies according to
the selected end and its executor requirement. An already borrowed receiver can keep the
dot. An owned inherent self wins at the same lookup step. Keep the explicit call
for an associated function, a jointly unpacked receiver or a forwarder
that must name the implementation. Preserve argument order, passing
modes, checked loans, error, cleanup, attribute and safety decisions. Check constructed,
read, mutable and specialized calls, trait and drop dispatch, borrowed results,
constructor failure and member spelling in the output tests.

**Row 24, a fixed C name.** Use the unique symbol and nongeneric function verified by the shared program. Retain the Rust target's collision and signature checks. Only synchronous, infallible scalar inputs by value and a scalar or unit result qualify. In `printer/attributes`, separate the symbol from the ordinary attributes. Keep the Rust implementation, internal calls, public Rust export and inline or deprecation attributes on the original function. In `printer/module`, emit one private sibling module per such entry. Put the sole `#[unsafe(export_name = ...)]` there on a public C ABI forwarder. It passes each input once, in order, and returns the ordinary function result directly. No pointer ABI, additional conversion, catch, cleanup or duplicate body. The symbol must also be unique in the final link and the foreign caller must match the declared scalar ABI. A violated link contract can resolve a call to the wrong function. An independently acknowledged operation in the source body remains subject to its own boundary.

### Transfer of an adjacent input

Rules 31, 39–47. A save in the selected program does not necessarily need a second Rust local. A read-only reference to an immutable plain local can be formed directly at an immediate use. Keep a temporary for a changed place, an escaping loan, captured or suspended storage, a manual owner, a required conversion, or a selected copy with its own acquisition.

At call handoff take the contiguous suffix of unannotated synthetic holds whose sole use is that input. Inspect it in reverse while assembling the call in source order. Substitute only a bare local or its stable shared address. Require the same representation. Leave a separate hold wherever another input could need that local at an earlier activation, the save is an owner with cleanup, or the binding can be read again. No effect, store, user declaration or comment can be crossed. A discarded hold no longer claims the preferred name of a surviving local. Rewrapping an initializer for a producer cursor retains its declaration and name.

An immediately consumed call result can stay in its operand, including the receiver or the base of a scalar field. Inspect the already prepared Rust inputs from right to left. A preceding effect, selected move or transfer of a value without native Copy, surviving home, capture, joint grant, explicit end, suspension or loan carried by the result prevents a transfer across that boundary. Retain the initializer with its failure operator at the original evaluation point. Conditions keep short-circuit order. An empty statement prefix does not require a block.

A null test, a type test and a comparison keep nothing of their operands. A saved result with no end of its own goes back into the right operand first and then into the left one: `ok && t.lookup(i)?.is_some()`. A result that lends goes back into the read of a field and into an input of a call: `t.at(i)?.position`. An owned temporary whose address is taken keeps its name where the call lends its result.

An earlier argument may lend a place for change: `self.ends.append(span.end())?`. The later value goes into the call when its work leaves that place alone. Compare Use.place and the backings of Use.support of every operand below that value with those of the loan. Two places of one owner are apart from the first field in which they differ. The inputs of a body are apart from each other. A local that holds a loan can have taken it out of the changed place, so a value that reads through it keeps its own name. A field of type `&mut T` supplies the reborrow for a known reference formal itself: `pushed(self.table, 1)`.

Within a choice an owner may have a declaration before the choice and an assignment in its arm. If an adjacent call consumes that arm-local value directly, remove both parts together. Require a matching last reservation and last assignment in the current block. Keep the reservation for an arm that lends to the enclosing choice, a manual end, or any value observed outside the expression.

## 6. Function values

Use a Rust closure for an immediate call with a known environment. The signature and selected capture access determine `Fn`, `FnMut` or `FnOnce`. A read of a handle never implies mutable access to the whole handle. Carry actual typed references for lent captures. A stored or mixed callable uses the typed invocation and consuming end described below.

    let mut sum = 10_i32;
    let mut add = |n: i32| {
        sum += n;
        sum
    };
    each(rows, &mut add)?;

This example needs exclusive access during each call. It has no escaping callback. Use a noncapturing adapter for a declared function requiring argument conversions. An infallible operation through a fallible table has the shared success proof. Never infer it from a source signature.

- Read borrows `&Function_1`. Change borrows the slot for replacement. Only the owning handle has an end.
- Build environment fields from FunctionValue.captures in order. Bind the selected Signature.captures in the referenced item. For `let f=move(()=>n); n=9` transfer the prepared old n. Use the closure owner's module. Keep fields addressable while active, with part 3's storage for partial moves and replacements.
- Use local capture storage when Storage.escapes is false and all supplied support can remain live. An escaping capture moves to its selected environment. In `for(const n of rows) last=()=>n` preserve both environments until Install. End captures last first and free storage, queuing recursive ends on the current stack.

### Row 3. Functions without an environment

For an ordinary private arrow use the writer interface `facts.environmentFree(type)`. When proved, emit a Rust `fn` type alias.
Write the function item or the zero-capture arrow's routine directly. Only an infallible entry in a fallible table needs an adapter
that returns `Ok`. A static of this pointer type has a constant Rust initializer even for the zero-capture adapter. Use the same
physical type when naming it and reading it. Neither lazy construction nor a fixed wrapper is needed for the pointer. Preserve the
original callee and argument order at a call through the value. Invoke the pointer directly.
Keep R2's separate answer for the call result.

Request no storage end for this representation. Pass the same selection to the shared end projection for owned inputs, their
containers and lost results. Retain storage where the ABI or a suspended adapter needs it. Use row 13 when a capture or an incoming
value prevents the proof. Check the form, invocation, end and mixed cases in `test/output/deliveries.test.mjs`.

### Row 13. Owned stored functions

For a stored arrow use its own generated type in `tsonic_types`. The constructor `Function_N::new` takes one `'static` Rust closure.
It implements `Fn` on the arrow's actual Rust input types and returns the table result from R2. In particular, a supplied executor
callback returns `Result<T, tsonic_runtime::Failure>`, including for void. Call `value.call(args)` on a shared reference. A checked
end consumes the value through `TryRelease`. Dropping an ordinary Rust closure ends its Rust captures. A language environment keeps
its typed ordered end and returns that failure. No erased pointer is part of the constructor.

Use a function pointer for a plain item. Only a stored closure or mixed case needs dynamic storage. Derive the caller argument from [part 10](10-machine.md#2-selection-and-evidence). Keep the declared native ABI and the planned step protocol
for a recursive environment. A separate representation must never meet the same type in one program. Use the selected Signature.captures and the corresponding
binding modes and storage for the environment fields. Retain Callable.exclusive at invocation. Use the
[direct capture convention](writer.md#direct-and-converted-callables) for a direct-only binding across a wait or yield. A read scalar passed by value and a moved owner without retained loans or explicit end can
both live in the stored closure. With no exclusive construction, the body takes a shared Rust reference to the record. No local cell
or language end is needed. Keep the checked environment for a loan with retained identity, an
explicit end, an exclusive or suspended capture, or a result with loan origins. A plain noncapturing item stores its function pointer
in the same type. Keep task and sequence adapters on their checked calling convention.

Use one indirect dispatcher with the checked invocation and end conventions. An external adapter converts at its own boundary only.

Cover the stored constructor, execution, cleanup and mixed producers in `test/output/deliveries.test.mjs`.

### Independent occurrences of a stored callback

Keep one representation per callable type. For example a scoped job and
the end of an executor frame can both be `() => void`. A captured loan
in the job requires a lifetime on the callable. It does not require the
executor frame to borrow the job's activation.

Use the shared selection's positive evidence at an input or a frozen
field to give that occurrence of the callable a `'static` environment.
Keep the lifetime of a reference to the callable separate. Absence in an
optional value contributes no lifetime. Keep ordinary lifetime parameters
for mixed suppliers and missing evidence. Count and propagate the remaining
loans through the actual fields, environments and owned arguments. The
independence test for native storage and the rules for ending a value stay
in force.

The driver retains stop actions after the registration call. A frame's
poll and end handles own their runtime roots. A subscription's detach
and optional question survive suspension, while its registration can
borrow for the call. Pass this distinction through the driver and the
runtime operation that constructs the subscription.

### R2. Private call tables

Use facts.failures on this selection.
Read `value(type)` for an arrow, `requirement(id)` for a method and
`body(number)` for an ordinary entry, including a closure. Use the same
body number for the routine, returns, direct calls, adapters, hook calls,
program start, exports and manifest. Keep the verified execution and
close contracts of delayed bodies. A Rust task adapter must start the
task at its checked position and deliver a startup error there.
For a table returning a Task keep the selected failure convention for its value or requirement and the call-specific Invocation.fails. Where startup is possible the Rust adapter
returns the Result of `task::started`. This convention does not make a
later execution error an invocation error.

The call table and the individual call can differ. Use
Invocation.fails and Invocation.signature at the call. An infallible table needs no extra Ok wrapper. A known infallible call on a mixed table
still receives its table's result. Preserve independent shortening and
release failures, handlers, control transfers and delayed execution.
The Rust writer must not scan suppliers to infer a failure contract.

Protected names its handler and finalizer. Emit each reachable child at its supplied destination, including a handler reached only through a failed end. Use native Rust labels for shared destinations.

Check the private chain through a function value, both orders of mixed
deliveries, boundary values, captures, method slots, task starts and
release failures in `test/output/deliveries.test.mjs`.

## 7. Interface values

A reachable interface has a Rust trait in `tsonic_types`. A reachable
`Delivery` supplies one implementation per concrete type. Its functions
are in slot order. Each slot takes its closed signature from the requirement, including the receiver mode and origins. The adapters
accept references for borrowed receivers. An owned slot takes `self: Box<Self>` and moves `*self` into the implementation once. The box then releases its allocation. Only a slot returning `Result` wraps an infallible implementation in `Ok`. Use the convention in section 6 for declarations, concrete deliveries and slice dispatch alike. An async implementation starts its task on the current loop with the release policy of its output. A generator hands back its sequence without stepping it. In either case the body can fail later, at the wait or step. A synchronous function returning the same task type already supplies the task and starts nothing in the adapter. The following example uses a public trait and an infallible cleanup.

    pub trait View_1 {
        fn call_0(&self) -> Result<f64, Failure>;
        fn call_1(&mut self, by: f64) -> Result<(), Failure>;
        fn end(self: Box<Self>) -> Result<(), Failure>;
    }
    impl View_1 for Circle {
        fn call_0(&self) -> Result<f64, Failure> { Ok(area(self)) }
        fn call_1(&mut self, by: f64) -> Result<(), Failure> { grow(self, by) }
        fn end(self: Box<Self>) -> Result<(), Failure> {
            tsonic_runtime::Release::release(*self);
            Ok(())
        }
    }

- An owned interface uses `Box<dyn View_1>`. The consuming `end` method
  lets Rust free the correct allocation even when the object is zero
  sized. No code must recover the layout from an erased pointer.
- A read loan uses a tied trait reference where expressible. Keep an erased hold lifetime-bound to its selected backing.
  A concrete read loan coerces without allocation. The static
  bound on the erased concrete type does not extend the loan. At a projected
  place, the final read TargetStep already names the object. Otherwise
  dereference the box once before taking the address.
- A mutable loan refers to the variable containing the box, so it can
  replace the implementation. A direct class call bypasses the trait.
- A fallible end returns the concrete TryRelease result through the
  error route of part 3. For a recursive interface, end takes the
  current Steps walk. Concrete recursive objects transfer their box to
  that walk. The typed deallocation follows every action on the payload,
  including on failure. Nonrecursive implementations finish directly.
- For an `Indexed<T>` with slice delivery use `Object(&dyn Trait)` or `Slice(&[T])` only for erased reads. Match at the call. Own retains the consuming box through handoff or fallible end. Change retains the box slot. Never reconstruct a box from the read.
- A public caller can supply a trait implementation even when no local class supplies one. Emit every requirement and dispatch through the receiver. Generate concrete implementations only for reachable deliveries.
- An interface as a bound of a type parameter needs none of this: the instance is closed and calls the function directly.

## 8. Control flow

Use [the common child order](writer.md#3-children-and-effects). Preserve declared blocks, patterns and handlers even when their only reachable entry is a failed end. Use Rust if and match for equivalent tests. Dynamic cases remain ordered guarded tests. A switch default appears once. A Jump uses its target statement identity and selected continuation. Label an outer Rust loop or block when a nearer break or continue would select the wrong construct.

For a loop with a step wrap the body in a labelled block when a continue must reach the step. Break to that block from the continue path after its cleanup. The step executes once and the next test follows. A post-test loop enters the body before testing, including the first iteration. An abrupt exit skips any unused step and test.

Write the completion of `onContinue` directly after the body of a round, in a loop and in a traversal. An item which the body does not consume ends there. It has no row of its own in the body, because the scope of the round belongs to the loop.

A return without a value first runs its call, then the ends and the finalizers, then the return. A handler which no departure reaches is not written; its body stays a plain block. The state of a partly assembled receiver before a protected body is also the state at the start of its handler.

## 9. Loops over values

Select the native protocol from Traversal.protocol. Elements may use a native iterator only when source stability, access and observability permit. A changing indexed source retains its own test and saved index. Scalars iterate by the selected scalar semantics. A cursor uses its selected requests. A producer uses [part 5](05-tasks-and-threads.md#7-sequences). The four iteration helpers keep request, deliver, exhaust and close distinct. Assign the item only after successful delivery. Do not run exhaustion on an early exit. Enter the supplied close for every departure that owes it.

## 10. Taking values apart

Destructure reads the source once. Use a native Rust pattern for a fixed, unconditional decomposition with equivalent ownership and effect order. Otherwise bind the subject and visit each part in order. Run each selector, PatternCheck, default and acquisition at its point. Failing after an acquisition leaves only the remaining parts for their projected ends. A skipped part can still own a duty. A list rest owns a fresh list or the transferred residual allocation. For a split use split_at or split_at_mut according to mode. Keep disjoint obligations and the source backing together.

## 11. Errors

Use Result and the failure disposition in [the scope rules](writer.md#4-scope-and-transfer). The ordinary PassOn path is `?`. A tail call can return its Result directly. A local handler uses a Rust match. Only an error escaping the protected region may enter that handler. A failed end can be its sole source. Keep the original failure identity and claim. Run a finally body once for normal fallthrough, return, error and loop exits as selected, with its saved value and continuation. A return, break or continue cannot leave the finalizer. An error or throwing call in the finalizer replaces the pending transfer and releases a displaced owner. An await in the finalizer keeps its ordinary suspension under CLOSE01. A yield in the finalizer is refused by FINALLY02 unless it belongs to another function, even in unreachable code and in an async sequence. A yield in a protected body or handler remains supported. Keep execution and close errors distinct.

See [the Rust readings](body-readings.md) for an earlier argument ended by a later failure, a file released once on every path, a pending return and a replacement that completes after old-end failure.

## 12. Numbers

Use the exact numeric widths in part 2. The [integer overflow rule](../../../../docs/language/VALUES.md#integer-overflow) leaves ordinary arithmetic to Rust and the selected profile. Use the same operation for an expression and the computation of an update. Shared rejects overflow of constant operands. Keep any further rustc diagnostic. Never suppress the lint or hide constant operands. The spelling of a library call carries no information about overflow.

For explicit wrapping use the method corresponding to the selected operation. Integer power uses a u32 exponent and gives one at zero. Keep floating power on its existing path.

Integer division and remainder check zero before the native operation. For a signed minimum and −1 the quotient wraps to the minimum and the remainder is zero. Validate a shift count before shifting. Integer narrowing and unary operations have no language failure edge. Preserve floating unordered comparisons and one rounding at the destination. A runtime float-to-integer conversion checks the finite truncated value against the exact half-open bounds before casting.

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `NumericOperator.Add` | `x+y` | Scalar.operation, domain and policy | `x + y` or `x.wrapping_add(y)` |
| `NumericOperator.Subtract` | `x-y` | Scalar.operation, domain and policy | `x - y` or `x.wrapping_sub(y)` |
| `NumericOperator.Multiply` | `x*y` | Scalar.operation, domain and policy | `x * y` or `x.wrapping_mul(y)` |
| `NumericOperator.Divide` | `x/y` | Scalar.operation, domain and policy | `x.wrapping_div(y)` |
| `NumericOperator.Remainder` | `x%y` | Scalar.operation, domain and policy | `x.wrapping_rem(y)` |
| `NumericOperator.Power` | `x**n` | Scalar.operation, domain and policy | `x.pow(n)` or `x.wrapping_pow(n)` |
| `NumericOperator.BitAnd` | `x&y` | Scalar.operation, domain and policy | `x & y` |
| `NumericOperator.BitOr` | `x\|y` | Scalar.operation, domain and policy | `x \| y` |
| `NumericOperator.BitXor` | `x^y` | Scalar.operation, domain and policy | `x ^ y` |
| `NumericOperator.ShiftLeft` | `x<<n` | Scalar.operation, domain and policy | `x << n` |
| `NumericOperator.ShiftRight` | `x>>n` | Scalar.operation, domain and policy | `x >> n` |
| `NumericOperator.ShiftRightUnsigned` | `x>>>n` | Scalar.operation, domain and policy | `((x as u32) >> n) as i32` |
| `NumericOperator.Positive` | `+x` | Scalar.operation, domain and policy | `x` |
| `NumericOperator.Negate` | `-x` | Scalar.operation, domain and policy | `-x` for signed, typed zero minus x for unsigned, or `x.wrapping_neg()` |
| `NumericOperator.Complement` | `~x` | Scalar.operation, domain and policy | `!x` |
| `ArithmeticPolicy.Exact` | `x&y` | Policy and selected width | `x & y` |
| `ArithmeticPolicy.Target` | `x+y` | Policy and selected width | `x + y` |
| `ArithmeticPolicy.Wrapping` | `wrappingAdd(x,y)` | Policy and selected width | `x.wrapping_add(y)` |
| `ArithmeticPolicy.IEEE` | `x/y` | Policy and selected width | `x / y` |
| `ConversionRule.Preserve` | `int32(i)` | Convert.from, to and policy | `i as i32` |
| `ConversionRule.IntegerModulo` | `uint8(i)` | Convert.from, to and policy | `x as u8` |
| `ConversionRule.RoundInteger` | `float32(i)` | Convert.from, to and policy | `x as f32` |
| `ConversionRule.TruncateOrFault` | `int32(f)` | Convert.from, to and policy | `number::i32::from_float(n as f64,site)?` |
| `ConversionRule.RoundFloat` | `float32(f)` | Convert.from, to and policy | `x as f32` |
| `Relation.Equal` | `x===y` | Compare.relation | `a == b` |
| `Relation.NotEqual` | `x!==y` | Compare.relation | `a != b` |
| `Relation.Less` | `x<y` | Compare.relation | `a < b` |
| `Relation.LessEqual` | `x<=y` | Compare.relation | `a <= b` |
| `Relation.Greater` | `x>y` | Compare.relation | `a > b` |
| `Relation.GreaterEqual` | `x>=y` | Compare.relation | `a >= b` |
| `CompareSubject.NumericDomain` | `n<m` | Compare.subject | `x < y` |
| `CompareSubject.Truth` | `ok===done` | Compare.subject | `b == c` |
| `CompareSubject.Text` | `s===t` | Compare.subject | `a == b` |
| `CompareSubject.ExternalValue` | `x === y` | selected native comparison | Use the supplied value contract. |
| `CompareSubject.Identity` | `a===b` | Compare.subject | `core::ptr::eq(a,b)` |
| `Comparison.Below` | `xs[i]` | Bound.comparison | `i < count` |
| `Comparison.Through` | `xs.insert(i,v)` | Bound.comparison | `i <= count` |
| `Fault.ZeroDivisor` | `x/y` | Language error and failed or left route | `if y == 0 { return Err(e) }` |
| `Fault.ShiftRange` | `x<<n` | Language error and failed or left route | `if n >= 32 { return Err(e) }` |
| `Fault.ConversionRange` | `int32(f)` | Language error and failed or left route | `return Err(e)` |
| `Fault.Bounds` | `xs[i]` | Language error and failed or left route | `slice::at(xs, i)?` for an immediate read (convert the bounds error to `Failure` before a local handler) or `slice::check(i, n)?` before a deferred access |
| `Fault.Order` | `s.slice(q,p)` | Language error and failed or left route | `if start > end { return Err(e) }` |
| `Fault.Throw` | `throw e` | Language error and failed or left route | `return Err(e)` |

## 13. Library computations

A slash expression enters as constant data. Write calls, choices and loops of the library using the same operations and closure convention as for user code. A borrowed iterator uses its selected advance call and a normal absence test. Keep the item loan under the checked result origin through the iteration, including cleanup.

## 14. Tests

| Proof | Group |
| --- | --- |
| the text of small bodies: one for each row of sections 2, 5, 8, 9 and 12 | output |
| every shared case with calls gives the results that it states | cases |
| a function of a library as a value, an environment with captures that end in steps beside others, an owner behind an interface that slices have too | programs: `foreign` |
| all checks of numbers at the limits of each type, with and without overflow checks in the profile | runtime, cases |
| calls, loops, function values and interface values against Rust written by hand | cost |
| calls through a projected library value evaluate the receiver and lookup once | output |

**Example.**

    function total(rows: Slice<int32>, limit: int32): int32 {
        let sum: int32 = 0;
        for (const row of rows) {
            if (row === limit) throw new Error("limit");
            sum += row / 2;
        }
        return sum;
    }

    pub fn total(rows: &[i32], limit: i32) -> Result<i32, Failure> {
        let mut sum: i32 = 0;
        for &row in rows.iter() {
            if row == limit {
                return Err(literal_failure!("limit"));
            }
            sum += row / 2;
        }
        return Ok(sum);
    }

### Loans of arguments and callbacks

A union has no pointer form. A place of a union that is only read stays that place in an argument, also when shared
calls the use a copy: the read enum lends each arm out of it. An earlier argument that is kept across a later one holds
the address of the place. No arm is cloned for a reading.

A closure that captures only loans has no end, even when another closure of its function type has one. The storage of its
own type ends without a call.

A callback that a native owner keeps stands in `Held`. When its end needs the executor it stands in `OwnedWith`, with a
clone of the executor of the call that hands it over. The adapter calls the function through that owner in both forms.

A native parameter that takes a closure without a failure result refuses an action that can fail. The failure would have
no receiver.

### Stored registration and delivery callbacks

Keep the registration, delivery and stop functions of a suspension on their selected arrow ABIs. Use the capture rights of ClosureBuild for a shared or exclusive call and the selected end for every owned record. An unused record still owes its consuming end. Use a typed trait for mixed producers. Verify immediate delivery, revocation, late delivery and cleanup on rejection.

### Body, control and callable rows

The [entry table](writer.md#1-entry) maps each body form and generated item to its implementation. [Rows 8–13](body-answers.md#selection-and-layout) and [rows 21–39](body-answers.md#bodies) govern executable effects. Test direct, known indirect and open calls with the same public signature, an overwritten callable input, failed conversion before handoff, cleanup-only entry to catch, a return displaced by an error in a finalizer, and a retained callback with distinct invocation and end executor requirements.

A retained native job that calls a consuming receiver transfers ownership
to the call. The adapter has nothing left to release. For a loaned receiver,
combine the call outcome with release of the job. Only an exclusive loan
needs a mutable local. A rejected handoff releases the job still in the slot.

### Literal reports

Use one immutable static report per literal failure site. The report
retains a static message or takes a dynamic String by move through
`Cow<'static, str>`. The same applies to a static or dynamic place.
Flags belong to each throw. Formatting reads the report. A selected
owned message result takes its own bytes.
