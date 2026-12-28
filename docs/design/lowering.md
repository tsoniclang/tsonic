# Lowering the checked program to Rust

Use the checked program and the published target queries. A row below selects a Rust form under its stated conditions. Apply the enclosing rules for evaluation, rights, effects, cleanup and layout to every row. The Rust column shows a fragment, a selection rule or a boundary where no code runs. Names in examples stand for the selected declaration. A missing optional grant keeps the more general **safe** form. Missing required evidence is a compiler defect.

## Safety boundary

Each generated tree and each runtime tree begins with `#![forbid(unsafe_code)]`. The crate root of a wholly safe program is such a tree. No descendant can lower the lint. Compile the real crate, including macro expansions. Check dependencies, build scripts and linked implementations independently. Use standard Rust and native Rust libraries.

Only a written decision of Jeswin, Claude and Ada can authorize a specific unsafe operation. An approved boundary is a separate sibling module tree or crate. It is never a child of a forbidden tree. Keep the smallest checked interface in front of it. Document the exact instruction, external requirement, preconditions, proof owner, failure consequence and negative test. A native contract or source acknowledgement alone gives no internal permission. If a safe representation cannot preserve a required capability, stop that implementation and refer the concrete case to core. Never make the source program illegal or change its result to satisfy Rust.

The two authorized boundaries are distinct.

* A deliberate device or address operation or a declared C call may use the required native instruction after checking its contract. A fixed C name permits only the required `#[unsafe(export_name = ...)]` on the verified ABI export. Neither grants an unsafe implementation of an ordinary library operation. Keep the implementation of the exported function in the safe tree.
* Only the exact indexed operation selected by an acknowledged source Bound, as in `unsafe(() => xs[i])`, may use unchecked access in an ordinary build. Keep that access in its own boundary. Prove the connection to that single selection and keep the caller's obligation explicit. In a test build use the checked access. Every other index stays checked, including other indices in the same expression. Preserve evaluation, rights, width and the failure site wherever a check remains.

### Approved cases

These are the Rust decisions in the common register `12-lowering/unsafe-exceptions.md`. Keep their wording identical for comparison in [part 8](lld/08-tests.md#safety-checks). The fixed name additionally requires a unique symbol. An unsafe provider declaration alone grants no case.

| Language | Where | Limit |
|---|---|---|
| Rust | row 24: device, given address, declared C call | asked for by the program or an exact required boundary, small part of its own, proof beside it |
| Rust | row 24: fixed C name, attr(cname("score")) | one attribute on an isolated entry, only scalars, cannot fail |
| Rust | row 24: unsafe(() => host()) for a native unsafe fn | the user writes unsafe around exactly this call, the linked declaration carries its safety premise, only the invocation stands inside; Ada A-2221, Claude, Jeswin by the standing yes for deliberate unsafe |
| Rust | row 25: unsafe(() => xs[i]) | exactly this index, ordinary build only |
| Rust, tests only | test/support/heap.rs, allocator that finds memory errors | one file, never in a product or package, layout proof and negative tests; Ada A-2227, Claude, Jeswin by the standing yes for what Rust itself requires |

| Rust for Mojo | host:fs.rename | two read-only path ranges, status only (files decision below) |
| Mojo and C# | host:fs.statNumbers | one path and follow flag, fixed stat output including device, inode and times (files decision below) |
| Mojo and C# | host:fs.directoryPage | one enumeration, return token and length for all names and kinds (files decision below) |
| Mojo | host:fs.readLink | one stored target, return token and length (files decision below) |
| Mojo and C# | host:fs.take | live result token and exactly sized exclusive caller range, copy once and retire (files decision below) |
| Mojo and C# | host:fs.release | retire a live result token without copying (files decision below) |
| Mojo and C# | host:fs.removeEntry | force suppresses absence only, no traversal of a replaced link (files decision below) |
| Mojo | host:fs.truncateFile | path and checked nonnegative length (files decision below) |
| Mojo | host:fs.changeMode | path and permission bits only (files decision below) |
| Mojo and C# | host:fs.changeOwner | path, checked owner, group and final-link policy (files decision below) |
| Mojo | host:fs.changeTimes | open referent only, no link times (files decision below) |
| Mojo | host:fs.copyContents | both files open, check device and inode before truncation (files decision below) |
| C# | host:fs.create_dir | exclusive creation of one directory for makeFolder and makeTemporary (files decision below) |
| C# | host:fs.makeHardLink | two borrowed paths, standard hard link (files decision below) |
| C# | host:fs.removeFile | unlink final entry, report absence (files decision below) |

The files decision covers only these named callers and their matching generated entries under [part 7 §8](lld/07-command.md#8-the-private-file-service). Each entry permits one isolated export attribute, a slice for each nonempty checked input and a mutable slice only for fixed output or exact take. Retain no address. No caller acquires a general native call permission.

## Selection rules

1. Use a place for an immediate observation or update. Read the old value before the right side. Save each selected index and check it at the specified step. On failure of the right side do not write. At replacement follow Install even when an old end fails if that route requires it.
2. Use references for lasting loans. Form a call reference to the exact selected field when the supplied use interval ends there. Keep an earlier evaluation point unless placement permits delaying it. Save a selector under the same backing and rights if an intervening operation separates selection from access. No second analysis of source aliasing.
3. Use Rust moves and locals for construction. Use `Option::take` for a conditional outstanding duty when Rust's own move tracking cannot express the required end. Keep each installed field separate until completion. On failure consume only installed parts, backwards. Keep following each FailedEnd, including subsequent failures that replace the pending error.
4. Use an item, closure or `impl FnMut` for a statically known function. Choose `Fn` or `FnOnce` when appropriate. Keep a borrowed capture as a reference. Use `Cell` only for shared access to a copyable cell and `RefCell` only for required dynamic interior access with a proved nonconflicting interval. A boxed trait object requires a stored or mixed concrete shape. Fallible ends use explicit typed methods.
5. Use a value or reference for ordinary ownership. Choose `Rc` and `Arc` for Shared by the published crossing answer. End via `into_inner` on every strong consuming path. The final owner delivers any cleanup error. Native atomics use the selected width and ordering. Track lock ownership only where reentry has not been excluded.
6. Borrow text as `&str`. Keep an owned `String`, a literal as static text, and a shared source with checked offsets only where a copy, position or retained range must keep the bytes alive. Validate foreign bytes once on entry. No rescanning a valid string. Keep growth amortized and retain a checked prefix through failure.
7. Await directly when the call starts exactly at the wait and all close and error routes agree. Otherwise start at Call, pin a contained pending future locally, and keep a delivery or explicit close path. Box only stored, recursive or handed-on frames needing stable indirection. No target inference of readiness. Without a shared answer use the full possibly pending form.
8. Use `HashMap` or `HashSet` only when checked facts exclude observing order, including cleanup. Otherwise use the ordered representation in part 2. Keep vacant ranks and compact at a structural change. Never shift remaining entries per removal. Select a helper only for a stated extra obligation.
9. Use `for` for a granted traversal with equivalent step, exits and cleanup. Use `while` only with the shared header grant and equivalent continue semantics. Otherwise keep the checked loop with a break. Label only outer exits, a real step or a required continuation.
10. Name functions, modules, types, fields and bindings from their source declarations. Use the deterministic collision rule of part 1. Nest an ordered producer only under its own grant. Retain a binding for multiple uses, a live duty, a control join or a required evaluation point. Print width-correct constants directly. Keep compiler diagnostics enabled.

## Cases that require a separate proof

| Program | Safe form and required evidence |
|---|---|
| `const r = head(p); move(p); use(r)` | No independent reference into a moved ordinary owner. Preserve the source rejection for a live conflicting move. For a checked mobile bundle carry the selection with its backing and reborrow on access. Never substitute a copy. |
| `edit(m[k], m[j])` | Reuse the two granted ranks. Borrow both slots together via `get_disjoint_mut` with no intervening structural mutation. For one rank use `get_mut` and inspect presence. No new whole-map loan beside a live element. |
| `end(node)` with unlike recursive children | Use one typed work enum per closed recursive group. Pop the owner, run its hook, move the child jobs onto a Vec in reverse execution order. Use an iterative cursor for a chain. Keep the last failure. |
| `using g = gate.lock(); await f()` | Preserve the checked guard and thread through close. A thread-owned guard rejects a second lock by its owner before blocking. Track the specified owner identity through task switches. Never infer another thread from another task. |
| `for await (const x of stream) break;` | Close the pinned active child first. Resume the retained offer, cleanup and finalizer routes and deliver the last close failure. Dropping the future alone loses that outcome. |
| `attr(cname("score"))` | Check signature, uniqueness and linkage in part 2. Isolate the fixed name on the export only. |

## Row conventions

The source examples identify the checked distinction. Infallible fragments assume the corresponding path is possible and omit unrelated cleanup. A helper with `?` denotes propagation only when the failure route goes straight to the caller. Otherwise bind the error and run the selected work. An explicit end may be ordinary destruction only when its position, effect and order agree.

For collections keep the language count representable before every growth. For indexing, slicing, insertion, exchange and split, evaluate arguments and the specified checks once in order. The native method follows success. No Rust panic can replace a source failure. Preserve the checked failure site even when a provider returns an error.

A type, subject, state or origin row can constrain another row without emitting any standalone text. The table uses the closed grammar in shared part 0, including the position of each alternative. `ClassType`, `RecordType`, `UnionType`, `Signature` and `LibraryType` use the class, record, union, function and individual library rows. `Wildcard`, `SelfType`, `Variable`, `ConstructorType`, `StaticCalculation`, `Application`, `OpenNumber`, `OpenCompute`, `Quoted`, `OpenTarget`, `EvaluationTarget` and `RequirementTarget` resolve before executable output.


## Types

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Primitive.Int8` | `n: int8` | Domain, signed width and scalar bits | `i8` |
| `Primitive.Int16` | `n: int16` | Domain, signed width and scalar bits | `i16` |
| `Primitive.Int32` | `n: int32` | Domain, signed width and scalar bits | `i32` |
| `Primitive.Int64` | `n: int64` | Domain, signed width and scalar bits | `i64` |
| `Primitive.UInt8` | `n: uint8` | Domain and unsigned width | `u8` |
| `Primitive.UInt16` | `n: uint16` | Domain and unsigned width | `u16` |
| `Primitive.UInt32` | `n: uint32` | Domain and unsigned width | `u32` |
| `Primitive.UInt64` | `n: uint64` | Domain and unsigned width | `u64` |
| `Primitive.Float16` | `n: float16` | Domain, rounding and bit pattern | `F16` |
| `Primitive.BFloat16` | `n: bfloat16` | Domain, rounding and bit pattern | `BF16` |
| `Primitive.Float32` | `n: float32` | Domain, rounding and bit pattern | `f32` |
| `Primitive.Float64` | `n: float64` | Domain, rounding and bit pattern | `f64` |
| `Primitive.Boolean` | `ok: boolean` | Kind and truth bits | `bool` |
| `Primitive.String` | `s: string` | Kind and text value | `&str for a read, String for owned text. A retained range keeps its source.` |
| `Primitive.Absence` | `return null` | Absence constant and type | `Option<Infallible>` |
| `Primitive.Void` | `function log(): void {}` | Signature and absent result slot | `()` |
| `Primitive.Never` | `function stop(): never { throw new Error("x") }` | Result kind and completes | `Infallible` |
| `Primitive.Entry` | `m.has(k)` | Find or Advance position for this collection | `usize for a native cursor, u32 for the checked entry position.` |
| `StaticValue` | `a: int32[3]` | Domain and bits of extent or static argument | `Buffer::<4>` |
| `Class` | `new X()` | ClassLayout, reference, fixed, category Value/Owner/Handle, external and identity | `struct Total { n: i32 }` |
| `InterfaceType` | `const r: Reader = new FileReader()` | InterfaceLayout.requirements and Delivery | `Box<dyn Shape>` |
| `Record` | `const p = { x: 1 }` | RecordLayout field positions and modes | `struct Row { x:i32, y:i32 }` |
| `Union` | `x: A \| B` | Alternatives and conversion, including absence | `Option<T>` |
| `Function` | `f: (x: int32) => int32` | Signature inputs, result and ResultBinding | `Function item or closure. A named callable type can use fn(i32) -> i32.` |
| `Library.Array` | `new uint8[32]()` | Element and static extent | `[T; 4]` |
| `Library.List` | `let xs: int32[] = []` | Element, growth and cleanup | `Vec<T>` |
| `Library.Slice` | `xs.slice(1)` | Element, range, access and support | `&[T]` |
| `Library.Index` | `Index.from<3>(i)` | Static bound and successful projection | `u32` |
| `Library.Shared` | `new Shared(x)` | Payload and strong claims | `Rc<T> locally, Arc<T> only for crossing Shared` |
| `Library.Weak` | `s.weak()` | Payload and conditional upgrade | `std::rc::Weak<T> or std::sync::Weak<T> with its owner` |
| `Library.Atomic` | `new Atomic(n)` | Scalar type and selected atomic operation | `AtomicI32 for the selected i32 domain` |
| `Library.Mutex` | `new Mutex(x)` | Protected type and identity | `std::sync::Mutex<T> and the required reentry check` |
| `Library.Guard` | `using g = m.lock()` | Protected right and unlock duty | `MutexGuard tied to the native lock` |
| `Library.Task` | `t: Task<X>` | Inner type, maker, delivery and close | `impl Future with explicit start, result and close` |
| `Library.Sequence` | `s: Sequence<X>` | Item, first request and close | `Iterator with explicit end when needed` |
| `Library.AsyncSequence` | `s: AsyncSequence<X>` | Item, request wait and close | `Pinned producer with request and close` |
| `Library.Error` | `new Error("x")` | Failure carrier and message | `Failure` |
| `Library.Map` | `new Map<string, X>()` | Key, value, entry order and ends | `HashMap<K,V> under an order exclusion, otherwise ordered slots` |
| `Library.Set` | `new Set<string>()` | Key and entry order | `HashSet<K> under an order exclusion, otherwise ordered keys` |
| `Library.Position` | `s.start` | Text value and scalar boundary | `Position` |
| `Library.RegExp` | `new RegExp(s)` | Pattern and flags | `pattern::RegExp` |
| `Library.Match` | `re.find(s)` | Matched text, positions and groups | `pattern::Match` |
| `Library.Unknown` | `Unknown.from(x)` | Closed payload type and projection | `Unknown` |

## Operations and call targets

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Move` | `move(x)` | Place, arm and transferred duty | `let y = x` |
| `Copy` | `copy(x)` | Place, copy permission, implicit or explicit origin | `x for a plain copy, x.clone() only for the selected claim` |
| `Borrow` | `see(x)` | Place, access, view and support | `&a.x` |
| `Write` | `p.x = v` | Taken, view, prefix(write), Replace and replaced | `a.x = v` |
| `Pin` | `a[i] += f()` | Saved path, owner and indices | `Save the index in let i = index() where needed. No content access.` |
| `Unpin` | `a[i] += f()` | Matching hold and final use | `no expression for Unpin` |
| `Arithmetic` | `a + b` | Operator, domain, policy and overflow | `x.wrapping_add(y)` |
| `Unary` | `~n` | Operator, domain and policy | `x.wrapping_neg()` |
| `Compare` | `x === y` | Relation and subject including identity | `a == b` |
| `Not` | `!ok` | Truth operand | `!b` |
| `Convert` | `int32(n)` | Source and target domains, conversion rule and policy | `number::convert(x,site)?` |
| `Bound` | `xs[i]` | Below or Through, fails and acknowledged | `i < n or i <= n, then the specified failure edge. Only an exact acknowledged index has the exception above.` |
| `Find` | `m[k]` | Map, key, misses and fails | `m.get(&k) or a saved ordered position, with the required miss outcome` |
| `Test` | `is<A>(v)` | Place, closed arms and view | `x.is_some()` |
| `Begin` | `const p = { x: f() }` | Incomplete owner, construction and arrival order | `let first = f()` |
| `Complete` | `const p = { x: 1 }` | Matching completed owner | `Row { x:first, y }` |
| `ArrayBuild` | `[a, b]` | Array or list and ordered takes | `vec![a,b]` |
| `ArrayFill` | `new uint8[16]()` | Extent and zero rule | `[0i32; 4]` |
| `Unpack` | `const { x, y } = move(p)` | Layout order and part slots | `let Row { x, y } = row and end omitted parts` |
| `UnpackList` | `const [a, , ...tail] = move(xs)` | Width, named indices, original count and pattern intervals | `xs.into_iter()` |
| `Split` | `const [a, b] = s.split(i)` | Source loan, at, both results and access | `xs.split_at_mut(i) after the checked cut` |
| `ClosureBuild` | `const f = () => x` | Closure identity, ordered captures and inside | `\|x:i32\| x.wrapping_add(x)` |
| `InterfaceBuild` | `const r: Reader = new FileReader()` | Delivery, value, access and inside | `Box::new(x) as Box<dyn Shape>` |
| `Widen` | `const v: A \| B = a` | conversion(widen), possible arms, payload and access | `Some(x)` |
| `Join` | `s + t` | Ordered parts and prefix at a later Write | `key.push_str(&suffix) on a granted unique prefix at Replace` |
| `Call` | `f(x)` | Resolved target, receiver first, prepared inputs and result | `f(a,b)` |
| `Start` | `function* items(): Sequence<int32> { yield 1 }` | Unopened producer inputs, first request and close | `items.start().await` |
| `Background` | `saveReport()` | Task handed to current thread | `t.background(site)?` |
| `Await` | `await read()` | Taken task, result, error, suspension and close | `child.await at the granted wait, handle.wait().await for retained work` |
| `Yield` | `yield item` | Taken item, ready and handoff | `items.give(x,end).await` |
| `Advance` | `for (const i of xs) use(i)` | Source, item and end block | `iter.next()` |
| `Scope` | `{ const x = make() }` | Scope mark, flags, body and exits | `{ let x = f(); x }` |
| `Choose` | `if (ok) f()` | Test, yes and no blocks | `if c { a } else { b }` |
| `Loop` | `while (ok) step()` | Mark, body, step and request | `loop { if !ok() { break } }` |
| `Protect` | `try { f() } finally { g() }` | Body, optional handler and pending finalizer | `match f() { Ok(x)=>x, Err(e)=>recover(e) }` |
| `Leave` | `return x` | Exit tag, result, error or loop identity | `return x` |
| `Instance target` | `read(x)` | Closed application, signature and form | `crate::main::score(x)` |
| `SlotTarget` | `reader.read()` | Requirement position and possible deliveries | `receiver.method(x)` |
| `ValueTarget` | `cb(x)` | Callee slot or constant, known instance, closure, external or unknown, exclusive | `f(x)` |
| `External target` | `hostWrite(s)` | Selected link, ExternalRules, receiver and input rules | `provider::read(x)` |
| `BuiltInTarget` | `xs.add(v)` | Operation, type and ordered arguments. The view is for verification | `xs.push(v) under the growth condition below` |
| `Kernel launch` | `launch(kernel)` | Launch, fixed function, device entry, captures, access and feature plan | `No implementation for device launch. Report the declared target limitation.` |

## Built-in calls

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `builtShared` | `new Shared(x)` | First strong owner | `Rc::new(x) locally, Arc::new(x) when the payload crosses threads. Retain the checked last end.` |
| `builtAtomic` | `new Atomic(n)` | Initial scalar | `AtomicI32::new(n) for this width. Choose the matching std atomic.` |
| `builtMutex` | `new Mutex(x)` | Unlocked payload | `Mutex::new(x) with owner tracking if recursion is possible.` |
| `builtError` | `new Error(s)` | Message | `Failure::new(s, site) to retain message and origin.` |
| `builtErrorText` | `e.message` | Read message | `&e.message for an observation, clone only on a checked copy.` |
| `builtWeaken` | `s.weak()` | Weak claim | `Rc::downgrade(&s) or Arc::downgrade(&s) using the owner's crossing.` |
| `builtUpgrade` | `w.upgrade()` | Atomic acquisition or null | `w.upgrade() never revives a dead owner.` |
| `builtLoad` | `a.load()` | Synchronized read | `a.load(Ordering::SeqCst)` |
| `builtStore` | `a.store(n)` | Synchronized write | `a.store(n, Ordering::SeqCst)` |
| `builtCompareExchange` | `a.compareExchange(x, y)` | Return the observed value once | `a.compare_exchange(x, y, Ordering::SeqCst, Ordering::SeqCst).unwrap_or_else(core::convert::identity)` |
| `builtLock` | `using g = gate.lock()` | Guard and release | `gate.lock() with the checked reentry failure and guard end if reentry is possible.` |
| `builtCount` | `xs.count` | Live count | `xs.len() as u32 under the collection count invariant.` |
| `builtAdd` | `xs.add(v)` | Transfer item at end | `xs.push(v) after preserving the u32 capacity limit. No clone.` |
| `builtInsert` | `xs.insert(i, v)` | Through bound and shift | `xs.insert(i as usize, v) after the supplied through check.` |
| `builtAppend` | `[...xs]` | Extra room and copied source | `dst.extend_from_slice(xs) for plain copies. Preserve each required claim and its failure.` |
| `builtAppendOwned` | `[...move(xs)]` | Extra room and consumed source | `dst.append(&mut xs) for a consumed list. Use extend for a moved array.` |
| `builtPop` | `xs.pop()` | Take last or give null | `xs.pop()` |
| `builtRemove` | `xs.remove(i)` | Check before shift | `xs.remove(i as usize) after the below check. The caller owns the item.` |
| `builtExchange` | `xs.exchange(i, j)` | Check both before change | `xs.swap(i as usize,j as usize) after both checks in order.` |
| `builtClear` | `xs.clear()` | Detach and end in reverse | `xs.clear() for storage alone. Detach and end backwards if any end is observable.` |
| `builtReserve` | `xs.reserve(n)` | Capacity and relocation | `xs.reserve((n as usize).saturating_sub(xs.len())) for total room.` |
| `builtResize` | `xs.resize(n, v)` | Copy fill or end detached suffix | `xs.resize(n as usize,v) for plain values. If the fill is lent, copy it per new element. Detach a shrinking suffix before observable ends.` |
| `builtPart` | `xs.slice(i, j)` | Checked read interval | `&xs[i..j] after checking both ends then their order.` |
| `builtPartToChange` | `const s: mut<Slice<int32>> = xs.slice(i, j)` | Exclusive interval | `&mut xs[i..j] under the same checks and exclusive right.` |
| `builtMap` | `new Map<string, X>()` | Key and value types | `HashMap::new() only with a shared guarantee that order is unobservable, otherwise ordered slots.` |
| `builtSet` | `new Set<string>()` | Key type | `HashSet::new() under the same order guarantee. Preserve the stored key when insertion fails.` |
| `builtGet` | `m.get(k)` | Copy or null | `m.get(&k).cloned() for a copy. Follow the selected copy effect.` |
| `builtPut` | `m.set(k, v)` | Keep rank, dispose duplicate key and replace old value | `m.insert(k,v) for ordinary replacement. Keep rank, stored key and previous value's end when observed.` |
| `builtReplace` | `m.replace(k, v)` | Return old value or null | `m.insert(k,v) returns the old value. Never release a returned owner.` |
| `builtTake` | `m.remove(k)` | Detach and end key | `m.remove(&k) for an ordinary key, remove_entry when the stored key owes a separate end.` |
| `builtInclude` | `set.add(k)` | Duplicate duty and boolean | `set.insert(k) returns presence change. Preserve duplicate key disposal.` |
| `builtExclude` | `set.remove(k)` | Stored key duty and boolean | `set.remove(&k) or take if the stored key owes a separate end.` |
| `builtFound` | `m.has(k)` | Presence of the one Find result | `m.contains_key(&k) for presence alone. Reuse a saved Find result without a second lookup.` |
| `builtJoin` | `parts.join(",")` | Text parts and separator | `parts.join(separator) for strings. Use checked joined length when growth could exceed the limit.` |
| `builtIsEmpty` | `s.isEmpty` | Empty text | `s.is_empty()` |
| `builtByteCount` | `s.byteCount` | UTF-8 byte count | `s.len() as u32 with the checked byte limit.` |
| `builtCharacterCount` | `s.characterCount` | Scalar count | `s.chars().count() as u32 counts scalars.` |
| `builtCompare` | `s.compare(t)` | Scalar ordering | `s.cmp(t) mapped to the specified negative, zero or positive result.` |
| `builtContains` | `s.contains(t)` | Search | `s.contains(t)` |
| `builtStartsWith` | `s.startsWith(t)` | Prefix | `s.starts_with(t)` |
| `builtEndsWith` | `s.endsWith(t)` | Suffix | `s.ends_with(t)` |
| `builtSplit` | `s.split(t)` | Reject empty separator | `s.split(t) after separator validation. Retained pieces keep their backing.` |
| `builtReplaceAll` | `s.replaceAll(t, u)` | Reject empty search | `s.replace(t,u) when empty-needle and size rules agree. Apply the specified separator failure first.` |
| `builtTrim` | `s.trim()` | Language whitespace | `s.trim() if the whitespace sets agree, otherwise trim_matches with the specified predicate.` |
| `builtUpper` | `s.upper()` | Uppercase table | `s.to_uppercase() for the matching Unicode version. Use the specified mapping otherwise.` |
| `builtLower` | `s.lower()` | Lowercase table | `s.to_lowercase() with the specified context and Unicode version.` |
| `builtToBytes` | `s.toBytes()` | UTF-8 encoding | `s.as_bytes().to_vec() for an owned byte list.` |
| `builtStart` | `s.start` | First boundary | `Position at byte zero retaining the source.` |
| `builtEnd` | `s.end` | Final boundary | `Position at s.len() retaining the source.` |
| `builtFind` | `s.find(t, p)` | Optional start, same text | `s[from..].find(t) after position validation. Rebase a found index.` |
| `builtFindLast` | `s.findLast(t)` | Last position or null | `s.rfind(t) and retain its source on success.` |
| `builtSlice` | `s.slice(p, q)` | Same text and ordered positions | `&s[i..j] after both origin checks and order. Keep a range if retained.` |
| `builtOffset16` | `s.offset16(p)` | Checked UTF-16 offset | `s[..i].encode_utf16().count() after checking p.` |
| `builtAt16` | `s.at16(i)` | Valid boundary or null | `Use char_indices and len_utf16. A split surrogate has no position.` |
| `builtAfter` | `p.after(t)` | Match and advance | `Advance by the matching needle length only when the suffix starts with it.` |
| `builtNext` | `p.next()` | Next scalar boundary | `Advance by the next scalar length or return None at end.` |
| `builtPrevious` | `p.previous()` | Prior scalar boundary | `Use char_indices().next_back() on the prefix or None at start.` |
| `builtCode` | `p.code` | Scalar or null | `Read the next scalar as u32 or return None at end.` |
| `builtParse` | `int32.parse(s)` | Selected domain or null | `s.parse::<i32>() when the radix, grammar and overflow behavior agree, otherwise number_text::parse.` |
| `builtFromCode` | `string.fromCode(n)` | Valid scalar or null | `char::from_u32(n) with the specified invalid scalar result.` |
| `builtFromBytes` | `string.fromBytes(bytes)` | Valid UTF-8 or null | `String::from_utf8(bytes) once at byte ingress.` |
| `builtRegExp` | `new RegExp(s, flags)` | Compile or fail | `Compile with the language pattern grammar, flags and first error site.` |
| `builtTest` | `re.test(s)` | Pattern presence | `Stop at the first match without building a match list.` |
| `builtMatch` | `re.find(s, p)` | Checked start and first match | `Search from the validated position and retain capture offsets.` |
| `builtMatches` | `re.findAll(s)` | Producer owns inputs | `Yield matches incrementally with the specified empty-match advance and close.` |
| `builtSwap` | `s.replace(re, t)` | First replacement | `Replace the first match respecting capture substitutions.` |
| `builtSwapAll` | `s.replaceAll(re, t)` | Successive matches | `Replace successive matches with the specified empty-match advance.` |
| `builtRewrite` | `s.replace(re, f)` | One callback, may fail | `Call the function once on the first match and propagate its failure.` |
| `builtRewriteAll` | `s.replaceAll(re, f)` | Ordered callbacks, stop on failure | `Call in match order and stop at the first failure.` |
| `builtDivide` | `s.split(re)` | Pattern separator | `Split by the checked pattern with the specified capture and empty-match rules.` |
| `builtMatchText` | `hit.text` | Matched text | `Read the matched range of the retained input.` |
| `builtMatchStart` | `hit.start` | Initial boundary | `Return the start position in the matched source.` |
| `builtMatchEnd` | `hit.end` | Final boundary | `Return the end position in the matched source.` |
| `builtGroup` | `hit.group(1)` | Indexed capture | `Validate the group index, then distinguish an absent capture from an empty one.` |
| `builtGroupStart` | `hit.groupStart(1)` | Indexed start | `Check the group index and return its optional start.` |
| `builtGroupEnd` | `hit.groupEnd(1)` | Indexed end | `Check the group index and return its optional end.` |
| `builtNamed` | `hit.group("id")` | Named capture | `Resolve the declared group name and read the optional capture.` |
| `builtNamedStart` | `hit.groupStart("id")` | Named start | `Resolve the name and return its optional start.` |
| `builtNamedEnd` | `hit.groupEnd("id")` | Named end | `Resolve the name and return its optional end.` |
| `builtUnknown` | `Unknown.from(x)` | Pack with closed type | `Construct the selected closed variant without erasing a native owner.` |
| `builtAsText` | `u.asString()` | Text or null | `Match the text alternative and preserve its ownership.` |
| `builtAsTruth` | `u.asBoolean()` | Truth or null | `Match the Boolean alternative.` |
| `builtAsNumber` | `u.asNumber<int32>()` | Selected number or null | `Match the numeric alternative at the requested width.` |
| `builtIsAbsent` | `u.isAbsent()` | Absence tag | `matches!(u, Unknown::Absent)` |
| `builtReplaceValue` | `replace(x, y)` | Install y and give old x without disposal | `std::mem::replace(&mut x,y) at the ordered installation point.` |

## Places, loans and storage

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `PlaceRoot.SlotId` | `x` | Slot, type and scope | `let v = x` |
| `PlaceRoot.ModuleConstantId` | `return table[0]` | Module constant identity | `&TABLE` |
| `FieldStep` | `p.x` | Layout position | `p.x` |
| `SharedStep` | `v.name` | Position for each possible arm | `match a { V::A(t)=>t.x, V::B(t)=>t.x }` |
| `ElementStep` | `xs[i]` | Saved index and matching bound or admitted projection | `xs[i as usize] after the bound` |
| `EntryStep` | `e.key` | Same present entry, key or value | `entries[rank].as_ref() with an immutable key and the selected value` |
| `ArmStep` | `if (is<A>(v)) see(v)` | Active alternative | `if let Some(v) = x { use_x(v) }` |
| `TargetStep` | `n += 1` | Referent of n passed for change | `*p` |
| `PayloadStep` | `s.value` | Shared or guard payload | `&*owner` |
| `Operand.PlaceId` | `x + y` | Observe when operation runs | `a.x` |
| `Operand.ConstantId` | `x + 1` | Read constant | `2i32` |
| `Taken.SlotId` | `f(move(x))` | Prepared input transfers once | `let item = v` |
| `Taken.ConstantId` | `f(1)` | Constant delivery | `2i32` |
| `InputSlot` | `function f(x: X) {}` | Position including receiver | `fn f(x:i32) {}` |
| `CaptureSlot` | `() => x` | Environment position | `env.x` |
| `localSlot` | `let x = a` | Writable name or handler | `let mut x = 0` |
| `constantSlot` | `const x = a` | Single initialization per entry | `let x = 1` |
| `temporarySlot` | `f(g())` | Prepared value or loan | `let arg = f()` |
| `loopSlot` | `for (const x of xs) use(x)` | Progress or source | `let mut iter = xs.iter()` |
| `resultSlot` | `return x` | Prepared transfer or constructor receiver | `return x` |
| `Own` | `x: owned<X>` | Owner and remaining duties | `let next = v` |
| `Read` | `x: borrow<X>` | Shared observation | `&v` |
| `Change` | `x: mut<X>` | Exclusive change | `&mut v` |
| `Constant lifetime` | `return null` | Constant or absent backing | `&TABLE or None` |
| `Path hold` | `xs[i] += f()` | Pin to Unpin, no access granted | `let i = index()` |
| `Single observation` | `if (is<A>(v)) f()` | Use order and original permission | `a.field0` |
| `Call only` | `see(p.x)` | Input rule, until and no retention | `f(&a.x)` |
| `Local or reborrow` | `const y: borrow<X> = p.x` | Support chain, through and parent | `let x = &mut p.x` |
| `Round` | `for (const x of xs) see(x)` | Progress, body scope and continue | `for x in &xs { f(x) }` |
| `Two disjoint ranges` | `const [a, b] = s.split(i)` | Split results and separate support | `xs.split_at_mut(i)` |
| `Through result` | `return p.x` | ResultBinding, receiver or input and carried path | `fn id(x:&T)->&T { x }` |
| `Through aggregate` | `const v = { item: p }` | Field mode and TypeContents | `View { x: &a }` |
| `Through closure` | `const f = () => p.x` | Capture.source, value, use and content | `\|\| f(&x)` |
| `Through interface` | `readAsInterface(p)` | Delivery, view, owned and incoming edges | `&shape as &dyn Shape` |
| `Through callback or provider` | `subscribe(f)` | retained, calls.later and calls.overlapping | `visit(&x)` |
| `Through suspension` | `use(x, await next())` | frame, live supports, indices and stableAddress | `child.await with saved supports` |
| `Through cleanup` | `try { f() } finally { use(x) }` | Action uses, waiting and closing | `release(view)` |
| `Thread or device` | `launch(kernel)` | sendable, shareable, transfer, device plan | `no Rust for launch(kernel)` |
| `Local storage` | `const f = () => n` | inside permission and repetition | `let f = \|\| n` |
| `Escaping storage` | `return () => n` | No inside proof, retain captures | `move \|\| n with owned captures. Box only for retained dynamic shape.` |
| `Frame storage` | `await work()` | Frame containment, maker and recursion group | `core::pin::pin!(future)` |
| `Stable storage` | `use(xs[i], await f())` | LivePlace.stableAddress and held paths | `let i = pos` |
| `Captured owner` | `() => move(x)` | Capture value mode Own | `move \|\| consume(x)` |
| `Captured read` | `() => see(x)` | Capture value mode Read | `\|\| read(&x)` |
| `Captured change` | `() => bump(x)` | Capture value mode Change | `\|\| edit(&mut x)` |
| `Capture without environment` | `const f = twice` | Known target and FunctionEnd | `fn twice(x:i32)->i32 { x.wrapping_add(x) }` |
| `Storage needs` | `bump(p.x)` | LoanFlow nodes, same, crosses, replaced, changed, compared, owned and outside | `&a.x` |
| `Last use` | `see(p)` | LoanSources.of, lastUses and lastOperations | `End the right at last use. Explicit drop(guard) for an observable unlock.` |

## Bodies, control and exits

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Ordinary` | `function f(): void {}` | Synchronous entry | `fn f() {}` |
| `Terminal` | `@finish end(this: owned<X>): void {}` | Terminal receiver ends fields | `fn end(self) {}` |
| `Constructor` | `constructor() {}` | Begin receiver held through finalizers | `Self { n }` |
| `Task` | `async function f(): Task<void> {}` | Inner result and execution errors | `async fn work() -> Delivery<i32> { Delivered(1) }` |
| `Sequence` | `function* f(): Sequence<int32> { yield 1 }` | Start before first request | `sequence::Sequence<T>` |
| `AsyncSequence` | `async function* f(): AsyncSequence<int32> { yield 1 }` | Request and wait | `sequence::AsyncSequence<T>` |
| `Declaration` | `const x = f()` | Slot and first store | `let x = f()` |
| `Expression` | `f()` | Effects, discarded result and possible Background | `f()` |
| `Assignment` | `x += n` | Pinned path, old read, computation and Write | `x = y` |
| `Pattern` | `const [x] = move(xs)` | Unpack or pattern intervals | `let Row { x, y } = row` |
| `Block` | `{ use(x) }` | Root or Scope | `{ f() }` |
| `Statement.If` | `if (ok) a(); else b()` | Choose and reached arms | `if b { f() }` |
| `Short circuit` | `ok && ready()` | Choose and selected arm | `p && q()` |
| `Conditional value` | `ok ? x : y` | Choose, branch stores and nesting | `if c { x } else { y }` |
| `While` | `while (ok) f()` | Leading guard in Loop.body | `loop { if !ready() { break } step() } until a shared header grant` |
| `Do` | `do { f() } while (ok)` | Trailing guard in Loop.step | `loop { body(); if !cond() { break } }` |
| `For` | `for (let i = 0; i < n; i += 1) f(i)` | Initializer, guard, Loop.step | `loop { if done() { break } body(); step() }` |
| `Traversal` | `for (const v of xs) f(v)` | request(loop), walk, traversal or relay | `for v in &xs { f(v) }` |
| `Await traversal` | `for await (const v of stream) f(v)` | Produce.waits and frame | `stream.next().await` |
| `Element` | `for (const v of xs) f(v)` | Relative index, one source | `iter.next()` |
| `Entry` | `for (const e of m) f(e.key)` | Insertion order, skip gaps | `map::entries(&m).next()` |
| `Scalar` | `for (const c of s) f(c)` | Unicode scalar number | `s.as_str().chars().next()` |
| `Produce` | `for (const n of items()) f(n)` | One request, item or exhaustion | `producer.next()` |
| `Catch` | `try { f() } catch (e) { g(e) }` | Protect.handler, including cleanup errors | `Err(e) => recover(e)` |
| `Finally` | `try { f() } finally { g() }` | Protect.finalizer, pending and continuations | `finish()` |
| `Using` | `using t = acquire()` | Lexical duty and checked exit | `drop(guard)` |
| `ReturnExit` | `return v` | Pending value or void | `return x` |
| `ThrowExit` | `throw e` | Taken error | `return Err(e)` |
| `BreakExit` | `break` | Selected loop | `break with a label only for a nonlocal target` |
| `ContinueExit` | `continue` | Selected step | `continue for a step-free loop, break to the step otherwise` |

## Starts, routes, actions and releases

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `EnterBody` | `function f(): void {}` | Root entry | `fn f() {}` |
| `Edge` | `f()` | Operation and way | `match step() { Ok(v)=>v, Err(e)=>return Err(e) }` |
| `Empty` | `if (b) {}` | Empty block identity | `{}` |
| `Replace` | `x = y` | Held incoming value and old parts | `slot = next` |
| `Shorten` | `xs.clear()` | Detached range | `tail.rev()` |
| `Suspend` | `await t` | Actual pause and frame | `t.wait().await` |
| `FailedEnd` | `xs.clear()` | Suffix after consumed duty | `Err(e) => finish_error(e)` |
| `completed` | `f()` | Normal edge | `Ok(v) => v` |
| `failed` | `throwingCall()` | Operation error | `Err(e) => return Err(e)` |
| `closed` | `yield x` | Immediate close | `Closed(c) => return Closed(c)` |
| `left` | `break` | Transfer | `return v` |
| `yes` | `if (b) f()` | True block | `if cond { yes() }` |
| `no` | `if (b) f(); else g()` | False block | `else { no() }` |
| `ended` | `for (const v of xs) f(v)` | Exhaustion block | `None => break` |
| `Normal` | `f()` | Ordinary reason | `{}` |
| `Returning` | `return x` | Saved transfer | `Hold the returning value through outstanding ends` |
| `Raising` | `throw e` | Error slot | `return Err(e)` |
| `Breaking` | `break` | Leave loop | `Leave the designated loop` |
| `Continuing` | `continue` | Enter step | `Enter step or continue a step-free loop` |
| `ClosingBody` | `await t` | Closing with optional error | `return Closed(end)` |
| `Result.Void` | `return` | No occupant | `return ()` |
| `Result.Value` | `return x` | Slot, type and mode | `return result` |
| `Possible` | `f()` | Route and first action | `drop(x)` |
| `Impossible` | `if (false) f()` | Proof id | `no code for this start` |
| `Unreachable` | `if (false) f()` | No entry | `no arm for an unreachable start` |
| `ExcludedArm` | `if (x !== null) see(x)` | Branch proof | `no branch for excluded arm` |
| `ResolvedEffect` | `infallible()` | Excluded error | `f() without error branch` |
| `ProvedCheck` | `a[0]` | Admitted bound when a check exists | `xs[i] with no separate Bound call` |
| `NoSuchOutcome` | `!ok` | Inapplicable outcome | `no branch for absent outcome` |
| `First` | `{ f() }` | Block entry | `fall through to first()` |
| `Next` | `f(); g()` | Next operation | `fall through to next()` |
| `Completed` | `if (ok) f()` | Enclosing completion | `{}` |
| `LoopBody` | `while (ok) f()` | Start round | `fall through to body()` |
| `LoopStep` | `continue` | Run step | `Fall through or break to the real step` |
| `AfterLoop` | `break` | Loop completion | `break with a label only for an outer loop` |
| `Handler` | `catch (e) { g(e) }` | Bind error | `Err(e) => recover(e)` |
| `Finalizer` | `finally { close() }` | Save Waiting | `finish()` |
| `Paused` | `await t` | Contextual frame | `no extra jump at await` |
| `ResumeWaiting` | `finally { f() }` | Restore saved route | `Resume the saved route with its work` |
| `Caller` | `return x` | Deliver result | `return x` |
| `CallerError` | `throw e` | Deliver error | `return Err(e)` |
| `Closer` | `yield x` | Close with optional failure | `return Closed(end)` |
| `Stop` | `stop()` | Terminal destination | `unreachable!()` |
| `RunEnd` | `{ const t = open() }` | Release place, type, guard and plain | `Call the selected end, then follow its FailedEnd on error` |
| `Select` | `if (b) take(move(x))` | Select path, then suffix | `if live { drop(x) }` |
| `Install` | `x = move(y)` | Install once even after old end fails | `slot = next` |
| `EndRemaining` | `xs.clear()` | Advance cursor before each end | `End a detached suffix in reverse, advance before each end` |
| `Lose` | `try { return x } finally { throw e }` | Dispose displaced result or relinquish loan | `Release a displaced pending result or relinquish its loan` |
| `Always` | `{ const x = open() }` | Unconditional duty | `drop(x)` |
| `ByFlag` | `if (ok) consume(move(x))` | Test occupancy bit | `if flag { drop(x) }` |
| `IfReady` | `yield item` | Unclaimed offer at close | `if let Some(v)=slot.take(){ drop(v) }` |
| `FirstStore` | `let x = f()` | No old occupant | `Initialize once, no old end` |
| `Occupied` | `x = f()` | Old parts | `End occupied parts and install as prescribed` |
| `Replacement.Conditional` | `if (b) consume(move(x)); x = f()` | Flag selects replacement | `Use the indicated presence bit before ending the old occupant` |
| `Whole` | `x = move(y)` | Remaining whole storage | `drop(owner)` |
| `Range` | `xs.resize(0, v)` | Detached interval | `xs[start..end].iter().rev()` |
| `ReverseDeclaration` | `{ const p = makePair() }` | Complete fields, last first | `drop(last)` |
| `DescendingIndex` | `xs.clear()` | Elements, last first | `items.into_iter().rev()` |
| `NoEnd` | `const n = 1` | No release | `()` |
| `Storage` | `let xs: int32[] = []` | Storage only | `drop(xs)` |
| `Cleanup` | `const x = open()` | Hook then remaining parts | `x.try_release()` |
| `FieldPart` | `p.x` | Owned field | `End x.field at its scheduled action` |
| `ArmPart` | `x: A \| B` | Active payload | `if let Some(v)=x { drop(v) }` |
| `ElementsPart` | `xs: X[]` | Live elements | `xs.into_iter().rev()` |
| `PayloadPart` | `s: Shared<X>` | Payload on final claim | `Explicitly end the payload on the last strong claim` |
| `Partial construction` | `new X(f())` | Reverse acquisition before completion | `let x = first()` |
| `FlagChange at Start` | `x = v` | Guarded update at departure | `live = true` |
| `FlagChange at Action` | `xs.clear()` | Ordered action change, unless flag | `live = false` |
| `FrameSignal.Value` | `await t` | Successful delivery | `Delivered(v)` |
| `FrameSignal.Error` | `await t` | Error delivery | `Failed(e)` |
| `FrameSignal.Request` | `yield x` | Next request | `items.start().await` |
| `FrameSignal.Exhausted` | `for await (const v of s) f(v)` | End delivery | `None` |
| `NeverFails` | `return 1` | No escaping failure | `fn f() -> i32 { 0 }` |
| `ReleaseFailureOnly` | `{ const s = items() }` | Only an end can fail | `Result for an escaping end error even without a written throw` |
| `WrittenFailurePossible` | `throw e` | Written error path | `return Err(e)` |

## Names, placement, constants and origins

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Names` | `const total = sum(xs)` | SlotName.text, declaration identity and scope | `let sum = 0i32` |
| `Unnamed` | `const [x] = xs` | Absent name or pattern name without text | `let value_2 = next()` |
| `Modules` | `export function run(): void {}` | Module, Entry, main, alias and selection | `mod main for main.ts` |
| `ById` | `export function f(): void {}` | Chosen entry id | `crate::main::score(true)` |
| `ByName` | `export function f(): void {}` | Chosen root and name | `score(true)` |
| `Ordered` | `f(a(), b())` | nesting at site in operand order | `f(a(),b())` |
| `Late` | `f(xs[i], change(xs))` | Late or mixed observation requires the late proof | `let x = a()` |
| `Placement here` | `return f(x)` | At.here, consecutive safe suffix | `f(g())` |
| `Placement saved` | `use(x, bump(x))` | Keep evaluation point without grant | `let x = g()` |
| `Original` | `see(p.x)` | At.original, place and via, preserve conversions | `read(&x)` |
| `Silent omission` | `!ok` | spares only | `()` |
| `Construction` | `const p = { x: a, y: b }` | construction grant and ordered stores | `Row { x, y }` |
| `PrefixSource.Direct` | `s = s + t` | prefix, canGive and runtime uniqueness at Replace | `s.push_str(t) only at Replace with an authorized prefix` |
| `PrefixSource.Arm` | `s = ok ? s + a : s + b` | Choice way and store for each source | `Save the executed arm. Extend at its authorized Replace.` |
| `ScalarConstant` | `const n: int32 = 1` | Domain and bits | `1i32` |
| `TextConstant` | `const s = "é"` | Exact text | `"é" for borrowed text` |
| `PatternConstant` | `const p = /abc/` | Expression and flags | `pattern::RegExp` |
| `AbsentConstant` | `const x: A \| null = null` | Typed absence | `None` |
| `AggregateConstant` | `const a = [1, 2]` | Ordered components | `[1,2]` |
| `FilledConstant` | `const a = new uint8[16]()` | Extent, zeros and changed positions | `[0u8; 16]` |
| `CallableConstant` | `const f = twice` | Selected instance or external | `twice` |
| `Origin.Acknowledged` | `unsafe(() => host())` | Only the exact linked call whose checked safety premise this acknowledgement covers | `unsafe { provider::read(x) }` |
| `Origin.Written` | `f()` | Written site | `f(x)` |
| `Origin.Transfer` | `move(x)` | Explicit transfer | `let y = x` |
| `Origin.ImplicitCopy` | `const y = n` | Implicit copy proof | `x.clone()` |
| `Origin.Temporary` | `f(g())` | Intermediate site | `let arg = f()` |
| `Origin.Argument` | `f(x)` | Actual position | `f(x)` |
| `Origin.Receiver` | `x.f()` | Receiver position | `x.method()` |
| `Origin.Result` | `return v` | Result handoff | `return x` |
| `Origin.Closing` | `{ f() }` | Closing brace | `drop(x)` |
| `Origin.Condition` | `if (ok) f()` | Predicate | `if ok { f() }` |
| `Origin.Omitted` | `const cb: (x: int32) => int32 = () => 1` | Missing arguments | `\|_\| 1` |
| `Origin.Suspension` | `function* rows() { yield x; }` | Pause site | `items.give(x,end).await` |

## Operators and faults

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `NumericOperator.Add` | `x+y` | Arithmetic or Unary, domain and policy | `x.wrapping_add(y)` |
| `NumericOperator.Subtract` | `x-y` | Arithmetic or Unary, domain and policy | `x.wrapping_sub(y)` |
| `NumericOperator.Multiply` | `x*y` | Arithmetic or Unary, domain and policy | `x.wrapping_mul(y)` |
| `NumericOperator.Divide` | `x/y` | Arithmetic or Unary, domain and policy | `x.wrapping_div(y)` |
| `NumericOperator.Remainder` | `x%y` | Arithmetic or Unary, domain and policy | `x.wrapping_rem(y)` |
| `NumericOperator.Power` | `x**n` | Arithmetic or Unary, domain and policy | `x.wrapping_pow(n)` |
| `NumericOperator.BitAnd` | `x&y` | Arithmetic or Unary, domain and policy | `x & y` |
| `NumericOperator.BitOr` | `x\|y` | Arithmetic or Unary, domain and policy | `x \| y` |
| `NumericOperator.BitXor` | `x^y` | Arithmetic or Unary, domain and policy | `x ^ y` |
| `NumericOperator.ShiftLeft` | `x<<n` | Arithmetic or Unary, domain and policy | `x << n` |
| `NumericOperator.ShiftRight` | `x>>n` | Arithmetic or Unary, domain and policy | `x >> n` |
| `NumericOperator.ShiftRightUnsigned` | `x>>>n` | Arithmetic or Unary, domain and policy | `((x as u32) >> n) as i32` |
| `NumericOperator.Positive` | `+x` | Arithmetic or Unary, domain and policy | `x` |
| `NumericOperator.Negate` | `-x` | Arithmetic or Unary, domain and policy | `x.wrapping_neg()` |
| `NumericOperator.Complement` | `~x` | Arithmetic or Unary, domain and policy | `!x` |
| `ArithmeticPolicy.Exact` | `x+y` | Policy and selected width | `x + y` |
| `ArithmeticPolicy.Wrapping` | `x+y` | Policy and selected width | `x.wrapping_add(y)` |
| `ArithmeticPolicy.Checked` | `checked(x+y)` | Policy and selected width | `x.checked_add(y)` |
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
| `CompareSubject.Position` | `s.start===s.end` | Compare.subject | `position::equal(&a,&b,site)?` |
| `CompareSubject.Identity` | `a===b` | Compare.subject | `core::ptr::eq(a,b)` |
| `Comparison.Below` | `xs[i]` | Bound.comparison | `i < count` |
| `Comparison.Through` | `xs.insert(i,v)` | Bound.comparison | `i <= count` |
| `Fault.Overflow` | `checked(x+y)` | Language error and failed or left route | `x.checked_add(y).ok_or(e)?` |
| `Fault.ZeroDivisor` | `x/y` | Language error and failed or left route | `if y == 0 { return Err(e) }` |
| `Fault.ShiftRange` | `x<<n` | Language error and failed or left route | `if n >= 32 { return Err(e) }` |
| `Fault.ConversionRange` | `int32(f)` | Language error and failed or left route | `return Err(e)` |
| `Fault.Bounds` | `xs[i]` | Language error and failed or left route | `slice::check(i,n,site)?` |
| `Fault.Key` | `m[k]` | Language error and failed or left route | `map::require(&m,&k,site)?` |
| `Fault.Foreign` | `s.slice(t.start)` | Language error and failed or left route | `return Err(e)` |
| `Fault.Order` | `s.slice(q,p)` | Language error and failed or left route | `if start > end { return Err(e) }` |
| `Fault.Separator` | `s.split(t)` | Language error and failed or left route | `return Err(e)` |
| `Fault.Throw` | `throw e` | Language error and failed or left route | `return Err(e)` |
| `Fault.LockReentry` | `gate.lock()` | Language error and failed or left route | `mutex::lock` |
| `Fault.Group` | `hit.group(i)` | Language error and failed or left route | `return Err(e)` |

## Identity, rights, providers and families

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `KnownCallable.InstanceId` | `const f = twice` | ValueTarget.known if present | `twice(x)` |
| `KnownCallable.ClosureId` | `const f = () => x` | ValueTarget.known if present | `f(x) with its bound environment` |
| `KnownCallable.ExternalId` | `const f = host` | ValueTarget.known if present | `provider::read(x)` |
| `BodyId.InstanceId` | `f()` | BodyList identity | `fn f() {}` |
| `BodyId.ClosureId` | `() => x` | BodyList identity | `let f = \|\| x` |
| `Category.Value` | `hostPoint()` | External ClassForm | `let v = x` |
| `Category.Owner` | `open()` | External ClassForm | `let owner = x` |
| `Category.Handle` | `window()` | External ClassForm | `let handle = x.clone()` |
| `Layout.ClassLayout` | `new X()` | Program layout by closed type | `struct Total { n:i32 }` |
| `Layout.InterfaceLayout` | `r.read()` | Program layout by closed type | `Box<dyn Shape>` |
| `Layout.RecordLayout` | `p.x` | Program layout by closed type | `Row { x,y }` |
| `OriginExtent.Leaf` | `return p.x` | ResultOrigin path, access and input depth | `&a.x` |
| `OriginExtent.Common` | `return p` | ResultOrigin path, access and input depth | `&a.x` |
| `OriginExtent.Subtree` | `return p.items` | ResultOrigin path, access and input depth | `&a` |
| `UseAction.Read` | `x+y` | Use order, support and until | `a.x` |
| `UseAction.Change` | `xs.add(x)` | Use order, support and until | `a.x = v` |
| `UseAction.Take` | `move(x)` | Use order, support and until | `let next = x` |
| `UseAction.Put` | `x=y` | Use order, support and until | `slot = value` |
| `UseAction.Lend` | `see(x)` | Use order, support and until | `&x` |
| `UseAction.End` | `xs.clear()` | Use order, support and until | `drop(x)` |
| `Subject.PlaceId` | `p.x` | Use.subject | `a.x` |
| `Subject.SlotId` | `f(g())` | Use.subject | `let x = v` |
| `Subject.ConstantId` | `f(1)` | Use.subject | `2i32` |
| `Recipient.PlaceId` | `p.x=v` | Use.recipient | `a.x = v` |
| `Recipient.SlotId` | `const y=x` | Use.recipient | `slot = v` |
| `Recipient.Callee` | `f(x)` | Use.recipient | `f(v)` |
| `Recipient.Thread` | `saveReport()` | Use.recipient | `t.background(site)?` |
| `Recipient.None` | `return v` | Use.recipient | `return v` |
| `PartPath.FieldPart` | `p.x` | TypeContents edge and selection | `a.x` |
| `PartPath.ArmPart` | `is<A>(v)` | TypeContents edge and selection | `Some(x)` |
| `PartPath.ArgumentPart` | `xs[0]` | TypeContents edge and selection | `Vec<T>` |
| `PartPath.WeakPart` | `w.upgrade()` | TypeContents edge and selection | `Weak<T>` |
| `PartPath.DeliveryPart` | `r.f()` | TypeContents edge and selection | `&view` |
| `PartPath.InputPart` | `f(x)` | TypeContents edge and selection | `f(x)` |
| `PartPath.ResultPart` | `return x` | TypeContents edge and selection | `return x` |
| `PartPath.ImplementationPart` | `const r: Reader = x` | TypeContents edge and selection | `impl Shape for Circle {}` |
| `PartPath.CapturePart` | `() => x` | TypeContents edge and selection | `env.x` |
| `Retained.TypeId` | `new X()` | project on checked actions and flags | `drop(x)` |
| `Retained.PlaceId` | `p.x` | project on checked actions and flags | `drop(a.x)` |
| `Retained.RemainingPartsId` | `xs.clear()` | project on checked actions and flags | `tail.rev()` |
| `Retained.ActionId` | `x=y` | project on checked actions and flags | `x.try_release()` |
| `AttributePlace.Function` | `function f() {}` | Attribute subject and site | `fn f() {}` |
| `AttributePlace.Class` | `class X {}` | Attribute subject and site | `struct X` |
| `AttributePlace.Record` | `type P = { x: int32 }` | Attribute subject and site | `struct Row { x:i32 }` |
| `AttributePlace.Method` | `f(): void {}` | Attribute subject and site | `fn f(&self) {}` |
| `AttributePlace.Field` | `x: int32` | Attribute subject and site | `struct X { n:i32 }` |
| `AttributePlace.Constructor` | `constructor() {}` | Attribute subject and site | `Self { n }` |
| `AttributePlace.Parameter` | `x: int32` | Attribute subject and site | `fn f(x:i32) {}` |
| `CoreMarker.inline` | `f()` | Resolved marker and arguments | `#[inline]` |
| `CoreMarker.align` | `new X()` | Resolved marker and arguments | `#[repr(align(16))]` |
| `CoreMarker.cname` | `export function f() {}` | Resolved marker and arguments | `Emit the exact C symbol at the isolated export boundary.` |
| `CoreMarker.deprecated` | `old()` | Resolved marker and arguments | `#[deprecated]` |
| `WriteEffect.None` | `observe(x)` | External normalWrite and failureWrite separately | `read(&x)` |
| `WriteEffect.Contents` | `bump(p)` | External normalWrite and failureWrite separately | `edit(&mut x)` |
| `WriteEffect.Replace` | `reset(x)` | External normalWrite and failureWrite separately | `Apply the declared replacement on its actual outcome` |
| `Condition.AboveMinimum` | `host(n)` | Checked provider precondition | `Discharge the stated minimum precondition before linking the call` |
| `Condition.Residual` | `host(x)` | Checked provider precondition | `provider::read(x)` |
| `AllowedValue.Text` | `host("a")` | Closed parameter restrictions | `"x"` |
| `AllowedValue.Number` | `host(1)` | Closed parameter restrictions | `1i32` |
| `AllowedValue.Truth` | `host(true)` | Closed parameter restrictions | `true` |
| `ResultMode.Value` | `return move(x)` | ResultBinding owns the result | `let x = f()` |
| `ResultMode.Read` | `return p.x` | Borrowed result origin | `&a.x` |
| `ResultMode.Mut` | `return p.x` | Exclusive result origin | `&mut a.x` |
| `ValueTarget.unknown` | `cb(x)` | No known target, keep the signature | `f(x)` |
| `FunctionEnd.absent` | `return f` | Use full type effect | `Use the full type end and its error route` |
| `FunctionEnd.empty` | `const f = twice` | Environment free supplier | `no environment end` |
| `FunctionEnd.closure` | `const f = () => x` | Proved nonthrowing supplier | `release(f)` |
| `ClassForm.reference` | `@reference class X {}` | Reference identity | `std::ptr::eq(a,b)` |
| `ClassForm.ordinary` | `class X {}` | Ordinary layout | `Total { n }` |
| `External.entry` | `read(x)` | mayFail and returns | `provider::read(x)?` |
| `External.execution` | `await read()` | executionMayFail | `t.wait().await` |
| `External.close` | `for (const x of source()) break` | closeMayFail | `task.close()?` |
| `External.retention` | `register(cb)` | Retained input and callback rules | `register(callback)` |
| `CallRule.later` | `register(cb)` | Liveness beyond return | `register(callback)` |
| `CallRule.overlapping` | `visit(cb)` | Concurrent permission | `visit(callback)` |
| `CallRule.refusal` | `visit(cb)` | Sourced limitation | `no call at a refused site` |
| `CallRule.kernel` | `launch(kernel)` | Device role, access and feature | `no Rust for launch(kernel)` |
| `Fault.Pattern` | `new RegExp(pattern)` | First shared pattern error | `create_pattern` |
| `SlotUse` | `let i = 0` | Discriminator for the five roles localSlot, constantSlot, temporarySlot, loopSlot and resultSlot. InputSlot and CaptureSlot carry positions separately. | `let i = 0` |
| `StaticConstant` | `new uint8[N]()` | Template operand with symbolic term. Resolve before publication. A reached StaticConstant is an internal error. A closed StaticValue extent is valid. | `[0u8; 4] after resolution only` |
| `Transfer` | `move(x)` | Move, Copy, Borrow, Write, Pin and Unpin. Use the selected place, ordered uses and rights. | `let y = x` |
| `Compute` | `n + 1` | Arithmetic, Unary, Compare, Not, Convert, Bound, Test and Find. Read the selected domain or test. | `n.wrapping_add(1)` |
| `Build` | `[a,b]` | Begin, Complete, ArrayBuild, ArrayFill, ClosureBuild, InterfaceBuild, Widen and Join. Preserve construction order. | `[a,b]` |
| `Parts` | `s.split(i)` | Unpack, UnpackList and Split. Keep each output and its support. | `s.split_at_mut(i)` |
| `Control` | `await t` | Scope, Choose, Loop, Protect, Leave, Start, Background, Await, Yield and Advance. Follow each contextual start. | `t.wait().await` |
