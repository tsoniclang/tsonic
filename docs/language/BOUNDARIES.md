# External declarations and unsafe operations

A binding is a typed agreement, not a proof that another program is
correct. The frontend validates the calling program. The provider connects
an exact declaration to an implementation. A backend must still
meet its own calling convention, lifetime and cost requirements.

## Named values

Native code, raw memory and device code can supply a base value. Only
[checked construction](VALUES.md#construction-and-extraction) can turn
it into a named scalar. For example, import a reader returning `uint8`
and write `Month(read())`. A reader declared to return `Month` is invalid.
This follows the direction of supply, including a write through a mutable
input, an argument supplied to a callback and a field in a returned value.
A closed generic application must meet the same rule. An unsafe block
cannot satisfy it. Moving an existing checked value through typed storage
does not create a value from its representation.

## Input

A function without a body is known by an **id**. Its declaration says what its
type is. **Statements** about the id say how it behaves. The author of a
native file writes them beside the file, for the functions of this file
only. For a library, the target makes them from the data of the platform,
together with the text of the declarations. A bare declaration, a name, a
comment or a type assertion states nothing. Two overloads are two ids.

Declaration, careful values and statements become one contract for each
operation:

| Field | Requirement |
| --- | --- |
| Identity | The id, for one declaration of one installed copy. For a file, the exact text for which the statements were written |
| Signature | Type/static parameters and bounds, receiver, each parameter in order, ownership/access mode, result type and origin expressions |
| Effects | Normal result, possible errors, writes, transfer point, retention and escape, reentry/callback sites, thread affinity, completion and suspension where applicable |
| Trusted conditions | Evidence of safety over the entire domain, a stated obligation, or an unchecked obligation at an ordinary raw call |
| Allowed values | For an input that takes only certain texts, numbers or truth values: the list. The argument is a constant of it (EXTERNAL03) |
| Device | A kernel input, permission to call a function on a device, required features, access to memory, synchronization and group-uniform results. See [Functions on a device](GPU.md). |
| Provider selection | A separately supplied target implementation identity, supported concrete instances, exact native representation and calling requirements. This part is **not** a source type. |

### Paired bodies

```ts
import { attr, native } from "lang:attributes";

function countHere(text: string): uint32 {
    let n: uint32 = 0;
    for (const c of text) n += c.code > 65535 ? 2 : 1;
    return n;
}
attr(native({ comptimeBody: countHere, thread: "any", requires: "nothing",
    fails: false, reenters: false }), { text: native({ escapes: "no" }) });
export declare function count(text: string): uint32;
```

A whole operation can identify a checked implementation for a particular
use. Each reference must be a single identifier resolving in the declaration's
module to one ordinary, synchronous, top-level function with a body.
A local name, import alias or re-export works. A quoted name, call, variable,
overload family with several members or another external declaration does
not. Check the pair even when no call uses it.

* `comptimeBody` on a declared free function supplies the body when a
  mandatory computation reaches the call. Match type and static parameters
  under renaming, their bounds, ordered inputs, access modes, result and
  origins. Apply the selected arguments to the implementation. Ordinary
  calls still use the native binding.
* `deviceBody` on a device method uses the existing device signature. The
  first argument is the copied receiver, followed by the method inputs
  and, for `devicePlace: true`, a final read-only `uint32` site.
  The device restrictions apply to the body and all calls it reaches.

**The compiler checks the signature. The provider is responsible for
equivalent behaviour.** Both implementations must agree on results, errors,
units and observable effects for all allowed inputs. The compiler cannot
prove that agreement. Neither reference permits the compiler to run native
code. Reaching an ineligible operation during evaluation still fails.

### Text operations during evaluation

The selected provider of `platform:text` counts UTF-8 bytes on Rust and
Mojo and UTF-16 code units on C# and JavaScript. Mandatory evaluation
uses the same unit as the target. `unitLength` counts all units.
`scalarAt` returns the scalar beginning at the given offset. It returns
`null` inside a scalar, at the end and beyond the end.

`sliceUnits` takes the half-open range from `first` to `last`. Require
`first <= last <= unitLength(text)` and both endpoints on scalar
boundaries. An empty range is valid at any such boundary. Otherwise
throw `The index is out of range`. `scalarText` takes one Unicode scalar
from U+0000 through U+10FFFF excluding U+D800 through U+DFFF. Otherwise
throw `The value is not a Unicode scalar`. Both faults are catchable
during evaluation and at runtime as specified in [Resources](RESOURCES.md).

### Other contract rules

**What is not stated.** A fact without a statement has the most careful value:
the operation can fail, an owned input is kept, a `mut` input is replaced. Where
no value is careful enough, reject the contract. An authored external
declaration must state its calling thread and identify the source of
every returned loan (`EXTERNAL02`).

For a native class, state how each hidden type argument participates.
Use `storage: "stored"` for a retained value, `"pending"` for a result
held until delivery, `"exposed"` when the contract exposes the type
without holding a value, and `"absent"` when there is neither storage
nor exposure. Exposure alone grants no right to retain an input.

**Ordinary raw calls.** An authored native declaration or a target
description can omit evidence about caller obligations. Preserve the
absence of evidence when comparing a binding. It cannot justify
`requires: "nothing"`. When forming the contract of a direct call,
treat that absence as an unchecked obligation. A plain call gives `UNSAFE01`.
With `unsafe(() => operation())` the author vouches for the native
preconditions of that call. The same rule applies when the reader
requires a check but gives no wording. Keep those two kinds of
evidence distinct.

When an ordinary target description omits the calling thread, the
operation is available only on the program thread. This default gives
no evidence for binding comparison or a special platform contract.

No acknowledgement supplies a missing thread, storage guarantee,
loan origin, implementation or overload. Keep all checks for operations
with a special contract. An implicit operation with no acknowledgement
site cannot use this permission.

An authored declaration can give `device` and `encoded` together with
`binds`. The binding identifies the native export and its shape. Check
the device facts against the declaration, including the requirement
that an encoded type be a device type. A binding alone establishes no
device capability.

**What is left out.** A target names each part of a library that has no form
here, with the reason. Its use is LINK10. This includes a call that could mean an
overload that was left out, also if another one fits, because the choice would
otherwise depend on what the target can express.

Compile the contract against its actual signature. For example, a mutable
return sourced solely from a read parameter, retaining a scoped callback
indefinitely, or ownership accepted only on a successful return contradicts
the language. Reject such contracts. List independent facts per exit;
a foreign failure must not leave an exposed `mut` place empty. A raw API that
does so requires a binding implementation which supplies the stronger
semantics, not a false annotation. Reject a provider with no such path.
Do not generate ceremonial adapters around already compatible declarations.

A whole-operation condition can apply to a
Tsonic function, method or constructor with a body, or to an interface
method. Only `requires.text` is permitted there. The compiler checks the
body normally. The call must meet the condition of the declaration it
selects, including a method selected through a generic bound. A supplier
can omit the condition. It cannot add one to an unconditional requirement.

## Local acknowledgement

```ts
import { abs } from "./native.ts";

function magnitude(value: int32): int32 | null {
    if (value === -2147483648) return null;
    return unsafe(() => abs(value));
}
```

The example contract is one external function of a signed 32-bit argument
and result. Its C implementation cannot produce a positive 32-bit magnitude
of the minimum. The guard actually checks this. The acknowledgement does
not insert the guard. A different binding over a different width would
require a different contract.

`unsafe` takes exactly one literal synchronous parameterless expression
arrow whose body is the selected unsafe operation. No callback variable,
statement block, asynchronous arrow, generator, delayed action or file-wide
mode. Bind the intrinsic by identity, select the operation normally, and
give permission to **that operation alone**. Evaluate its receiver and
arguments once in ordinary order. They do not inherit permission. No
runtime closure, permission object, extra call or dynamic scope. The
acknowledgement itself does not test the stated precondition.

- An acknowledgement on a [group barrier](GPU.md#waiting-for-the-group) asserts that every thread of that group reaches that barrier. It applies only to the named operation.
- An acknowledgement on [one index or assignment to an index](../handbook/collections/unchecked.md) asserts the range of that access alone. A test build checks it.
- A plain call of an unsafe operation is rejected even when the particular
  value looks harmless. A local function named `unsafe` is just a function.
  An unsafe overload does not contaminate other overloads.
- The intrinsic cannot weaken a type, loan, exclusivity, lifetime, access,
  extent, transfer, effect or completion rule. Reject known contradictions
  such as a statically invalid required range. It cannot authorize foreign
  work in a compile-time evaluation.
- Distinguish conditions expressible by the checker from residual external
  assumptions. Enforce the former. For a residual condition the local
  acknowledgement is an explicit **trust boundary**. The wrapper author
  is responsible for its truth. A safe wrapper must establish it by typed
  construction, validation on every relevant path, or an actual external
  invariant. A false acknowledgement is an unsound implementation of that
  wrapper; the compiler cannot verify arbitrary native claims.
- When documenting an unchecked native call, name the operation, the
  library and version, and what the author vouches for, including what
  the library keeps. Account for subsequent uses of returned objects.
  Each further unsafe call requires its own acknowledgement. A step without a
  place in the source to acknowledge it, such as an automatic release, a
  conversion or a step of a loop, cannot have a condition.
- An API requiring a precondition of its **caller** must expose it in its
  contract. It cannot be stored in an unrestricted function type. Core
  source code uses the permission locally inside an audited safe wrapper or
  calls a contracted external operation directly with acknowledgement. No
  user-defined blanket trust attribute. Unsafe calls, contracts and sites
  are discoverable in checked source for review, not runtime metadata.

### Why one address check is not enough

Suppose `readWord` requires a readable, aligned, live four-byte region
until return. Testing alignment alone still permits a dangling address.
A safe call needs a live backing owner, sufficient initialized storage,
the right access and a stable address for the call. If the callee keeps
the address, a call-duration loan cannot suffice. Transfer ownership or
use a typed owner of the outstanding operation whose lifetime and completion
retain the permission. There is no rule that makes a bare number an address,
a guard immortal or a callback safe to retain.

### Provider-side obligations

**Loading is not a call.** Importing a native file must not perform observable
application work, including through its dependencies, native loader hooks
or type initialization. Loading code and preparing private, unobservable
implementation data are permitted. Opening a connection, registering an
application callback, starting application threads, writing a file or
printing a message is not. Expose meaningful initialization as an explicit
operation with the ordinary effect and failure contract. Do not defer it to
first use, insert a startup call or intercept the loader.

What an installed library of the platform, such as an npm package, does while
it is loaded is outside the promises of the language, because no package states
it. It is loaded before `main`, and an import of types alone does not load it. It
cannot reach the program then, and an error while loading ends the program
before `main`. ([The rules for native libraries](../handbook/modules/native-files.md))

The author of a native file must guarantee this for the selected implementation, version,
dependencies and execution profile. Require corresponding conformance
evidence, including an import-only run in a fresh process. A silent run alone
cannot establish absence of all external effects. A missing guarantee or
observed violation prevents admission of that binding; it does not invalidate
the source language program. Neither the checker nor the target analyzes or
executes arbitrary provider code to infer trust during compilation.

- Confirm platform widths, signedness, layout, alignment, calling convention,
  symbol, parameter passing, result, error translation, exceptional unwinding
  and pointer stability at the actual boundary. Never assume a platform
  `int` is a Tsonic `int32`. An unavailable target provider gives a target
  diagnostic with the exact use, not a synthetic result.
- Source promises do not establish that native handles are cheap to copy,
  that aliases cannot exist, or that a wrapper can be erased. Require
  compiler-understood native guarantees for those decisions. No package
  whitelist, trait-name optimization or compensating reflection.
- Arrays and lists are language forms. A mutex, control block or index
  wrapper is an ordinary package class. The [catalog](LANGUAGE.md#names-of-the-language)
  is exhaustive. No compiler or target identifies a class by spelling.
- A JS target requires a real supported module with exactly compatible
  observations or a verified binding. A C symbol does not imply a Node
  extension. No runtime discovery, native library downloader, marshalling
  framework, generated unsafe pointer casts or automatic platform fallback.

See the [study](../architecture/portability-study.md) for local probes of boundaries and the
[required observations](../../tests/TESTING.md) for the adverse cases.
