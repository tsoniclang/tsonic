# Lowering a checked program to C#

Use ordinary, efficient C# whenever it preserves the checked program. Use a lower form only to preserve a named feature or a demonstrated cost guarantee. Missing permission selects the general safe representation. Missing meaning is a compiler error. Neither circumstances nor prior output authorize a new right, implicit copy or dropped end.

The shared program supplies order, evidence, binding and lifetime. The target selects CLR forms and proves their equivalence. The printer renders those choices. Examples omit qualifications and site arguments. A row specifying no output still constrains the consuming operation.

## Safety

An ordinary program compiles without AllowUnsafeBlocks. The selected runtime, generated C# and helpers have no unchecked access or C imports. A source acknowledgement never grants unsafe C#. Apply the [dependency policy](HLD.md#9-dependencies) to every service. Document unsupported options. The signed C# exception list is empty. A raw memory package would need separate approval for any unchecked operation, including real addresses and absolute alignment. Each such use records layout, extent, access rights, proof of lifetime through the last foreign access on every exit and exactly one release. [Part 8](lld/08-tests.md) checks these boundaries.

## A1. Types


| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Primitive.Int8 | `x:int8` | `sbyte x` | exact width | — | signed byte |
| Primitive.Int16 | `x:int16` | `short x` | exact width | — | signed 16 |
| Primitive.Int32 | `x:int32` | `int x` | exact width | — | signed 32 |
| Primitive.Int64 | `x:int64` | `long x` | exact width | — | signed 64 |
| Primitive.UInt8 | `x:uint8` | `byte x` | exact width | — | unsigned byte |
| Primitive.UInt16 | `x:uint16` | `ushort x` | exact width | — | unsigned 16 |
| Primitive.UInt32 | `x:uint32` | `uint x` | exact width | — | unsigned 32 |
| Primitive.UInt64 | `x:uint64` | `ulong x` | exact width | — | unsigned 64 |
| Primitive.Float16 | `x:float16` | `Half x` | binary16 | — | .NET type |
| Primitive.BFloat16 | `x:bfloat16` | `BFloat16 x` | bfloat16 | typed ushort payload | Half has different exponent, e.g. `1e30` |
| Primitive.Float32 | `x:float32` | `float x` | binary32 | — | .NET type |
| Primitive.Float64 | `x:float64` | `double x` | binary64 | — | .NET type |
| Primitive.Boolean | `x:boolean` | `bool x` | Primitive.Boolean | — | true or false |
| Primitive.String | `s+="x"` | `string s` | no lent range, repeated append or retained interior | `Text` over string or private buffer | `s+=x` on a growing chain needs geometric growth. A lent range shares backing. |
| Library.Array | `a:int32[3]` | `V3<int> a=default` with InlineArray(3) | 1–256 places and no escaping projection | managed array for a large, recursive or retained row. Clone on independent copy | `b=a` followed by `b[0]=1` must leave a alone on copy |
| Library.List | `a:Row[]` | `Row[] a` | no length or capacity operation in its storage group. Element writes are fine. | `List<Row>` for growth with value access. Otherwise array and count. | `a[i].points++` on a List indexer fails for a struct. List has no safe span projection under the safety rules. |
| Library.Slice | `a.slice(i,j)` | `ReadOnlySpan<int>` | local range | `ReadOnlyMemory<int>` or typed owner and limits | `await f()` between bind and use cannot retain a span |
| Library.Index | `Index.from<3>(i)` | `uint i` | checked static bound | — | project only after successful construction |
| Library.Shared | `s:Shared<T>` | managed reference | no visible last end | header with strong count | `w.upgrade()` after last strong end must fail immediately |
| Library.Weak | `w:Weak<T>` | reference to that header | checked weak observer | acquire if count positive | `w.upgrade()` cannot depend on a GC cycle |
| Library.Atomic | `x:Atomic<int32>` | `Interlocked.CompareExchange(ref word,0,0)` | exposed read | signed word with explicit conversions | two concurrent updates of a narrow value cannot use two plain stores |
| Library.Mutex | `m:Mutex<T>` | managed lock and T | checked exclusion | gate with explicit exit | `m.lock()` can outlive one lexical block |
| Library.Guard | `g=m.lock()` | `using var g=...` | lexical end | release on checked exit | moving g changes who unlocks |
| Library.Task | `await later(n)` | `Task<int>` | matching start, consumption and failure | typed job with start, wait and close | a dropped task with a checked close cannot be abandoned to GC |
| Library.Sequence | `yield n` | `IEnumerable<int>` | matching iteration and disposal | single-use cursor | `break` must close a producer exactly once |
| Library.AsyncSequence | `yield await f()` | `IAsyncEnumerable<int>` | matching async iteration | async cursor | early return must await a failing close |
| Library.Error | `throw new Error("x")` | exception | checked throw | typed failure with site and suppressed failures | `throw e` followed by failing finish needs the specified winner |
| Library.Map | `m.set(k,v)` | `Dictionary<K,V>` | equal key and failure semantics, no entry alias or observable order | ordered managed entries and buckets | remove a then add c to [a,b] must yield b,c. Dictionary enumeration order is not contractual. |
| Library.Set | `s.add(k)` | `HashSet<K>` | equal comparison, no ordered observation | ordered key storage | remove a then reinsert a must put a last when iterated |
| Library.Position | `s.start` | `Position(Text source,uint offset)` | checked scalar boundary | check source and boundary on use | `t.slice(s.start)` can be foreign even at valid offset zero |
| Library.RegExp | `new RegExp(s)` | `Regex` | matching semantics only | managed Pattern with checked flags and scalar steps | matching `.` against a supplementary scalar must consume both code units. .NET Regex can match one. |
| Library.Match | `re.find(s)` | typed Hit with source and offsets | checked match groups | optional group ranges | `(a)?` on empty text has an absent group whereas `(a*)` has an empty one |
| Library.Unknown | `Unknown.from(x)` | `object?` | checked wrap and projection | typed conversion at projection | `AsNumber<int>` must distinguish failed projection from zero |
| Primitive.Never | `fail():never` | `throw e` | no continuation | unreachable terminator if required | C# return analysis after `fail()` |
| Primitive.Absence | `null` | `null` | nullable arm | empty tag | distinguish two specified absence alternatives |
| Primitive.Void | `f():void` | `void` | no result | unit only in a generic carrier | `Task<void>` has no CLR type argument void |
| Primitive.Entry | `m.has(k)` | `uint index` | Find or Advance with this map | — | cursor names the actual ordered entry |
| StaticValue | `a:int32[3]` | `3` | static argument domain and bits | — | no runtime object |
| Function | `n=>total+=n` | `Action<int>` | ordinary capture | typed environment and delegate | a kept `mut` input needs a managed place, a CLR ref cannot be captured |
| Union | `int32 &#124; null` | `int?` | exact nullable | tag and separate typed fields for general sums | `Row &#124; Ticket` requires arm identity. Use indirection on recursive edges. |
| Record | `type Row={points:int32}` | `struct Row` | value layout | typed holder for recursive edge | a struct cannot directly contain itself |
| Class | `new Ticket(n)` | `class Ticket` for identity, struct for value | ClassForm.reference | typed holder where value recursion requires it | recursive storage and independent copy need separate decisions |
| InterfaceType | `x:Shape` | `Shape` | reference receiver | typed dispatch carrier | boxing a mutable struct on each call loses `x.move()` updates |

### How storage is selected

An assignment to an element never requires growth. Use the fixed-extent rule of [part 2 §5](lld/02-values.md#5-fixed-arrays) for T[N]. Use an array for a list whose group never changes length or requests extra capacity. An empty list can use `Array.Empty<T>()`. A growing list whose elements are only read or replaced by value can use `List<T>`. A group that grows and also lends an element, lends a range, projects a mutable struct field or needs a retained element uses a managed array and count. Never copy a list to simulate an alias.

A read argument whose interval ends within the call takes `ReadOnlySpan<T>` unless a managed range needs the backing owner under [part 2](lld/02-values.md). An element-only mutable argument takes `Span<T>`. Arrays and counted arrays expose both directly. `List<T>` cannot without a copy or CollectionsMarshal, which is forbidden. A call needing either span therefore rules out List for a growable actual. Pass a retained range as Memory or a typed owner and evaluated offsets. Keep direct list parameters for resize operations. Ref-like arguments cannot be stored in an async frame.




A dictionary with no iteration and no observable end order can use the CLR collection. No deletion alone is insufficient for contractual iteration order. Use the same test for a set. A plain string suffices for isolated concatenation. A lent range uses a string or buffer plus offsets. Append at the frontier reserves unused tail atomically, fills it, then publishes the longer view. Competing forks or exhausted capacity copy into a geometrically grown buffer. Full strings cross .NET directly. Other ranges materialize in O(n) for a string boundary and O(1) for a span. Avoid further variants without cost data.


When storage crosses an unknown use, choose a growable counted array for a list, ordered storage for a map or set and range storage for text. A closed extent proves a fixed array. A declared list by itself proves no extent. For a narrower representation require shared evidence covering moves, every alias and call, field layouts, nested elements, captures, result bindings and external access. All members of the same required representation group must agree. Split only independent materialized copies. Do not infer a global guarantee from a local absence of writes.

Select one ABI per emitted closed layout. A closed specialization can differ from a separate specialization. A span consumer constrains its lender without making unrelated actuals share a representation. The public signature is fixed at the boundary. Account for capacity, addressability, ordered observations, end order, deletion, retained ranges and append cycles across calls. The generic capability grows(kind) does not establish that a particular list stays fixed.

## A2. Operations

The checked operation and its operands select each row. No backend search for new source proofs. Check failure sites even when the CLR exception type differs. A dash means the ordinary form suffices.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Move | `move(x)` | `y=x` | sole transfer | clear live obligation on checked vacate | `move(ticket).close()` must not close twice |
| Copy | `copy(x)` | `y=x` | independent bits or immutable sharing | typed copy or acquire | modifying a copied list leaves the source intact |
| Borrow | `const q:mut<int32>=x` | `ref int q=ref x` | local | A3 for longer interval | `await f()` cannot keep a CLR ref |
| Write | `x=f()` | `x=f()` | no observable old end | evaluate RHS then follow replacement plan | a failing RHS must leave x alive |
| Pin | `f(a[i],g())` | evaluate first location | checked hold starts | save owner and evaluated index | g must not precede selection of i |
| Unpin | `f(a[i],g())` | no code | checked hold ends | — | the checker enforces stability |
| Arithmetic | `x+y` | `x+y` | identical policy and width | narrow cast, checked site or guarded division only when outcomes differ | byte addition promotes. int.MinValue / -1 must honor source policy. |
| Unary | `-x` | `-x` | matching domain | cast or range check | negating the least signed value depends on policy |
| Compare | `a===b` | `a==b` | numbers, bool and equal ordinal strings | `ReferenceEquals(a,b)` for identity or compare two spans by content | overloaded equality can compare different identities as equal |
| Not | `!b` | `!b` | Boolean | — | same truth table |
| Convert | `int32(x)` | `(int)x` | conversion rule agrees | `CheckedInt(x,site)` for truncate-or-fault | unchecked NaN conversion cannot report the source fault |
| Bound | `a[i]` | `a[i]` | proved or CLR check translates exactly | `if(i>=n) throw Fault.At(site,…)` when required | through permits i==n. Apply Bound.check(test). No permission to skip CLR bounds. |
| Test | `x===null` | `x is null` | exact nullable | test closed tag set only for general sums | two arms may share a payload type |
| Find | `m.get(k)` | `TryGetValue(k,out var v)` | copies on hit | entry index with misses or fails | a lent map value needs the entry, missing and zero differ |
| Begin | `new Ticket(n)` | `new Ticket(n)` | ordinary construction | allocate storage and start prefix | if field two fails, field one may need cleanup |
| Complete | `new Ticket(n)` | constructor return | object complete | mark complete only for visible end | an incomplete object cannot run whole-object finish |
| ArrayBuild | `[a(),b()]` | `[a(),b()]` | no observable partial cleanup | store ordered prefix | if B fails, an owned A may need finish |
| ArrayFill | `a:int32[3]` | `default(V3<int>)` | CLR default equals source zero | initialize typed zeros | zero text must read as empty |
| ClosureBuild | `()=>x` | `()=>x` | normal capture | A3 environment | source moves into a closure may transfer finish |
| InterfaceBuild | `const a:Shape=c` | `Shape a=c` | stable managed receiver | preserve typed receiver and witness | mutating c through a must reach the checked storage |
| Widen | `const v:int32 &#124; null=n` | `int? v=n` | same nullable | map source arm to target arm | a wider union can renumber the active arm |
| Join | `s+t` | `s+t` | two plain strings | `Text.Append(s,t)` for growing prefixes, typed formatting for numbers | locale-sensitive formatting changes a decimal point. Repeated append recopies the prefix. |
| Unpack | `const {x,y}=p` | `var x=p.x; var y=p.y;` | all fields are bare transfers | transfer each live obligation when parts have visible ends | whole-object finish after destructuring would consume moved fields twice |
| UnpackList | `const [x,y]=xs` | read by index | known length | checked count and nullable missing elements | [1] supplies an absent y |
| Split | `split(a,i)` | `(a[..i],a[i..])` | range views | two checked halves over owner | array range syntax would copy the data |
| Call | `f(x,g())` | `f(x,g())` | checked target, same order | save evaluated inputs at checked transfer points | g can fail before f takes ownership |
| Instance target | `sum(rows,key)` | `sum(rows,key)` | concrete body | pass ref or place per A3 | an aliased row cannot be copied |
| External target | `spawn("echo",args)` | managed binding | checked external signature | package adapter | encoding, ownership and errors must follow the binding. Apply the safety rules to any native part. |
| SlotTarget | `shape.area()` | `shape.area()` | interface slot | invoke typed witness | value receiver mutation must persist |
| ValueTarget | `credit(n)` | `credit(n)` | checked function value | pass capture context | a captured caller ref cannot escape |
| BuiltInTarget | `xs.add(n)` | `xs.Add(n)` | same collection rules | checked helper | adding may invalidate an element address in a resizable array |
| Scope | `{let t=f();}` | `{var t=f();}` | ordinary block | A4 checked exits | t can require finish |
| Choose | `if(b) f(); else g();` | `if(b) f(); else g();` | checked choice | spill a common result | only the selected call may run |
| Loop | `for(const x of xs) f(x);` | `foreach(var x in xs) f(x);` | A4 | typed cursor or step | mutation may need an element ref |
| Protect | `try{f()}catch(e){g()}` | `try { f(); } catch(Fault e){ g(); }` | same handler coverage | follow checked destination | failure from finish alone can enter catch |
| Leave | `return x` | `return x;` | checked exit | A4 | pending finish may replace this exit |
| Start | `function* f(){yield n;}` | lazy iterator | no owned pre-start end | cursor holding inputs before first request | closing before first yield must release inputs without entering f |
| Background | `work();` for detached call | managed thread dispatch | checked delivery to thread | thread owns result and failure | discarding a failed Task loses the thread failure route |
| Await | `await later(n)` | `await Later(n)` | same resume/close contract | typed job awaiter | waiting may take the job and deliver a checked failure |
| Yield | `yield n` | `yield return n;` | same ownership and close | suspending cursor | C# forbids yield in try with catch |
| Advance | `for(const x of xs)` | `foreach(var x in xs)` | matching cursor | checked next with separate failure and exhaustion | a failing producer cannot look empty |
| Element | `for(const x of xs)` | `foreach(var x in xs)` | by value | ref to array element | a lent row is not a copied row |
| Entry | `for(const [k,v] of m)` | `foreach(var (k,v) in m)` | exact order and copy | live entry cursor | removed keys must be skipped |
| Scalar | `for(const c of s)` | `foreach(var c in s.EnumerateRunes())` | matching scalar rules | typed decoder | a supplementary character spans two UTF-16 units |
| Produce | `for(const n of gen())` | `foreach(var n in Gen())` | matching close | restore source before item | delivery failure must release the correct owner |

OpenCompute, Quoted, RequirementTarget and EvaluationTarget have no executable representation. Reject any that reach output.

### Built-in calls

Read BuiltInTarget.operation, the selected type and ordered inputs. The checked operation carries any required Bound, Find, replacement, delivery or end. The following rows use the ordinary expression under the stated condition. Each alternate preserves the specified difference. Plain arrays and spans use Length, growable containers use Count. A helper name describes the operation required of the runtime.

| member | source | usual C# | when | other form | reason |
|---|---|---|---|---|---|
| builtShared | `new Shared(x)` | `var s=x` | identity already a reference and final claim invisible | `new Shared<X>(x)` | wrap a value payload once. Weak observers require a strong count. |
| builtAtomic | `new Atomic(n)` | `ValueTuple.Create(new StrongBox<int>(n))` | word through 32 bits | single long cell for 64 bits | byte and bool need typed numeric conversion, never reinterpret adjacent bytes |
| builtMutex | `new Mutex(x)` | `var gate=new System.Threading.Lock()` | private gate paired with payload | `new Protected<X>(x)` | a guard can carry the exit obligation past the lexical lock |
| builtError | `new Error(s)` | `new Exception(s)` | only an ordinary message is needed | `new ErrorValue(s)` | a source error is also a value. Throwing it must retain its checked site. |
| builtErrorText | `e.message` | `e.Message` | plain string result | `e.Text` | return the original range when the message is lent |
| builtWeaken | `s.weak()` | `new WeakReference<X>(x)` | never for observable language weakness | `new Weak<X>(s.Header)` | GC reachability can extend past the last checked strong claim |
| builtUpgrade | `w.upgrade()` | `w.TryGetTarget(out var x)` | insufficient for a language weak reference | `w.Header.TryAcquire()` | increment a positive count atomically. Zero before finish cannot be revived. |
| builtLoad | `a.load()` | `Interlocked.CompareExchange(ref cell,0,0)` | shared int, matching order | `Decode(Interlocked.CompareExchange(ref bits,0L,0L))` | bool and narrow widths use their checked domain. A proved thread-local cell can read directly. |
| builtStore | `a.store(n)` | `Interlocked.Exchange(ref cell,n)` | shared int, matching order | `Interlocked.Exchange(ref bits,Pack(n))` | convert narrow and bool before a single atomic update. Thread-local store may be direct. |
| builtCompareExchange | `a.compareExchange(e,d)` | `Interlocked.CompareExchange(ref word,comparand:e,value:d)` | int or long | encode each input and decode the returned word as in part 5 | both arguments run in order even on mismatch, one strong operation returns the old value |
| builtLock | `using g = gate.lock()` | `lock(gate){Use(x);}` | lexical exit and no reentry | `using var guard=gate.Acquire(site)` | CLR locks permit recursion. Source reentry must fail. Moved guard ends at checked exit. |
| builtCount | `xs.count` | `xs.Length` | array or span. Use xs.Count for list, map and set. | `checked((uint)xs.Count)` | convert to source count width. Count live entries only, excluding tombstones. |
| builtAdd | `xs.add(v)` | `xs.Add(v)` | growable list with value access | `items.EnsureOne(); items.Buffer[items.Count++]=v` | a later mutable element alias requires an array backing |
| builtInsert | `xs.insert(i, v)` | `xs.Insert(i,v)` | proved through bound and value access | `items.InsertChecked(i,v,site)` | validate i<=count before moving the suffix. Preserve a language bounds fault. |
| builtAppend | `[...xs]` | `xs.AddRange(source)` | plain element copies and compatible source | `xs.AppendCopies(source)` | copy each observable element and unwind the completed prefix if a copy fails |
| builtAppendOwned | `[...move(xs)]` | `xs.AddRange(source)` | whole plain range, source dead | `xs.TakeRange(source)` | transfer the element duties. Ending both ranges would run finish twice. |
| builtPop | `xs.pop()` | `if(xs.Count>0){v=xs[xs.Count-1];xs.RemoveAt(xs.Count-1);}` | ordinary list. Else assign null. | `v=xs.TakeLastOrNull()` | return the owner without ending it. Empty returns absence, distinct from zero. |
| builtRemove | `xs.remove(i)` | `var v=xs[i]; xs.RemoveAt(i)` | bounds established and actual element moves | `var v=xs.TakeAt(i,site)` | fail before shifting. Vacate the last live cell without another end. |
| builtExchange | `xs.exchange(i, j)` | `(xs[i],xs[j])=(xs[j],xs[i])` | saved indices, both checks already passed | `Check(i); Check(j); Swap(ref a[i],ref a[j])` | an invalid i wins over invalid j. Equal indices still check and preserve the element. |
| builtClear | `xs.clear()` | `xs.Clear()` | no visible element end | `var tail=xs.DetachAll(); EndReverse(tail)` | count becomes zero before a hook sees it. Remaining ends run even on failure. |
| builtReserve | `xs.reserve(n)` | `xs.EnsureCapacity(n)` | capacity request fits signed CLR length | `items.EnsureCapacity(Length(n,site))` | large unsigned n must not wrap. Preserve relocation and alias rules. |
| builtResize | `xs.resize(n, v)` | `xs.RemoveRange(n,xs.Count-n)` | shrink with no visible end. On growth use Add in a loop. | `xs.ResizeWithEnds(n,v)` | growth copies v independently. Shrink releases the detached suffix in descending order. |
| builtPart | `xs.slice(i, j)` | `a.AsSpan(i,j-i)` | local read range after ordered checks | `a.AsMemory(i,j-i)` | a saved read range cannot store a span across await |
| builtPartToChange | `const s: mut<Slice<int32>> = xs.slice(i, j)` | `Span<T> part=a.AsSpan(i,j-i)` | exclusive call or local interval | `Memory<T> part=a.AsMemory(i,j-i)` | kept mutation must reach the original array, never ToArray |
| builtMap | `new Map<string, X>()` | `new Dictionary<K,V>(comparer)` | no ordered observation or entry projections | `new OrderedMap<K,V>(comparer)` | a remove followed by insert can reuse an earlier slot in Dictionary |
| builtSet | `new Set<string>()` | `new HashSet<K>(comparer)` | no ordered observation | `new OrderedSet<K>(comparer)` | checked enumeration and visible ends require insertion rank |
| builtGet | `m.get(k)` | `m.TryGetValue(k,out var v) ? v : null` | plain copied value, target typed nullable | `m.TryGetValue(k,out var v) ? Copy(v) : null` | a copied mutable record may need independent backing |
| builtPut | `m.set(k, v)` | `m[k]=v` | no visible duty on overwritten value or incoming key | `m.PutAndEnd(k,v)` | equal keys retain the old rank. End the displaced value and duplicate key in checked order. |
| builtReplace | `m.replace(k, v)` | `bool hit=m.TryGetValue(k,out var old); m[k]=v` | value access with pure key equality | `m.SwapValue(k,v)` | return the old owner or absence. The old value must survive replacement. |
| builtTake | `m.remove(k)` | `m.Remove(k,out var old)` | no observable key end | `m.TakeAndEndKey(k)` | the stored key is detached and ended, the value is transferred to the caller |
| builtInclude | `set.add(k)` | `set.Add(k)` | plain key and unordered use | `set.Include(k)` | a duplicate owned key must end even when Add returns false |
| builtExclude | `set.remove(k)` | `set.Remove(k)` | plain key and unordered use | `set.Exclude(k)` | end the actual removed key exactly once, even when a different equal key was passed |
| builtFound | `m.has(k)` | `found` | use the boolean already produced by TryGetValue | `entryIndex!=Missing` | ordered table Find already selected one entry. A second search could repeat key work. |
| builtJoin | `parts.join(",")` | `string.Join(",",parts)` | ordinary strings with one separator | `Text.Join(parts,separator)` | stored ranges must copy only their live spans, including an empty first part |
| builtIsEmpty | `s.isEmpty` | `s.Length==0` | plain string | `s.Span.IsEmpty` | a zero-length view may have a nonempty backing |
| builtByteCount | `s.byteCount` | `Encoding.UTF8.GetByteCount(s)` | valid full text and signed length fits | `Utf8Count(s.Span)` | count only the view. A UTF-8 count may exceed int.MaxValue even when UTF-16 length fits. |
| builtCharacterCount | `s.characterCount` | `foreach(var r in s.EnumerateRunes()) n++` | valid string and count fits | `CountRunes(s.Span)` | supplementary characters count once. Span rune enumerators need a loop. |
| builtCompare | `s.compare(t)` | `string.CompareOrdinal(s,t)` | both inputs in BMP or known equivalent ordering | `CompareScalar(s,t)` | U+10000 sorts after U+E000 as scalars and before it in UTF-16 ordinal order |
| builtContains | `s.contains(t)` | `s.Contains(t,StringComparison.Ordinal)` | whole strings | `s.Span.Contains(t.Span,StringComparison.Ordinal)` | exclude matches outside either view |
| builtStartsWith | `s.startsWith(t)` | `s.StartsWith(t,StringComparison.Ordinal)` | whole strings | `s.Span.StartsWith(t.Span)` | the prefix starts at the slice offset, not at backing index zero |
| builtEndsWith | `s.endsWith(t)` | `s.EndsWith(t,StringComparison.Ordinal)` | whole strings | `s.Span.EndsWith(t.Span)` | the suffix must end at the view limit |
| builtSplit | `s.split(t)` | `s.Split(t,StringSplitOptions.None)` | nonempty literal separator, owning string results | `CheckSeparator(t,site); SplitRanges(s,t)` | empty separator is a specified error. Lending results cannot materialize new strings. |
| builtReplaceAll | `s.replaceAll(t, u)` | `s.Replace(t,u,StringComparison.Ordinal)` | nonempty t and full strings | `CheckSeparator(t,site); ReplaceRanges(s,t,u)` | map empty search to the language fault before replacement |
| builtTrim | `s.trim()` | `s.Trim()` | same whitespace set and materialized result | `s.Span.Trim()` | no differing whitespace found in e052359. Both include U+0085 and exclude U+FEFF. Return a range when lent. |
| builtUpper | `s.upper()` | `s.ToUpperInvariant()` | only with equivalent language casing, e.g. ASCII | `UpperByTable(s)` | full uppercase can expand ß to SS, which simple casing cannot express |
| builtLower | `s.lower()` | `s.ToLowerInvariant()` | only with equivalent language casing, e.g. ASCII | `LowerByTable(s)` | contextual final Greek sigma depends on surrounding cased characters |
| builtToBytes | `s.toBytes()` | `Encoding.UTF8.GetBytes(s)` | whole valid string | `Encoding.UTF8.GetBytes(s.Span,destination)` | use the requested range without materializing the prefix or suffix |
| builtStart | `s.start` | `new Position(s,0)` | first boundary | — | zero offset must retain the source value for foreign-position checks |
| builtEnd | `s.end` | `new Position(s,s.Length)` | whole string | `new Position(s,s.Span.Length)` | end refers to this view and is a legal boundary even for empty text |
| builtFind | `s.find(t, p)` | `s.IndexOf(t,start,StringComparison.Ordinal)` | valid start belonging to equal text | `FindPosition(s,t,CheckedOffset(s,p))` | reject foreign starts and convert -1 to absence |
| builtFindLast | `s.findLast(t)` | `s.LastIndexOf(t,StringComparison.Ordinal)` | whole strings | `LastPosition(s,t)` | map -1 to absence and a match to its source and offset |
| builtSlice | `s.slice(p, q)` | `s.AsMemory(i,j-i)` | validated ordered boundaries | `SliceChecked(s,p,q,site)` | validate each source first. Reverse endpoints have a distinct order error. |
| builtOffset16 | `s.offset16(p)` | `p.Offset` | known equal source | `CheckSameText(s,p.Source); return p.Offset` | equal text may reside in different buffers. Foreign text must fail. |
| builtAt16 | `s.at16(i)` | `new Position(s,i)` | boundary proved | `AtBoundaryOrNull(s,i)` | an interior surrogate offset is absent |
| builtAfter | `p.after(t)` | `s.AsSpan(i).StartsWith(t)` | match predicate | `match ? new Position(s,i+t.Length) : null` | advance by matched UTF-16 units only on success |
| builtNext | `p.next()` | `Rune.GetRuneAt(s,i).Utf16SequenceLength` | not at end | `i==s.Length ? null : new Position(s,i+width)` | a supplementary scalar advances two units. The final boundary has no successor. |
| builtPrevious | `p.previous()` | `i-1` | single-unit predecessor | `i==0 ? null : PreviousBoundary(s,i)` | skip a low surrogate and return absence at start |
| builtCode | `p.code` | `Rune.GetRuneAt(s,i).Value` | inside text | `i==s.Length ? null : Rune.GetRuneAt(s,i).Value` | the legal end boundary has no scalar |
| builtParse | `int32.parse(s)` | `int.TryParse(s,NumberStyles.AllowLeadingSign,CultureInfo.InvariantCulture,out var n)` | matching integer grammar after validation | `ParseDomain(s,domain)` | reject extra whitespace, trailing NUL or out-of-range output. BFloat requires direct rounding. |
| builtFromCode | `string.fromCode(n)` | `new Rune(n).ToString()` | known valid scalar | `Rune.TryCreate(n,out var r) ? r.ToString() : null` | a surrogate or out-of-range value must yield absence rather than throw |
| builtFromBytes | `string.fromBytes(bytes)` | `Encoding.UTF8.GetString(bytes)` | proved valid UTF-8 | `StrictUtf8OrNull(bytes)` | use UTF8Encoding(false,true) and translate DecoderFallbackException. Replacement characters change invalid input. |
| builtRegExp | `new RegExp(s, flags)` | `new Regex(s,options)` | only if grammar, offsets and scalar semantics coincide | `new Pattern(s,flags,site)` | a dot must consume one scalar, including a supplementary pair. Preserve the first grammar error. |
| builtTest | `re.test(s)` | `re.IsMatch(s)` | matching engine and flags | `pattern.Search(s,0)!=null` | language Unicode property matching uses the selected tables |
| builtMatch | `re.find(s, p)` | `re.Match(s,start)` | equivalent pattern and validated start | `pattern.Find(s,CheckPosition(s,p))` | a foreign start fails before search and a miss is null |
| builtMatches | `re.findAll(s)` | `re.EnumerateMatches(s)` | ephemeral enumeration with equivalent engine | `pattern.FindAll(s)` | a returned producer keeps its text alive, advances empty matches by one scalar and closes once |
| builtSwap | `s.replace(re, t)` | `re.Replace(s,t,1)` | first match and same replacement grammar | `pattern.ReplaceFirst(s,t)` | literal replacement must not interpret $1 as an unintended group reference |
| builtSwapAll | `s.replaceAll(re, t)` | `re.Replace(s,t)` | same engine and replacement grammar | `pattern.ReplaceAll(s,t)` | nonoverlapping scan must advance zero-width matches by a scalar |
| builtRewrite | `s.replace(re, f)` | `re.Replace(s,m=>f(m),1)` | callback and engine match | `pattern.Rewrite(s,f)` | provide source ranges to the callback and preserve its failure |
| builtRewriteAll | `s.replaceAll(re, f)` | `re.Replace(s,m=>f(m))` | callback and engine match | `pattern.RewriteAll(s,f)` | stop before the next match when a callback fails |
| builtDivide | `s.split(re)` | `re.Split(s)` | no captures or edge rules that change the result | `pattern.Divide(s)` | Regex.Split includes captured separators. Skip empty boundary matches per language rule. |
| builtMatchText | `hit.text` | `m.Value` | materialized full match | `s.AsMemory(m.Index,m.Length)` | a lent match must retain its original range |
| builtMatchStart | `hit.start` | `m.Index` | local offset only | `new Position(s,m.Index)` | offset alone loses the source for subsequent comparisons |
| builtMatchEnd | `hit.end` | `m.Index+m.Length` | local end only | `new Position(s,m.Index+m.Length)` | retain the exclusive boundary even for an empty match |
| builtGroup | `hit.group(1)` | `m.Groups[i].Value` | known participating group | `g.Success ? Capture(g) : null` | check i first. Unmatched differs from a matched empty group. |
| builtGroupStart | `hit.groupStart(1)` | `m.Groups[i].Index` | known participating group | `g.Success ? new Position(s,g.Index) : null` | group number out of range fails. Absent start differs from zero. |
| builtGroupEnd | `hit.groupEnd(1)` | `g.Index+g.Length` | known participating group | `g.Success ? new Position(s,g.Index+g.Length) : null` | a missing end is absent, not the end of an empty group |
| builtNamed | `hit.group("id")` | `m.Groups["id"].Value` | known participating name | `LookupGroup("id",site)?.Text` | unknown name faults and a known unmatched name yields absence |
| builtNamedStart | `hit.groupStart("id")` | `m.Groups["id"].Index` | known participating name | `LookupGroup("id",site)?.Start` | unknown name faults and an unmatched group has no source position |
| builtNamedEnd | `hit.groupEnd("id")` | `g.Index+g.Length` | known participating name | `LookupGroup("id",site)?.End` | unknown name faults. Retain the source of a participating exclusive end. |
| builtUnknown | `Unknown.from(x)` | `object? u=x` | boxed type uniquely describes the payload | `new Unknown(kind,x)` | foreign handles and source numbers can share CLR representations |
| builtAsText | `u.asString()` | `u as string` | plain string with a unique source type | `u.Kind==TextKind ? u.Text : null` | an opaque handle containing a string is not a language string |
| builtAsTruth | `u.asBoolean()` | `u as bool?` | plain boxed truth | `u.Kind==TruthKind ? u.Truth : null` | a boxed numeric one must never project as true |
| builtAsNumber | `u.asNumber<int32>()` | `u as int?` | only boxed int can match | `ProjectExact<int>(u)` | exact wider-source conversions can succeed. Reject overflow, fractional loss and lost negative zero. |
| builtIsAbsent | `u.isAbsent()` | `u is null` | null encodes only absence | `u.Kind==Absent` | foreign null handles must obey their checked boundary representation |
| builtReplaceValue | `replace(x, y)` | `var old=x; x=y` | stable local with evaluated RHS | `var old=Replace(ref place,y)` | select a computed place once and return its old owner without running finish |

## A3. References

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Call loan | `bump(a[i])` | `bump(ref a[i])` or `in` | ends at call, checked access mode | evaluate base and i once | `bump(a[next()])` must call next once |
| Local loan | `const q:mut<int32>=p` | `ref int q=ref p` | scoped interval, one source | conditional ref or assign on edges | `k?a:b` needs the selected alias, no dummy address |
| Field loan | `this.n=n` with `n:mut<int32>` | direct field when captured owner is known | checked path through holder | `ref int Value=>ref rows[i].points` | record inside a list must stay writable after compaction |
| Function capture | `()=>{n+=1;}` | `()=>n++` | owned local | managed place captured once | C# CS1628 for a captured ref parameter |
| Suspended loan | `q+=await f()` | load through owner on resumption | interval crosses wait | save array and index, reacquire ref at use | CS9217 for a ref across await. Preserve old operand evaluation. |
| Result loan | `first(x:int32,y:int32):borrow<int32,x>{return x;}` | `return ref x` | direct eligible result | return caller's managed place, select by checked result path | `const q=first(x,y)` kept over a wait needs its owner |
| Two element edits | `a.exchange(i,j)` | two array refs | approved checked operation | check i then j before first write | equal indices and failure of j must preserve a |
| Exported alias | `export function bump(n:mut<int32>){n+=1;}` | `bump(ref int n)` | ends in call | typed holder for retained alias, CSHARP_EXPORT if prohibited | a returned closure cannot own a caller stack ref. Copy-back hides reentry. |

Checked loan sources, the checked intervals and result bindings select these rows. A choice of roots is a closed tagged place. A same-call callback can use a stack-only context supplied the real ref at invocation. A projected index never replays a lookup or a check on a changed container.

## A4. Statements and releases

Prefer structured loops. The checked nesting, target and step determine whether a structured loop works. Use goto only for an outer loop exit or an exit without a structured C# form. A finalizer cannot transfer control out of a CLR finally. Carry its selected exit explicitly.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Value loop | `for(const r of rows)` | `foreach(var r in rows)` | sequential, stable elements, copyable | `for(int i=0;i<count;i++)` with ref | updating a record needs the actual element |
| Conditional loop | `while(b()) f();` | `while(b()) f();` | single test | `while(true){var b=b(); if(!b) break; f();}` | test temporary can require release before f |
| Step loop | `for(let i=0;i<n;i++)` | `for(int i=0;i<n;i++)` | step fits header | explicit step at checked edge | `continue` must still execute a multi-statement step |
| ReturnExit | `return f()` | `return f();` | no pending replacement | save result across finish | a failed finish can require ending returned ownership |
| BreakExit | `break` | `break;` | nearest loop | branch to checked outer exit | a named outer break skips two loops |
| ContinueExit | `continue` | `continue;` | nearest matching step | branch to named step | an outer continue must step the outer loop only |
| ThrowExit | `throw e` | `throw e;` | checked error | attach checked failure site | an error raised from cleanup can enter another handler |
| Handler | `catch(e){g(e)}` | `catch(Fault e){g(e);}` | checked protected region | route pending failure | an inner finish can fail while leaving the body |
| Finalizer | `finally{g()}` | `finally { g(); }` | CLR replacement rules match | pending exit and explicit dispatch | C# forbids a return from finally |
| No visible end | `const a=[1,2]` | no statement | no checked observable end reachable | — | GC reclaims storage |
| Visible end | `move(ticket).close()` | `ticket.Close();` | explicit transfer | guard conditional obligation | moving in one branch precludes an unconditional second finish |
| Several ends | `let a=f(); let b=g();` | nested try/finally | same checked sequence and failure | typed pending frames | deep lists of owners must end in the checked order even when one end fails |

## A5. Output text

Use these forms whenever the checked facts permit them. Spelling is derived from the checked declaration and its scope. Internal names only fill gaps or disambiguate.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Operand | `return f(g(x))` | `return f(g(x));` | single next use, same checked order, no intervening effect, cleanup or suspension | local for an earlier evaluated operand | `let a=f(); g(); return a;` must call f first |
| Single binding | `let total:int32=0` | `int total=0;` | source slot | separate temporaries only for simultaneous live versions | `[a,b]=[b,a]` needs old values |
| Type | `class Ticket` | `Ticket` | name available | stable suffix | two imports of Ticket can collide |
| Function name | `function sum()` | `sum()` | internal free name | disambiguate specializations | separate sum specializations can have the same CLR signature |
| Field | `points:int32` | `int points;` | free field name | escape keyword | `event` needs `@event` |
| Local | `let credit=f` | `var credit=f;` | free name | scoped suffix | C# prohibits some inner shadowing |
| Constant | `let n:int32=3` | `int n=3;` | exact literal | typed bit conversion only for exceptional bit patterns | NaN payloads can be lost on printing |
| Text literal | `let s="ab"` | `Text s="ab";` | literal range | escaped UTF-16 units when required | a quote or newline would break ordinary syntax |
| Declaration order | `const a=f(); const b=g(a);` | source order | available checked declarations | ordered initialization method | g must follow f even across modules |

Preserve authored names and case on every declaration and reference,
including parameters, methods and interfaces. Escape reserved words with
@. Add a suffix only for a collision in the actual CLR declaration space.
Resolve imported CLR identifiers with their original spelling.

## Review cases for emitted source

| Case | Program | Required output and check |
|---|---|---|
| R1 | `new Ticket(i).read()` | A constructor and a method on Ticket. Use the real receiver. Never lose a write to a copy. Preserve prefix cleanup on failure. |
| R5 | `switch(n){case 1: f(); break; default: g();}` | A C# switch over a single evaluation. Preserve fallthrough, ordered effectful case tests and nested exits. Use tests where labels cannot express the comparison. |
| R6 | `if(ok) run(); if(false) stop();` | No empty else or constant branch. Keep all effects of a known test and every live cleanup. |
| R7 | `let n:int32=3;` | Print 3. Use the suffix or cast needed by the CLR type. Preserve extremes, signed zero, nonfinite values and payloads. |
| R10 | `function id(x:int32){return x;}` | A fault-free output has no site table, empty switch or unused fault support. Keep sites of all remaining failures. |
| R11 | `const f=()=>3;` | A callable without a visible end has no release step. A captured obligation still runs in checked order. |
| R12 | `interface Shape {area():int32}` | Keep Shape and area. Check case-sensitive near collisions, keyword escapes and references after specialization. |

## Checked selections

Use the indicated output only for the checked input listed. A dash means no extra C# statement. The consumer still honors the fact. Part 3 supplies all actions in the half-open interval from first to after. Control may fall through only to its actual lexical successor. An explicit continuation must carry a pending result, error or close across a finalizer that can change it.

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Kernel launch | `launch(kernel)` | Launch, fixed function, device entry, captures, access and feature plan | Refuse at the launch with CSHARP_LINK. There is no C# device entry. |
| PlaceRoot.SlotId | `x` | Slot, type and scope | Use the actual local or the selected frame field. |
| PlaceRoot.ModuleConstantId | `return table[0]` | Module constant identity | Read the static readonly field. No local copy for a loan. |
| FieldStep | `p.x` | Layout position | Select the field in layout order, e.g. `p.x`. |
| SharedStep | `v.name` | Position for each possible arm | Switch once on the active arm and select its common field. |
| ElementStep | `xs[i]` | Saved index and matching bound or admitted projection | Use the evaluated array offset, e.g. `a[i]`. Do not evaluate i twice. |
| EntryStep | `e.key` | Same present entry, key or value | Use the successful Find or iteration position, e.g. `entries[i].Key`. |
| ArmStep | `if (is<A>(v)) see(v)` | Active alternative | Project only the active typed payload, e.g. `v.A`. |
| TargetStep | `n += 1` | Referent of n passed for change | Dereference the selected place, e.g. `place.Value`. |
| PayloadStep | `s.value` | Shared or guard payload | Follow the guard or strong owner to its payload, e.g. `guard.Value`. |
| Operand.PlaceId | `x + y` | Observe when operation runs | Read the selected storage without consuming it. |
| Operand.ConstantId | `x + 1` | Read constant | Print the literal or typed static value. |
| Taken.SlotId | `f(move(x))` | Prepared input transfers once | Pass the slot once and vacate its obligation. |
| Taken.ConstantId | `f(1)` | Constant delivery | Pass the constant directly or materialize one owned copy. |
| InputSlot | `function f(x: X) {}` | Position including receiver | Declare one formal at its input position. |
| CaptureSlot | `() => x` | Environment position | Use the actual captured variable or its owner field. |
| localSlot | `let x = a` | Writable name or handler | Declare a writable local at first definition. |
| constantSlot | `const x = a` | Single initialization per entry | Initialize once per entry. Use a local unless it is a C# constant expression. |
| temporarySlot | `f(g())` | Prepared value or loan | Nest under At.here, otherwise spill at definition. |
| loopSlot | `for (const x of xs) use(x)` | Progress or source | Keep the cursor between rounds, outside the loop body. |
| resultSlot | `return x` | Prepared transfer or constructor receiver | Return directly or keep the pending delivery through cleanup. |
| Own | `x: owned<X>` | Owner and remaining duties | Pass by value and transfer its end duty. |
| Read | `x: borrow<X>` | Shared observation | Use in, readonly span or a retained read place. |
| Change | `x: mut<X>` | Exclusive change | Use ref, writable span or a retained mutable place. |
| Constant lifetime | `return null` | Constant or absent backing | No release. A constant has program lifetime. |
| Path hold | `xs[i] += f()` | Pin to Unpin, no access granted | Save the selected receiver and offset before other arguments. |
| Single observation | `if (is<A>(v)) f()` | Use order and original permission | Read the arm tag once at the test. |
| Call only | `see(p.x)` | Input rule, until and no retention | Pass the original location by in or ref. |
| Local or reborrow | `const y: borrow<X> = p.x` | Support chain, through and parent | Use a local ref under C# ref safety. Keep a required parent alive. |
| Round | `for (const x of xs) see(x)` | Progress, body scope and continue | Bind each element inside its own round. |
| Two disjoint ranges | `const [a, b] = s.split(i)` | Split results and separate support | Use two nonoverlapping span slices. Never copy to obtain disjointness. |
| Through result | `return p.x` | ResultBinding, receiver or input and carried path | Return ref for a direct byref result, otherwise return its managed place. |
| Through aggregate | `const v = { item: p }` | Field mode and TypeContents | Store the owner and evaluated path in the field. |
| Through closure | `const f = () => p.x` | Capture.source, value, use and content | Capture the owner once in a delegate environment. |
| Through interface | `readAsInterface(p)` | Delivery, view, owned and incoming edges | Store the original receiver or a typed place in the dispatch value. |
| Through callback or provider | `subscribe(f)` | retained, calls.later and calls.overlapping | Use a delegate over a stable location when the callback survives the call. |
| Through suspension | `use(x, await next())` | frame, live supports, indices and stableAddress | Save owner and offsets before waiting. Reacquire the ref when used. |
| Through cleanup | `try { f() } finally { use(x) }` | Action uses, waiting and closing | Retain the owner through the final use in the handler or cleanup. |
| Thread or device | `launch(kernel)` | sendable, shareable, transfer, device plan | Transfer to a permitted worker. Refuse device demand at its checked site. |
| Local storage | `const f = () => n` | inside permission and repetition | Use a local when the range ends in this activation. |
| Escaping storage | `return () => n` | No inside proof, retain captures | Keep a field in an ordinary managed object. |
| Frame storage | `await work()` | Frame containment, maker and recursion group | Keep a managed state machine field, never a byref. |
| Stable storage | `use(xs[i], await f())` | LivePlace.stableAddress and held paths | Keep the evaluated array and offset. Do not relocate a backing under an active loan. |
| Captured owner | `() => move(x)` | Capture value mode Own | Capture once and transfer the end duty into the environment. |
| Captured read | `() => see(x)` | Capture value mode Read | Read through a readonly managed place. |
| Captured change | `() => bump(x)` | Capture value mode Change | Write through the original location, including on reentry. |
| Capture without environment | `const f = twice` | Known target and FunctionEnd | Use a static method group. No environment. |
| Storage needs | `bump(p.x)` | LoanFlow nodes, same, crosses, replaced, changed, compared, owned and outside | No statement. Addressable storage must exist at the checked use. |
| Last use | `see(p)` | LoanSources.of, lastUses and lastOperations | No statement. Later reuse still requires a separate grant. |
| Ordinary | `function f(): void {}` | Synchronous entry | Ordinary static method with receiver first if present. |
| Terminal | `@finish end(this: owned<X>): void {}` | Terminal receiver ends fields | Run the terminal receiver body, then its remaining field ends. |
| Constructor | `constructor() {}` | Begin receiver held through finalizers | Keep the receiver unexposed until construction and finalizers permit delivery. |
| Task | `async function f(): Task<void> {}` | Inner result and execution errors | Use Task for matching semantics, otherwise the checked job protocol of part 5. |
| Sequence | `function* f(): Sequence<int32> { yield 1 }` | Start before first request | Use IEnumerable for matching close or the part 5 cursor. |
| AsyncSequence | `async function* f(): AsyncSequence<int32> { yield 1 }` | Request and wait | Use IAsyncEnumerable for matching close or the part 5 async cursor. |
| Declaration | `const x = f()` | Slot and first store | Initialize at first store. No replacement end. |
| Expression | `f()` | Effects, discarded result and possible Background | Write the call. Detach only for Background. |
| Assignment | `x += n` | Pinned path, old read, computation and Write | Evaluate the place once, compute RHS, follow the checked Write. |
| Pattern | `const [x] = move(xs)` | Unpack or pattern intervals | Take the named indices and retain the checked remainder for cleanup. |
| Block | `{ use(x) }` | Root or Scope | Open a lexical block. Add a cleanup region only for observable work. |
| Statement.If | `if (ok) a(); else b()` | Choose and reached arms | Write if and else only for reached blocks. |
| Short circuit | `ok && ready()` | Choose and selected arm | Use && or or only when the right arm can stay conditional. |
| Conditional value | `ok ? x : y` | Choose, branch stores and nesting | Use ?: only for a permitted common result. Otherwise assign on the chosen edge. |
| While | `while (ok) f()` | Leading guard in Loop.body | Use while with an equivalent guard, else a leading checked break. |
| Do | `do { f() } while (ok)` | Trailing guard in Loop.step | Use do with an equivalent trailing test, else run the checked step on continue. |
| For | `for (let i = 0; i < n; i += 1) f(i)` | Initializer, guard, Loop.step | Use for where the initializer and step fit and keep order. |
| Traversal | `for (const v of xs) f(v)` | request(loop), walk, traversal or relay | Use foreach with the checked request. Use an indexed loop for an addressable element. |
| Await traversal | `for await (const v of stream) f(v)` | Produce.waits and frame | Use await foreach only if loss and close agree. Otherwise advance the checked cursor explicitly. |
| Catch | `try { f() } catch (e) { g(e) }` | Protect.handler, including cleanup errors | Catch language failures including those from cleanup. |
| Finally | `try { f() } finally { g() }` | Protect.finalizer, pending and continuations | Use finally for compatible exits. Dispatch a displaced return outside the CLR finally. |
| Using | `using t = acquire()` | Lexical duty and checked exit | Use using only for matching lifetime, failure and release order. |
| EnterBody | `function f(): void {}` | Root entry | Run entry flag changes before the first body operation. |
| Edge | `f()` | Operation and way | Run its exit actions in order before the successor. |
| Empty | `if (b) {}` | Empty block identity | Run empty-block actions before fallthrough. An empty block may still release. |
| Replace | `x = y` | Held incoming value and old parts | Save the incoming value, end occupied storage and install once on the specified routes. |
| Shorten | `xs.clear()` | Detached range | Detach the suffix before its first end. |
| Suspend | `await t` | Actual pause and frame | Save required frame fields and register the close route before yielding control. |
| FailedEnd | `xs.clear()` | Suffix after consumed duty | Start the failed action’s remaining tail. Never repeat that action. |
| completed | `f()` | Normal edge | Continue at the verified normal successor. |
| failed | `throwingCall()` | Operation error | Deliver the checked error after this edge’s actions. |
| closed | `yield x` | Immediate close | Run the close route before returning to the closer. |
| left | `break` | Transfer | Use the explicit source exit after all intervening actions. |
| yes | `if (b) f()` | True block | Execute only the true block. |
| no | `if (b) f(); else g()` | False block | Execute only the false block. |
| ended | `for (const v of xs) f(v)` | Exhaustion block | Exit iteration without reading an item or swallowing a failure. |
| Normal | `f()` | Ordinary reason | Fall through after the normal tail. |
| Returning | `return x` | Saved transfer | Keep the pending result through all successful ends. |
| Raising | `throw e` | Error slot | Propagate the winning error after the required cleanup. |
| Breaking | `break` | Leave loop | Exit the selected loop after its checked tail. |
| Continuing | `continue` | Enter step | Resume at the selected step after its checked tail. |
| ClosingBody | `await t` | Closing with optional error | Deliver close after outstanding requests and ends resolve. |
| Result.Void | `return` | No occupant | Use return without a value. |
| Result.Value | `return x` | Slot, type and mode | Transfer the pending value once on success. |
| Possible | `f()` | Route and first action | Emit the reached path and its checked work. |
| Impossible | `if (false) f()` | Proof id | Emit nothing for this alternative. |
| Unreachable | `if (false) f()` | No entry | Emit nothing for an unreachable edge. |
| ExcludedArm | `if (x !== null) see(x)` | Branch proof | Omit only the excluded arm. |
| ResolvedEffect | `infallible()` | Excluded error | Omit only the disproved failure path. |
| ProvedCheck | `a[0]` | Admitted bound when a check exists | Omit the separate language guard for this exact check. Keep safe array access. |
| NoSuchOutcome | `!ok` | Inapplicable outcome | Emit nothing for a nonexistent outcome. |
| First | `{ f() }` | Block entry | Enter the first operation in the supplied block. |
| Next | `f(); g()` | Next operation | Fall through to the next checked operation. |
| Completed | `if (ok) f()` | Enclosing completion | Continue at the enclosing normal successor. |
| LoopBody | `while (ok) f()` | Start round | Enter the body, bypassing the step only on this edge. |
| LoopStep | `continue` | Run step | Run the selected step exactly once. |
| AfterLoop | `break` | Loop completion | Continue after the selected loop, skipping its step. |
| Paused | `await t` | Contextual frame | Keep state in the suspended activation. Execute no resume work yet. |
| ResumeWaiting | `finally { f() }` | Restore saved route | Reinstate the saved exit after the finalizer completes normally. |
| Caller | `return x` | Deliver result | Return the result to the caller. |
| CallerError | `throw e` | Deliver error | Propagate the pending Fault to the caller. |
| Closer | `yield x` | Close with optional failure | Deliver the checked close outcome once. |
| Stop | `stop()` | Terminal destination | No successor. If a nonreturning provider returns, report the broken contract. |
| RunEnd | `{ const t = open() }` | Release place, type, guard and plain | Run the hook or release only the selected live owner. |
| Select | `if (b) take(move(x))` | Select path, then suffix | Choose the checked continuation by its supplied flag. |
| Install | `x = move(y)` | Install once even after old end fails | Install the saved replacement once, even after an old end fails where specified. |
| EndRemaining | `xs.clear()` | Advance cursor before each end | Visit only the remaining live parts in their supplied order. |
| Lose | `try { return x } finally { throw e }` | Dispose displaced result or relinquish loan | End a displaced owned result, or relinquish its loan without ending the referent. |
| Always | `{ const x = open() }` | Unconditional duty | Emit the visible duty without an occupancy test. |
| ByFlag | `if (ok) consume(move(x))` | Test occupancy bit | Test the checked occupancy flag before the action. |
| IfReady | `yield item` | Unclaimed offer at close | Test the unclaimed offer on close before ending it. |
| FirstStore | `let x = f()` | No old occupant | Initialize without reading or ending the old slot. |
| Occupied | `x = f()` | Old parts | End old live parts before installation. |
| Replacement.Conditional | `if (b) consume(move(x)); x = f()` | Flag selects replacement | Test occupancy and follow the selected replacement route. |
| Whole | `x = move(y)` | Remaining whole storage | Use the entire indicated remaining storage. |
| Range | `xs.resize(0, v)` | Detached interval | Use the detached half-open interval and no other element. |
| ReverseDeclaration | `{ const p = makePair() }` | Complete fields, last first | End live fields from last declaration to first. |
| DescendingIndex | `xs.clear()` | Elements, last first | End live elements from greatest index to least. |
| NoEnd | `const n = 1` | No release | No statement, flag, jump or protected region. |
| Storage | `let xs: int32[] = []` | Storage only | No statement for GC reclamation. Keep any nested observable ends. |
| Cleanup | `const x = open()` | Hook then remaining parts | Run the hook before remaining live parts. |
| FieldPart | `p.x` | Owned field | Project the specified field only. |
| ArmPart | `x: A \| B` | Active payload | Select only the active tagged payload. |
| ElementsPart | `xs: X[]` | Live elements | End the specified live elements in order. |
| PayloadPart | `s: Shared<X>` | Payload on final claim | Release the payload on the last strong transition only. |
| Partial construction | `new X(f())` | Reverse acquisition before completion | Unwind in reverse acquisition order until Complete. |
| FlagChange at Start | `x = v` | Guarded update at departure | Apply the supplied change at departure if a surviving action reads it. |
| FlagChange at Action | `xs.clear()` | Ordered action change, unless flag | Apply the supplied change at the exact action, observing its guard. |
| FrameSignal.Value | `await t` | Successful delivery | Transfer exactly one delivered value into the frame. |
| FrameSignal.Error | `await t` | Error delivery | Dispatch the delivered fault before any value use. |
| FrameSignal.Request | `yield x` | Next request | Resume the producer only on a new request. |
| FrameSignal.Exhausted | `for await (const v of s) f(v)` | End delivery | Branch to exhaustion without constructing an item. |
| NeverFails | `return 1` | No escaping failure | No escaping error path. Keep reached internal handlers. |
| ReleaseFailureOnly | `{ const s = items() }` | Only an end can fail | Keep the cleanup failure route even without a written throw. |
| WrittenFailurePossible | `throw e` | Written error path | Keep body and release failures in their verified priority order. |
| Names | `const total = sum(xs)` | SlotName.text, declaration identity and scope | Prefer the source spelling. Escape keywords and suffix actual collisions. |
| Unnamed | `const [x] = xs` | Absent name or pattern name without text | Use a stable local name or discard for an unused pattern slot. |
| Modules | `export function run(): void {}` | Module, Entry, main, alias and selection | Use the checked entry and alias in the output module. |
| ById | `export function f(): void {}` | Chosen entry id | Select by instance identity without a textual lookup. |
| ByName | `export function f(): void {}` | Chosen root and name | Resolve the indicated exported root and name before emission. |
| Ordered | `f(a(), b())` | nesting at site in operand order | Nest operands only in permitted order. Do not reorder effects. |
| Late | `f(xs[i], change(xs))` | Late or mixed observation requires the late proof | Keep the earlier value unless the late-observation proof covers every input. |
| Placement here | `return f(x)` | At.here, consecutive safe suffix | Nest the consecutive granted suffix here. |
| Placement saved | `use(x, bump(x))` | Keep evaluation point without grant | Store at the original evaluation point until the consumer. |
| Original | `see(p.x)` | At.original, place and via, preserve conversions | Use the granted original place and path without discarding conversions. |
| Silent omission | `!ok` | spares only | Emit no statement only when spares grants omission. |
| Construction | `const p = { x: a, y: b }` | construction grant and ordered stores | Use a constructor or initializer with ordered field writes when granted. |
| PrefixSource.Direct | `s = s + t` | prefix, canGive and runtime uniqueness at Replace | Use the granted prefix of the direct store. Test tail availability at runtime. |
| PrefixSource.Arm | `s = ok ? s + a : s + b` | Choice way and store for each source | Keep the prefix choice in the selected branch, never execute both appends. |
| ScalarConstant | `const n: int32 = 1` | Domain and bits | Write the typed literal directly. Use BitConverter for nonliteral bits. |
| TextConstant | `const s = "é"` | Exact text | Escape a CLR string literal without changing its units. |
| PatternConstant | `const p = /abc/` | Expression and flags | Construct the checked pattern and flags once for repeated use. |
| AbsentConstant | `const x: A \| null = null` | Typed absence | Write null or the typed zero tag. |
| AggregateConstant | `const a = [1, 2]` | Ordered components | Construct fields or elements in checked order. |
| FilledConstant | `const a = new uint8[16]()` | Extent, zeros and changed positions | Allocate the zero array, then apply changed positions in order. |
| CallableConstant | `const f = twice` | Selected instance or external | Use a method group for the selected supplier. |
| Origin.Acknowledged | `unsafe(() => host())` | Acknowledged use | No value or operation. Attach the acknowledged boundary to the source check. Emit no unsafe C#. |
| Origin.Written | `f()` | Written site | No value or operation. Attach the written operation site. |
| Origin.Transfer | `move(x)` | Explicit transfer | No value or operation. Attach the explicit transfer site. |
| Origin.ImplicitCopy | `const y = n` | Implicit copy proof | No value or operation. Attach the implicit copy site without granting substitution. |
| Origin.Temporary | `f(g())` | Intermediate site | No value or operation. Attach the producer site. |
| Origin.Argument | `f(x)` | Actual position | No value or operation. Attach the actual argument position. |
| Origin.Receiver | `x.f()` | Receiver position | No value or operation. Attach the receiver position. |
| Origin.Result | `return v` | Result handoff | No value or operation. Attach the result handoff site. |
| Origin.Closing | `{ f() }` | Closing brace | No value or operation. Attach the closing delimiter to cleanup failures. |
| Origin.Condition | `if (ok) f()` | Predicate | No value or operation. Attach the predicate site. |
| Origin.Omitted | `defaults()` | Missing arguments | No value or operation. Attach the omitted argument site. |
| Origin.Suspension | `await t` | Pause site | No value or operation. Attach the suspension site to delivery failures. |
| NumericOperator.Add | `x+y` | Arithmetic or Unary, domain and policy | `x+y` |
| NumericOperator.Subtract | `x-y` | Arithmetic or Unary, domain and policy | `x-y` |
| NumericOperator.Multiply | `x*y` | Arithmetic or Unary, domain and policy | `x*y` |
| NumericOperator.Divide | `x/y` | Arithmetic or Unary, domain and policy | Use `x/y` for equivalent domains. Guard zero and signed minimum divided by -1 under the chosen integer policy. |
| NumericOperator.Remainder | `x%y` | Arithmetic or Unary, domain and policy | Use `x%y` for equivalent domains. Handle zero and signed minimum remainder by -1 per domain. |
| NumericOperator.Power | `x**n` | Arithmetic or Unary, domain and policy | Use Math.Pow for matching floating semantics, checked integer power for integral operands. |
| NumericOperator.BitAnd | `x&y` | Arithmetic or Unary, domain and policy | `x&y` |
| NumericOperator.BitOr | `x\|y` | Arithmetic or Unary, domain and policy | `x\&#124;y` |
| NumericOperator.BitXor | `x^y` | Arithmetic or Unary, domain and policy | `x^y` |
| NumericOperator.ShiftLeft | `x<<n` | Arithmetic or Unary, domain and policy | Check the shift count when required before `x<<n`. C# masks counts. |
| NumericOperator.ShiftRight | `x>>n` | Arithmetic or Unary, domain and policy | Check the count before signed `x>>n` and restore the width. |
| NumericOperator.ShiftRightUnsigned | `x>>>n` | Arithmetic or Unary, domain and policy | Use `x>>>n` on the correct width after the count check. |
| NumericOperator.Positive | `+x` | Arithmetic or Unary, domain and policy | `+x` |
| NumericOperator.Negate | `-x` | Arithmetic or Unary, domain and policy | `-x` |
| NumericOperator.Complement | `~x` | Arithmetic or Unary, domain and policy | `~x` |
| ArithmeticPolicy.Exact | `x+y` | Policy and selected width | Use exact width arithmetic. Narrow promoted operands only where permitted. |
| ArithmeticPolicy.Wrapping | `x+y` | Policy and selected width | Use unchecked at the target width, including after C# integer promotion. |
| ArithmeticPolicy.Checked | `checked(x+y)` | Policy and selected width | Check before materialization. Translate overflow at the checked site. |
| ArithmeticPolicy.IEEE | `x/y` | Policy and selected width | Keep IEEE results including signed zero and infinities. |
| ConversionRule.Preserve | `int32(i)` | Convert.from, to and policy | Use a value-preserving cast or no conversion. |
| ConversionRule.IntegerModulo | `uint8(i)` | Convert.from, to and policy | Use unchecked at the destination width. |
| ConversionRule.RoundInteger | `float32(i)` | Convert.from, to and policy | Round the integer directly to the required precision. |
| ConversionRule.TruncateOrFault | `int32(f)` | Convert.from, to and policy | Truncate toward zero and fault on a nonfinite or out-of-range result. |
| ConversionRule.RoundFloat | `float32(f)` | Convert.from, to and policy | Round once to the selected format. Avoid double rounding through float. |
| Relation.Equal | `x===y` | Compare.relation | `x==y` |
| Relation.NotEqual | `x!==y` | Compare.relation | `x!=y` |
| Relation.Less | `x<y` | Compare.relation | `x<y` |
| Relation.LessEqual | `x<=y` | Compare.relation | `x<=y` |
| Relation.Greater | `x>y` | Compare.relation | `x>y` |
| Relation.GreaterEqual | `x>=y` | Compare.relation | `x>=y` |
| CompareSubject.NumericDomain | `n<m` | Compare.subject | `n<m` |
| CompareSubject.Truth | `ok===done` | Compare.subject | `ok==done` |
| CompareSubject.Text | `s===t` | Compare.subject | Compare equal UTF-16 contents for equality and Unicode scalars for order. |
| CompareSubject.Position | `s.start===s.end` | Compare.subject | Validate the two source texts before comparing offsets. |
| CompareSubject.Identity | `a===b` | Compare.subject | ReferenceEquals on the actual identities, independent of value equality. |
| Comparison.Below | `xs[i]` | Bound.comparison | `i<n` |
| Comparison.Through | `xs.insert(i,v)` | Bound.comparison | `i<=n` |
| Fault.Overflow | `checked(x+y)` | Language error and failed or left route | `throw Fault.At(site,Messages.Overflow)` |
| Fault.ZeroDivisor | `x/y` | Language error and failed or left route | `throw Fault.At(site,Messages.ZeroDivisor)` |
| Fault.ShiftRange | `x<<n` | Language error and failed or left route | `throw Fault.At(site,Messages.ShiftRange)` |
| Fault.ConversionRange | `int32(f)` | Language error and failed or left route | `throw Fault.At(site,Messages.ConversionRange)` |
| Fault.Bounds | `xs[i]` | Language error and failed or left route | `throw Fault.At(site,Messages.Bounds)` |
| Fault.Key | `m[k]` | Language error and failed or left route | `throw Fault.At(site,Messages.Key)` |
| Fault.Foreign | `s.slice(t.start)` | Language error and failed or left route | `throw Fault.At(site,Messages.Foreign)` |
| Fault.Order | `s.slice(q,p)` | Language error and failed or left route | `throw Fault.At(site,Messages.Order)` |
| Fault.Separator | `s.split(t)` | Language error and failed or left route | `throw Fault.At(site,Messages.Separator)` |
| Fault.Throw | `throw e` | Language error and failed or left route | `throw Fault.At(site,Messages.Throw)` |
| Fault.LockReentry | `gate.lock()` | Language error and failed or left route | `throw Fault.At(site,Messages.LockReentry)` |
| Fault.Group | `hit.group(i)` | Language error and failed or left route | `throw Fault.At(site,Messages.Group)` |
| KnownCallable.InstanceId | `const f = twice` | ValueTarget.known if present | Call the selected instance directly after all inputs are prepared. |
| KnownCallable.ClosureId | `const f = () => x` | ValueTarget.known if present | Invoke the selected delegate with its captured environment. |
| KnownCallable.ExternalId | `const f = host` | ValueTarget.known if present | Invoke the selected external adapter with its checked input rules. |
| BodyId.InstanceId | `f()` | BodyList identity | Emit one method for the demanded instance. |
| BodyId.ClosureId | `() => x` | BodyList identity | Emit one function or delegate body for this closure identity. |
| Category.Value | `hostPoint()` | External ClassForm | Use the selected value layout and independent copy policy. |
| Category.Owner | `open()` | External ClassForm | Keep a single transferred resource and its checked terminal action. |
| Category.Handle | `window()` | External ClassForm | Keep the actual CLR object reference. |
| Layout.ClassLayout | `new X()` | Program layout by closed type | Use the ordered fields and ClassForm identity. |
| Layout.InterfaceLayout | `r.read()` | Program layout by closed type | Use the requirement slots of the selected deliveries. |
| Layout.RecordLayout | `p.x` | Program layout by closed type | Use the closed structural layout in field order. |
| OriginExtent.Leaf | `return p.x` | ResultOrigin path, access and input depth | Select only the leaf source site. |
| OriginExtent.Common | `return p` | ResultOrigin path, access and input depth | Select the common source site of the indicated components. |
| OriginExtent.Subtree | `return p.items` | ResultOrigin path, access and input depth | Keep the supplied subtree of sites. |
| UseAction.Read | `x+y` | Use order, support and until | Read at the checked observation point. |
| UseAction.Change | `xs.add(x)` | Use order, support and until | Pass mutable access to the actual place. |
| UseAction.Take | `move(x)` | Use order, support and until | Transfer ownership at this operation. |
| UseAction.Put | `x=y` | Use order, support and until | Install following the replacement plan. |
| UseAction.Lend | `see(x)` | Use order, support and until | Lend the original place until the specified last use. |
| UseAction.End | `xs.clear()` | Use order, support and until | Run only the selected observable work. |
| Subject.PlaceId | `p.x` | Use.subject | Resolve the ordered path from its root. |
| Subject.SlotId | `f(g())` | Use.subject | Refer to the actual local, input or capture. |
| Subject.ConstantId | `f(1)` | Use.subject | Use the closed constant without ownership of a temporary. |
| Recipient.PlaceId | `p.x=v` | Use.recipient | Transfer to the selected path. |
| Recipient.SlotId | `const y=x` | Use.recipient | Transfer into the destination slot. |
| Recipient.Callee | `f(x)` | Use.recipient | The callee owns the transferred inputs after handoff. |
| Recipient.Thread | `saveReport()` | Use.recipient | Transfer result ownership to the selected worker. |
| Recipient.None | `return v` | Use.recipient | No receiving store. |
| PartPath.FieldPart | `p.x` | TypeContents edge and selection | Follow the selected layout field. |
| PartPath.ArmPart | `is<A>(v)` | TypeContents edge and selection | Select the checked arm edge. |
| PartPath.ArgumentPart | `xs[0]` | TypeContents edge and selection | Follow the selected type argument, including container elements. |
| PartPath.WeakPart | `w.upgrade()` | TypeContents edge and selection | Follow the weak projection without adding a strong owner. |
| PartPath.DeliveryPart | `r.f()` | TypeContents edge and selection | Follow the selected interface delivery. |
| PartPath.InputPart | `f(x)` | TypeContents edge and selection | Use the indicated formal input edge. |
| PartPath.ResultPart | `return x` | TypeContents edge and selection | Use the checked result edge. |
| PartPath.ImplementationPart | `const r: Reader = x` | TypeContents edge and selection | Follow the implementing class of that delivery. |
| PartPath.CapturePart | `() => x` | TypeContents edge and selection | Select the closure field in capture order. |
| Retained.TypeId | `new X()` | project on checked actions and flags | Keep only the selected type policy. |
| Retained.PlaceId | `p.x` | project on checked actions and flags | Keep only the marked place action. |
| Retained.RemainingPartsId | `xs.clear()` | project on checked actions and flags | Project onto the exact remaining live parts. |
| Retained.ActionId | `x=y` | project on checked actions and flags | Keep the selected action and its dependent flags. |
| AttributePlace.Function | `function f() {}` | Attribute subject and site | Attach metadata to the declared function. |
| AttributePlace.Class | `class X {}` | Attribute subject and site | Attach to the named CLR type. |
| AttributePlace.Record | `type P = { x: int32 }` | Attribute subject and site | Use the shared structural declaration only for compatible metadata. |
| AttributePlace.Method | `f(): void {}` | Attribute subject and site | Attach to the selected method, including its receiver rules. |
| AttributePlace.Field | `x: int32` | Attribute subject and site | Attach to a unique field. Diagnose an ambiguous structural field. |
| AttributePlace.Constructor | `constructor() {}` | Attribute subject and site | Use the constructor subject, never its call site. |
| AttributePlace.Parameter | `x: int32` | Attribute subject and site | Keep the declared parameter index. |
| CoreMarker.inline | `f()` | Resolved marker and arguments | Use the selected MethodImpl hint on a compatible method. |
| CoreMarker.align | `new X()` | Resolved marker and arguments | Accept only established placement alignment. Report unsupported managed alignment at the marker. |
| CoreMarker.cname | `export function f() {}` | Resolved marker and arguments | Require the selected synchronous nonfailing scalar bridge and a separately approved callback boundary. Otherwise report CSHARP_ATTRIBUTE. |
| CoreMarker.deprecated | `old()` | Resolved marker and arguments | Emit Obsolete where CLR permits, or the specified source notice. |
| WriteEffect.None | `observe(x)` | External normalWrite and failureWrite separately | No writeback for that exit. |
| WriteEffect.Contents | `bump(p)` | External normalWrite and failureWrite separately | Retain the owner and preserve the specified content changes on that exit. |
| WriteEffect.Replace | `reset(x)` | External normalWrite and failureWrite separately | Follow the replacement route for that exit including old owner cleanup. |
| Condition.AboveMinimum | `host(n)` | Checked provider precondition | Require the supplied strict lower bound at the boundary. |
| Condition.Residual | `host(x)` | Checked provider precondition | Keep the residual precondition at the checked use. Never assume it globally. |
| AllowedValue.Text | `host("a")` | Closed parameter restrictions | Accept only the permitted text value. |
| AllowedValue.Number | `host(1)` | Closed parameter restrictions | Compare in the specified numeric domain. |
| AllowedValue.Truth | `host(true)` | Closed parameter restrictions | Accept only the permitted truth value. |
| ResultMode.Value | `return move(x)` | ResultBinding owns the result | Return the owned value once. |
| ResultMode.Read | `return p.x` | Borrowed result origin | Return ref readonly when the source may escape byref, otherwise the read place. |
| ResultMode.Mut | `return p.x` | Exclusive result origin | Return ref when legal, otherwise the writable place. |
| ValueTarget.unknown | `cb(x)` | No known target, keep the signature | Keep runtime dispatch through the full checked signature. |
| FunctionEnd.absent | `return f` | Use full type effect | Preserve the possible environment end from the full type. |
| FunctionEnd.empty | `const f = twice` | Environment free supplier | Pass a static method group with no environment end. |
| FunctionEnd.closure | `const f = () => x` | Proved nonthrowing supplier | Elide only the disproved failure route. Preserve any observable closure end. |
| ClassForm.reference | `@reference class X {}` | Reference identity | Use a CLR class with object identity. |
| ClassForm.ordinary | `class X {}` | Ordinary layout | Use value semantics. Introduce a holder only for recursion or required size. |
| External.entry | `read(x)` | mayFail and returns | Translate call-time failure before delivering a task or sequence. |
| External.execution | `await read()` | executionMayFail | Translate execution failure at delivery. |
| External.close | `for (const x of source()) break` | closeMayFail | Keep the close failure path distinct from successful exhaustion. |
| External.retention | `register(cb)` | Retained input and callback rules | Retain the checked inputs through the last permitted callback. |
| CallRule.later | `register(cb)` | Liveness beyond return | Require a retained managed target beyond the call. |
| CallRule.overlapping | `visit(cb)` | Concurrent permission | Allow concurrency only under the supplied overlap permission. |
| CallRule.refusal | `visit(cb)` | Sourced limitation | Report the supplied limitation at the provider use. |
| CallRule.kernel | `launch(kernel)` | Device role, access and feature | Reject device demand with CSHARP_LINK. |
| Fault.Pattern | `new RegExp(pattern)` | First shared pattern error | Report the first pattern error at the source site. |

Transfer, Compute, Build, Parts, Call and Control group the operations above. A StaticConstant supplies a closed term, with no runtime object. SlotUse selects the indicated local, constant, temporary, loop or result binding. Treat any residual OpenNumber or OpenTarget as a compiler error.
