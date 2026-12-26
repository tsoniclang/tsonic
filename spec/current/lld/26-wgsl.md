# 26. Shared WGSL translation

The optional WGSL translator belongs to tsonic. Rust host integration is a proposal. The GPU package has no C# target, so ordinary package selection rejects that import. Part 25 decides which kernels are legal and publishes their closed instances. This part decides whether a selected instance has a faithful [WGSL](https://www.w3.org/TR/WGSL/) implementation. It introduces no language rules. Neither the compiler front end nor another target imports this component.

## 1. Files

Paths are relative to `src/` and omit `.ts`.

| File | Owns | Excludes |
| --- | --- | --- |
| wgsl/index | Requests, results and public entry points | Provider discovery |
| wgsl/profile | Provider capabilities, links and validator interface | Loading installed packages |
| wgsl/types | Device representation and capture decoding | Choosing transfer offsets |
| wgsl/values | Projected places, constants and loan targets | Proving loan validity |
| wgsl/selection | Closed calls, guards, fragments and dependencies | Source reachability and feature inference |
| wgsl/layout | Byte layout, views and binding requirements | Host memory layout and allocation |
| wgsl/tree | Typed declaration, statement, expression and place rows | Source syntax and host trees |
| wgsl/body | Selected blocks, local declarations and fixed calls | Host cleanup |
| wgsl/construction | Transfers, loan scratch, aggregate construction and union widening | Source ownership proofs |
| wgsl/control | Tests, bounds, loop exits and returns | Source reachability |
| wgsl/numbers | Integer checks, native floating operations and conversions | Changing numeric policy |
| wgsl/memory | Address spaces, checks, scratch and atomic access | Proving source loans |
| wgsl/faults | Note protocol and site table | Waiting for completion |
| wgsl/validate | Representation checks and validation of selected shader combinations | Rechecking source legality |
| wgsl/print | Stable fragments and generated ranges | Choosing operations or writing files |

## 2. Interface and tree

- `Request` holds the checked Program, KernelLaunch identity, provider profile, resolved device links and project budgets. A profile describes guaranteed and optional operations by type, semantics, extension, stage and limits, reserved bindings and available binding ranges. It describes a provider contract, independent of the build machine.
- A `Link` gives the external identity and overload, checked shader input identity, symbol, signature, address spaces, context and site parameters, fixed callback positions and dependencies. The profile carries resolved links, resource facts, type encodings and the translation budget. The backend resolves native files and records inputs. Never execute a provider to find a link or infer a role from a library name.
- `Shader` holds entry, fragments, a selection table, layouts, bindings, dispatch requirements, sites and ranges. Each selection row holds a query and two successors or a leaf with ordered fragment ids, enables, requirements, active accesses and resource totals. Share identical subtrees. A complete validated module may occupy one shared fragment. One fragment has an id, dependencies and UTF-8 text. A range maps a half-open byte interval within a fragment to instance, operation and origin or native input span. A site has a dense one-based id, origin, call chain, fault kind and optional literal.
- `Restriction` gives the failed requirement, operation or capture, origin, call chain and remedy. Return no partial shader. The backend supplies the target diagnostic code.
- A tree owns indexed tables. A declaration has identity, type, origin and a struct, constant, override, resource or function body. A function has typed parameters, result and block. Blocks hold ordered statements for locals, stores, calls, branches, switches, loops with continuing blocks, exits and barriers. Expressions hold type, origin and literal bits, local, field, index, constructor, conversion, operator or call with ordered operands. A place retains address space, access mode, root, projections and the bound result for each checked projection. A side effect occupies one statement. Name rows by stable ids.

## 3. Translation

`translate(request, validator)` returns Shader or Restriction. Both check and build perform the same translation without an adapter. Check discards the result.

1. `select(request)` starts at the launch's device entry. Follow `calls(operation, 0)` for a direct or fixed call and `calls(operation, input + 1)` for each invoked callback. Use matching functions, closure build key zero, values(slot, 0) and binding chains ending at zero. Keep the host instance independent. Expand environments in capture order, including repeated values. A fixed identity selects code, never the actual capture data.
2. Read plan queries, guarded requirements and accesses, checks.choice and checks.literal. Follow outer guards with polarity to zero. Exclude infeasible paths before collecting declarations, cycles or extensions. Key fragments by closed instance and answers they depend on. An excluded instruction must be absent from the assembled module. A shader conditional cannot hide it. Bound selection and validation by the project budgets.
3. `layout(type, encoding)` returns the stable transfer layout below or a restriction. `lower(selection, layouts)` builds the tree. Pass the invocation context to helpers. Preserve verified tests, operand order, places, scopes, fixed construction, completion, unpacking and exit destinations. Continue executes the selected loop's step. Materialize effects before reusing a value. Keep constants in the selected module.
4. `validate(tree, profile)` checks types, address spaces, access, limits, closed call order, link signatures, binding uniqueness, required enables and WGSL control uniformity including linked helpers. Validate each distinct complete selection, including the actual linked text and generated entry, against the provider's WGSL dialect. `print(tree)` returns fragments and ranges. Validate assembled text before returning it. Translate validator offsets through concatenation boundaries and ranges. Preserve a native span and its caller for a linked failure.
5. The backend embeds `kernels/<launch>/<part>.wgsl`, selection data and source tables. Its adapter evaluates host arguments once in verified order, snapshots captures at submission, resolves queries, checks the selected requirements and binds actual views. Cache by device, selected code and links, entry, layout, group dimensions and shared extents. Exclude ordinary capture values. The provider validates the concrete pipeline before enqueueing, retains allocations and staging through completion and unwinds preparation on failure. No host loan crosses submission.

## 4. Layout and access

A layout records logical type, encoding, size, alignment, array stride, field offsets, arm layouts and native leaves. Use little-endian bytes. Compute with checked wide arithmetic. Round each field start up to its alignment and round aggregate size up to the largest alignment. Array stride is the aligned element size. Repeat vector elements in index order even for non-native vector widths. Keep this transfer layout invariant across specializations, uploads, copies and readback.

| Value | Encoding |
| --- | --- |
| Numeric | Declared bits in 1, 2, 4 or 8 bytes with natural alignment. Keep storage independent of arithmetic support. |
| Record or Plain value class | Fields in declaration order, zero padding. No host pointers or native padding. |
| Capture boolean or alternative | Zero or one in a 32-bit word, or a 32-bit arm ordinal followed by payload aligned for the largest arm alignment and sized for the largest payload. Clear unused bytes and decode only the active arm. Neither is a Plain buffer element. |
| Encoded native value | Binding reference and provider fields from its link. Visit nested fields, array elements and active arms recursively. No handle bits in shader data. |

Represent packed storage as 32-bit words. Align the physical end to four bytes and satisfy the provider's binding alignment separately. A zero count stays zero even with a dummy backing. For a byte followed by a 32-bit integer the offsets are 0 and 4 and stride is 8. Two adjacent 16-bit elements share one word. Direct typed transfer requires equal size, stride, alignment, byte order, initialization, validity and lifetime.

A binding records group, slot, role, access, layout, minimum byte size and alignment. Reserve separate capture and fault storage. A view carries allocation identity, device, first element and count. Resolve active plan.fields paths against actual captures. Check device, offset, extent, products and binding limits before narrowing. Compare half-open byte ranges within each allocation. Reject ordinary read overlapping write or cells. Coalesce aliases onto one compatible binding using relative offsets. If alias identity varies, select a compatible binding arrangement before pipeline creation. Keep one representation even for disjoint views sharing a physical word.

Use atomic words throughout potentially contested storage, including group memory and neighbouring packed writes. Read atomically and retry masked weak compare/exchange against the latest word, preserving unrelated bits. Multiword ordinary reads may mix valid Plain pieces. A whole atomic update must cover the entire element in one operation or equivalent retry and return the old value. Never split it. Private arrays belong to one invocation. A shared site belongs to one closed operation per group across repeated visits. Include dynamic room extents and aligned shared totals before pipeline creation.

## 5. Execution and checks

Check dimensions, products, group storage and device limits before dispatch. Coordinates and flattened indices are uint32 with x fastest. Keep explicit groups intact. For each, eachPlane and eachSpace with group participation use divisors of every nonempty extent. Only independent invocations may return early outside the requested extent. Empty work preserves queue order. A group barrier orders both storage and workgroup accesses within that group. Collectives preserve participation and fixed combiner order. Use the active invocations and the actual subgroup size.

Use native WGSL float32 arithmetic and builtins. Use native float16 with the shader-f16 feature and the f16 enable directive. Do not emulate floating arithmetic or require bit agreement between devices. The GPU package chapter describes the accuracy of each operation and the limits on exceptional values. Keep float-to-integer range checks before conversion, widening a half to float32 for the check.

Keep integer widths through sign extension, narrowing and shifts. Apply the verified overflow mode, including signed minimum divided by minus one and its zero remainder. Test the divisor and conversion range before operating. Float division by zero is not an integer fault. A storage format alone proves no arithmetic semantics.

Evaluate an index once. Save each Bound result at its dynamic evaluation under the closed instance and operation designated by ElementStep.bound. Carry it along projections, loans and calls. Never reuse a later check of the same index. Omit only proved or explicitly unchecked source checks. Branch before deriving an invalid address or quotient. Eager select evaluates both arguments.

A failed read, integer division or conversion yields zero, a failed write has no effect and a failed part is empty. A failed loan uses fresh zeroed private scratch for that projection's lifetime. Keep changes local to the scratch. Carry validity and index and branch at the access if pointer spaces differ. Never duplicate a call or barrier.

Use Bound.check(test) for each designated access. A test build restores the acknowledged check.

Use the selected instance's noted site and the supplied devicePlace for native checks. Reserve four zeroed little-endian atomic u32 words per launch. Claim word zero with a one-based site id, retrying a spurious compare-exchange failure. The winner stores global x, y and z in the other three words. The immutable site supplies kind, origin, call chain and literal. Literal failure retains its message. Continue to later synchronization. The provider reads after completion, reports the first outstanding fault at a covering wait and retires the note before reuse. Failed output is unspecified.

## 6. Refusals

Keep KERNEL01 through KERNEL06 with part 25. Missing or ambiguous native links use RUST_LINK. For each static restriction below issue RUST_KERNEL at the responsible use. A provider may exclude an optional path only when its feature answer rules it out.

| Selected requirement | Refuse when |
| --- | --- |
| Recursive calls | A cycle remains in the selected device call graph. |
| Local loan or aggregate | No legal address-space representation, fixed extent or faithful scratch access exists. |
| Group synchronization | No equivalent uniform control validates. A source acknowledgement cannot waive shader validation. |
| Intergroup fence | The operation needs ordering across groups within one dispatch. Group barriers cannot implement it. |
| Wide integers, floating formats, conversions or math | The selected operation requires float64, bfloat16 arithmetic, unavailable integer width or a missing device operation. Native floating accuracy is never a reason for refusal. |
| Atomic or packed update | Width, ordering, alignment or coherent alias access cannot be expressed. |
| Waves, tiles or printing | Required subgroup operations, matrix behavior or observable output lack a complete provider implementation. |
| Shader or resources | A fixed limit is exceeded or the complete linked module fails validation. Map to the responsible declaration or call. |

Missing adapter features, dynamic overlap, invalid dimensions and device-specific limits give a launch Error before submission. A checked device fault reaches the wait. Never substitute CPU execution. Temporary target incompleteness uses the target's development refusal.

## 7. Offline validation

Validate offline with Naga 29.0.3 with wgsl-in. Pass the selected requirements alongside the shader text. Parse each complete selected module and validate it with all validation flags and only the allowed capabilities. Report UTF-8 byte offsets. Map each refusal to its source operation or native input and caller. Keep this tool in the compiler distribution. It needs no device.

## 8. Evidence

Compare generated fragments, layouts, requirements and mapped sites for identical requests. Exercise both feature answers, nested fixed captures, recursive and unreachable helpers, multiple callbacks, a bad native span and every refusal above. Check golden bytes for nested alternatives, narrow signed elements, padding, empty views and non-native vectors. Race neighbouring packed writes and check old atomic values. Test a failed loan followed by another bound on the same index, a fault before a barrier, non-divisible extents, failed wait then reuse, and host mutation after submission. Separate offline validation from provider execution. Version 0.2.0 had no shared WGSL component.
