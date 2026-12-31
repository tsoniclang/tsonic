# 6B. Native and machine boundaries

## 1. Resolution

Use one link for each demanded external application. Match the exact declaration, closed signature and selected native item. No import prefix, marker spelling or class name selects an operation. A conflicting recipe or missing implementation fails at the first reached site. The command and Rust API use the same selection.

The checked external or type carries any instruction required by its representation. Part 9 owns device refusal. Use the packed layout for vectors, initialization evidence for unfilled memory and section 2 for pointer operations. For `task.suspend` use [part 5](05-tasks-and-threads.md#15-stored-task-and-same-executor-suspension). Convert and claim the original failure via the external ids of the driver. Resolve `target.linux` under the selected build system.

All other services, including process and thread slots, waits, timers, diagnostics, descriptors, job submission, raw allocation and slice projections, are ordinary source methods and contracted native calls. Retain the actual backing for a projected slice. Check layout before allocation and free with the same allocator and layout. The caller proves exclusive access to writable ranges and valid initialization of every readable element.

### Packed numeric lanes

The selected `simd.Packed<T,N>` type names `tsonic_runtime::slice::Packed<T,N>`,
a Rust fixed array alias with the same scalar alignment, element order and byte extent.
Use both arguments of the closed type. The source mask already supplies byte lanes.
Arithmetic, including rounding and reduction order, remains in the selected source.
The numeric array is bitwise copyable. Check Copy and Clone at the selected
role against the closed lane representation and the source copy permission.
The const length contributes no value or trait obligation. A private provider
of an unrelated external type must still supply its own trait evidence.

| Role | Representation and transfer |
| --- | --- |
| simd.pack and simd.lanes | Copy the numeric array in either direction. Convert the empty language array to or from a zero-length native array. |
| simd.load | Copy the first complete fixed chunk of the source suffix. |
| simd.store | Replace exactly that chunk in the exclusive destination. |
| simd.gather | Build a fixed result in position order. Repeated positions remain repeated. |

At zero extent load and gather return the empty value and store does no work.
No address is formed for the transfer. The source owns range checks or the
explicit unsafe caller obligation. The three bridges use safe Rust slice
primitives with no Tsonic test instrumentation, erased types or retained pointers.
Keep acceleration and code generation evidence separate from functional tests.

### Unfilled storage

A Plain element is a number, a fixed array, a record or a Plain class of
such parts, so each one has a zero value that ordinary Rust can write.
Both roles use that value and need no unsafe operation.

| Role | Rust operation |
| --- | --- |
| memory.list | Create an empty `Vec`, call `try_reserve_exact` for the exact extent and turn its error into the failure of the call. Then `resize_with` the zero value. The value is made in place for each element, so it needs neither Clone nor a pass over a second buffer. |
| memory.array | The zero value of the fixed array. |

`filled` in `src/emit/values/constant.ts` builds the zero value. It
recurses through the fields of a record and of a Plain class. A type
without such a value is refused at the external.

## 2. Explicit addresses

Use `core::ptr::NonNull<T>` for `pointer.Pointer`. It preserves
provenance, copies independently of T and is neither Send nor Sync.
Only the address operations below need this representation. Keep the
ordinary list, allocator policy and ownership protocol in source.

| Role | Rust operation and proof |
| --- | --- |
| pointer.address | Use NonNull::from on the actual read or mutable slice, then cast to its element pointer. Preserve the offset and the aligned non-null empty address. A read view gives no write permission through the pointer, casts or forwarded views. Keep the source alive and stable throughout use. |
| pointer.copyPrefix | Use a non-overlapping element copy over the initialized disjoint prefix. Both ranges have the same T. |
| pointer.offset | Use element displacement with provenance, including negative offsets and one past. Zero-sized elements keep their address. |
| pointer.read | Read a complete initialized Plain value from the live aligned address. |
| pointer.write | Obtain the entire new Plain value before the raw write. If the value arrives as a loan, read its bytes with `core::ptr::read` in the same expression. A Plain element is its bytes, also when its native struct does not implement Copy. Never read the destination as part of replacement. |

In `src/selection/arguments.ts`, the selected representation proves
PartialEq and Clone for this handle independently of T. Keep the
ordinary bounds and retention checks on every user of that handle.
Record only the exact sites under row 24 in `test/architecture/approved.tsv`.

Only the checked source condition authorizes the raw caller operations.
Use a local safety argument for allocation. Limit every Rust unsafe
block to the operation that requires it. Preserve the checked call
origin and exclusive access when turning a returned slice into a loan.

## 3. Evidence

`test/selection/runtime.test.mjs` uses renamed declarations, missing
and conflicting providers, and ordinary declarations with the same
spelling. Check closed methods, explicit caller conditions, the
absence of file requirements and the emitted native target. Test
allocation, prefix transfer, displacement in both directions, an
empty block, aliased replacement, both slice bridges and failure on
an impossible layout. Check that a pointer cannot cross threads.

## 4. Publication of native declarations

For ordinary native bindings the reader must finish dependency selection
before publishing any module. In `reader/shapes.ts` generate one
declaration and one storage field per projected wrapper identity within
a crate. In `reader/describe.ts` retain that home when requests grow.
All other modules refer to the same declaration. In `reader/links.ts`
retain the public path of a checked forwarded type separately from its
definition. A reexport neither clones a declaration nor makes a private
module importable.

In `command/describe.ts` propagate omitted requirements along the
checked type dependencies before publishing references. A member that
requires an omitted trait gets an omission with the original reason.
Keep its owner and the other usable members. Never publish a reference
to an omission or let the absence of a required member change a type's
storage. Keep unrelated declarations intact. Test two modules using the
same wrapper, a required trait with an unrepresentable input and a
reexport whose defining module is private in the standard library.
`reader/forms.ts` recognizes the canonical standard I/O error in its
defining crate as well as its public path.

## 5. Selected failures

Preserve the native identity through a conversion, including category, code and message. [Part 3](03-loans-and-releases.md#native-failures) owns rethrow and end collisions. Keep the exclusive claim grant until the selected claim call has returned. Access to other detail is ordinary code.

## 6. Change of pointer element

For the checked pointer.cast binding, use the closed element of the
result Pointer and emit the safe NonNull cast on the receiver. There is
no pointer arithmetic, load, allocation or runtime type test. Preserve
the address, provenance and restrictions of the original pointer. The
caller must establish validity and alignment for each subsequent unsafe
access. Check a cast in both directions and an unrelated method of the
same spelling. Shared enforces the Plain bounds.

## 7. External argument evidence

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `WriteEffect.None` | `observe(x)` | External normalWrite and failureWrite separately | `read(&x)` |
| `WriteEffect.Contents` | `bump(p)` | External normalWrite and failureWrite separately | `edit(&mut x)` |
| `WriteEffect.Replace` | `reset(x)` | External normalWrite and failureWrite separately | `Apply the declared replacement on its actual outcome` |
| `Condition.AboveMinimum` | `host(n)` | Checked provider precondition | `Discharge the stated minimum precondition before linking the call` |
| `Condition.Residual` | `host(x)` | Checked provider precondition | `provider::read(x)` |
| `AllowedValue.Text` | `host("a")` | Closed parameter restrictions | `"x"` |
| `AllowedValue.Number` | `host(1)` | Closed parameter restrictions | `1i32` |
| `AllowedValue.Truth` | `host(true)` | Closed parameter restrictions | `true` |
| `External.entry` | `read(x)` | mayFail and returns | `provider::read(x)?` |
| `External.execution` | `await read()` | executionMayFail | `t.wait().await` |
| `External.close` | `for (const x of source()) break` | closeMayFail | `task.close()?` |
| `External.retention` | `register(cb)` | Retained input and callback rules | `register(callback)` |
| `CallRule.later` | `register(cb)` | Liveness beyond return | `register(callback)` |
| `CallRule.overlapping` | `visit(cb)` | Concurrent permission | `visit(callback)` |
| `CallRule.refusal` | `visit(cb)` | Sourced limitation | `no call at a refused site` |
| `CallRule.kernel` | `launch(kernel)` | Device role, access and feature | `no Rust for launch(kernel)` |
