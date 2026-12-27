# Checking the rules

[Rules](03-loans.md) · [Facts and transfers](../00-core-and-program.md) · [Ownership](../03-ownership.md)

This chapter describes a way to produce the answers. Changing a search, cache, join or grouping must preserve the rules, the accepted programs and all required answers. A search that loses a necessary distinction cannot justify an unsafe use. Revisit the defining operation and dependent facts before rejecting a program on that approximation alone.

## 1. Walk and state

Use the ordered operations of part 0. Generate the applicable starts from their definitions before checking supplied results. At a step check all relevant reads, writes, transfers, supports and pending duties against the same incoming state. Record the state after the part already performed on each way out. A single before and after pair cannot describe both errors of a replacement.

The state is `Facts<K, V>` of `flow`: values by key with an undo log. A fork is a mark in the log, a join is a `Paths`. So the state of a long body is not copied at a branch, and typing and verify join in the same way. `V` is an id of a row that the rule owns.

A rule can have separate storage. It cannot assume that another rule proved a precondition without consuming its answer. Check obligations on hidden accesses as well. For example, omitting a slot from the loan walk is sound only if neither its own use nor any operation through it has a loan or an effect on another live right. Recheck the exclusion after substitution.

## 2. Scope ends and field order

**Lists by scope.** Count the slots of each scope and lay their runs side by side. Fill each run in release order and record each slot’s rank in it. Filter these runs in order for the owners and for the slots whose release uses loans. Each of those lists also has one run per scope, possibly empty. A scope needs a chain of contributions only from its first pending owner.

**Only what has changed.** A scope with many owners can have many exits, and most owners have the same state on all of them. `verify/releases/standing` keeps for each scope the owners that contribute something, with the list from each one to the end of the scope. For an edge out of the scope:

1. `flow/facts` has a log of the keys that were changed, by a rule, a join or an undo. The owners in it since the last time are looked at again. So are those that have a value and contribute nothing, as a result that is given to the caller, and those whose contribution depends on the edge or is a finding: a value with a hole, an unfinished object, a type that must be finished, and the receiver of a `@finish` method.
2. They are looked at in the order of release, so the findings are the same as if all owners were looked at.
3. The lists are made again from the last owner in the order of release whose contribution is another one, up to the first owner. The lists behind it stay.

Only an owner that is looked at, and a list that is made again, charge work. An owner that is `Empty` and was so before costs nothing. A FailedEnd on a return carries the remaining work and the appropriate loss boundary. It can reach a handler the return did not visit. Reuse only a suffix with the same obligations and destination.

    const a = open(1);      // edge of open(1): nothing
    const b = open(2);      // looks at a, and makes the list a
    const c = open(3);      // looks at b, and makes the list b, a. `a` is not looked at.

The lists here describe the ordinary runs of part 0. Attach the destination and the state after each failing end independently. Key every conditional change by the corresponding start or action.

For incomplete values apply the order of arrival in [part 3](../03-ownership.md) using the comparisons in section 3. Share identical suffixes. Where orders differ use Select with a checked flag distinguishing the arrivals. For two fields arriving in opposite orders retain which arrived later. Test prior presence before changing that bit. Clear duty before entering the end and use its exact remaining suffix on failure. Do not use declaration order for incomplete values. A physically silent action still changes ownership.

## 3. Repeated visits

**Join of reachable facts.** Fix the ordered body and the signatures it can use. A point is a site or cleanup step, its phase and the currently inspected control frame. At that point store reachable facts. The empty set is unreachable. A distinguished fact Reach survives an operation with no data, for example the end of an empty block. Add each possible fact once. Join by union. There is no row for a combination of independently occupied places.

| Fact | Meaning and transfer |
| --- | --- |
| Occupancy(place, source, duty) | Include Empty as a possible value. A take sends the source and duty to their destination and leaves Empty. A read requires no possible Empty. At a conditional end, consume only a present owner. |
| Test(place, arm, basis) | The basis names the tested occurrence and projection. A change affecting that basis replaces the observation with the unrefined possibilities. A change to a disjoint sibling does nothing. Carry an arm-dependent duty on that arm. |
| Right(holder, loan, status) | A loan names the source projection, grant, mode and any required parent link. Status is usable, suspended or broken. Keep the cause of a break as witness metadata. A conflicting operation changes that right on the edge that executes it. A use checks each possible right for that holder. |
| Progress(place, producer, stage) | A producer carries its own request status on transfer. Keep each possible supplier at each use, including uses before a reassignment. Advance and loss act on the producer at that point. |
| Remaining(source, part, state) | Include unclaimed fields and symbolic segments. Detach before ending. Installation belongs to its committed phase, including on failure of an old end. |
| Saved(place, role, site) | Keep the pending payload, evaluated index, guard or outstanding delivery with its consumer. Use the control rules of part 0 to reach it. |
| Together(left, right) | This one fact says two dependent observations can coexist here. Use it only for the comparisons below. Two independent may facts after a join do not establish coexistence. |

Use sites, slots, projections, arms, call positions, tested paths and signatures in this body. Store edges of recursive support as a relation. Follow only the required parent edges. Use a finite traversal over the type node and position in the tested projection, revisiting a pair only on growth. A cycle alone proves neither equality nor disjointness. Treat unknown indices as possibly overlapping. Keep equality of a pair of evaluated indices only while its basis survives. Summarize a range by the processed and outstanding portions at its symbolic bounds. Prove an arbitrary next member and repeat to closure. No key contains a runtime index, list of enclosing loans or set of other occupants.

**Simultaneous observations.** A fixed operation against one moving right needs only Right. In `if(c) v=view(a); else edit(a); read(v)` with v initially from b, the edit has only the b fact. It breaks no a fact. Moving the edit inside the first arm breaks exactly that a fact. In contrast, when *both* arguments can vary, keep their actual simultaneous grants. A branch supplying (a,b) or (b,a) to two writers has neither (a,a) nor (b,b).

1. Request pairs backwards from simultaneous accesses, reborrows, callback effects against held inputs, lock comparisons and transfers of a carrier. For separation under a test, request the tested basis paired with the specific dependent observation. Include a use through a running end or close. A projected alias may designate the same origin as another path. Compare the actual origins.
2. Keep relative order for two outstanding fields of the same incomplete value. Use the arrival rule of part 3. Apply the effect on rank for each incoming presence case separately. A genuine removal kills the comparisons of the departed occupant. For full objects and locals use the specified fixed order. Keep a cleanup guard with a dependent fact if skipping its work would change that fact.
3. A pending reason and the disposition it controls travel through matching frames below. To distinguish a held result used only on one exit, carry the fact for that exit. An outstanding source and the conflicting access it faces at a suspension are checked as for any two simultaneous accesses.

**Pair construction.** Seed required input pairs under the signature. Propagate a requested pair to its operand positions through projections, copies and moves. If one side is freshly fixed on the edge, extend each existing other side with that fixed observation. If both come from one source, take its two specified projections together. Otherwise rename or filter the incoming pair. For a branch carry the tested arm with each observation it controls and drop an incompatible pair on that edge. At a call use its allowed joint input or result relation, including each allowed implementation. Do not build pairs by multiplying two joined lists. A pair is an input to a transfer just like a single fact. Iterating exposed rights two at a time suffices for exclusivity because each violation has two conflicting parties.

For a demand through an indirect update use the target actually selected on that edge. Apply a definite kill only for a proved target. Where separation is unknown propagate every possible effect. Do not discard a required case or prove an exclusion from absence in a partially solved relation. A comparison involving an already dependent pair must use a fixed test at the defining edge or a matching block summary. Never recursively nest pairs. Arbitrary relationships among independent Boolean expressions are outside these proofs. Test each claimed distinction against the language rules and the small-body oracle before using a coarser approximation.

**Matching returns to entries.** Treat a finalizer as a local subroutine. Enter with a saved reason, payload position and the active close boundary. Summarize each incoming fact, including Reach, to each resulting fact and exit kind. Record each caller at its entry. Replay a summary only to callers of that entry with that input. Ordinary exit reinstates the caller's pending route. A new transfer uses the replacement and loss rules. A locally handled failure leaves the caller intact. A pause retains the active links. Close passes its boundary down until the matching departure. Apply the same matched rule to a nested extent. The suffix underneath is a parameter, never a sequence in the table key. This is also how to compute the frame forms in part 0 without enumerating stacks.

**Order and bound.** Let S count elementary static names in one body with its referenced signatures, explicit projection steps and closed layouts. Count whole named places once and charge every synthesized projection and phase. Let P count local points including lowered cleanup and frame labels, A the number of individual observations before pairing, Q the number of requested pairs and F = 1 + A + Q. Then Q ≤ A². Ordinary flow has at most P F entries. A matched summary is a relation between two such endpoints. The bound including these relations is P F + (P F)² plus the finite effect bits. Index callers as a second relation of at most (P F)² edges. This counts distinct facts, not elapsed time. For one-entry straight-line regions no summary relation is needed.

In terms of the size M = P + A of the indexed body and its elementary vocabulary, at most O(M³) point facts and O(M⁶) relation entries can be added. M excludes pairs and stacks. To relate this to the input, number each named projection and each support edge separately. A right has a holder, source projection, grant and optional required parent site with constant mode and status, so A is at most O(S⁴). A local point names a departure, protected phase, current reason with its payload and resume site derived from that reason, and close boundary. A variable field scan adds at most a round, candidate and competitor. Hence P is O(S⁷) even charging every combination of those indices. These are loose counts. Allocate by reached edges and requested observations. For n independent conditional moves, Q is zero for their occupancy. There are at most 2n occupancy facts at the final join, and at most quadratic such entries across the sequence.

**Termination and least solution.** For fixed contracts each edge maps each one fact to its possible successors, generating constants from Reach. A kill omits that fact only from this image. The image of a union is the union of the images. Propagate new facts on a fair work list. Apply both new summaries to old callers and old summaries to new callers. That composition is a positive relational rule, not a distributive transfer of two independently joined stores. Each addition follows from the seeds and hence belongs to any closed solution. The bounds force termination and the result is the least such solution. Establish must properties by absence of a counterexample only after closure. Check unknown callees up to their contract. Grow recursive effects over declared positions and reprocess dependent sites on growth. Discard results dependent on assumptions that changed nonmonotonically.

Leastness is for these transfer rules. It does not prove that they cover the language. Check coverage independently, including zero work and failure before a write. Retain facts escaping a scope, initialize new occurrences on entry and publish only after closure. Reuse an earlier solution only for identical transfers with stronger or equal incoming may sets. Choose diagnostic witnesses in stable source order. Exhausting a resource limit supplies no source proof.

## 4. Loan storage

Entries, sets and supports are stored once, so a fact is an id. Two paths join by the union of both parts. Merge only equal holder, grant, backing, parent demand, access and status. Keep a broken right with its own holder and backing until killed. A possible broken right makes its use fail. So a loan that goes through `n` choices of the same variable has one entry and not one for each way.

The pairs whose cells can outlive their root are linked by the scope of the root, in the order in which they were found. Empty scopes need no separate list. To follow a loan, check the loans of a place or install a result, gather cells into working lists of the walk and use them before the next gathering. Keep their order and repetitions, including those of several positions in one cell. The same visits count towards the work of the operation.

Most uses find nothing broken. `verify/places/access` keeps a list of the cells in open scopes whose loans have been broken. If none of them is broken now, a use ends there. Otherwise the use follows the sets, each cell once, and looks for the nearest cause only if it has reached a broken loan.

Use the finite type and tested path summary in section 3. A fast index may cache a shallow prefix and its conservative remainder.

Use this bound only for a shared approximation. Distinguish the actual projected paths on demand for a disputed overlap. A collapsed path cannot establish separation. Keep each backing and its validity together. Never union away a correlation needed to prove that a referent survives.

## 5. Retention

**In one body.** `verify/checks/loans` looks at each entry of a kept value. An entry in storage of this body, or in the storage of an input that is a loan, is ORIGIN02. An entry that comes from a loan inside an input makes this body keep that input. A capture counts as an input of the arrow. For a place behind an input the function only keeps an input whose loans the declaration does not show: a function, an interface value or a value whose type is a type argument, as in [part 9](../09-concurrency.md), section 9. A declared loan is ORIGIN02 in the body.

The mode of the input does not matter. A function that gets a view by read can copy it into a `@reference` object. Ignoring a read input here would let a loan of a local escape. What a function keeps of an input that is a loan is something inside of what it refers to. A caller of a function value gives such an input as a loan of anything and expects it back. So a conversion of a function that keeps an input of this kind is always ORIGIN02, whatever its result names.

**Over all bodies.** The graph in `verify/places/demands` has one node for each input of a function or an arrow, in each instance. It never takes part in the choice of an overload. Bodies add to it in any order: this input is kept, this input is kept if that one is, or a finding if that input is kept. After the last body `solve` goes back from the kept inputs over the calls. The rule about replaced receivers (03, section 5) uses the same graph: a node is a share there and an input here. Findings are reported in the order of the source.

A method that supplies a function of an interface is compared with it in the same way as a function that is converted, for each pair of a class and an interface that the program shows. The receiver is its first input. A method that keeps `f` cannot supply a function whose result names `f`: the result says where its loans come from, and does not say that nobody else has them. The position is where the class names the interface.

The conversion of an arrow is its `ClosureBuild`. The conversion of a declared function is its `FunctionReference`: `program` notes each one with its position while it collects the calls of a group, and adds the waiting finding after the bodies. The related position is the parameter.

`Evidence` gets the questions `lasting(type)`, whether what is in a value of the type can be there after every loan, `inputCount(type)` and `input(type, position)` for a function type, and `parameter(body, position)` for the related position. For a trailing input left out of an arrow, this last answer is `null`. The input still belongs to the signature and the call. The body has no name for it and cannot keep it, so conversion adds no waiting finding for it. External functions and built-in operations answer with `keeps(target, input)` in part 9.

Keep distinct receiver, input, capture and result positions. Start a recursive group with its direct demands. Propagate along all reachable implementations, callbacks and invoked releases until no demand grows. Validate the final result against every body and external declaration, including a conversion reached through a value.

## 6. Finalizers and handlers

Follow lexical protection, handler and finalizer nesting. Match Waiting in part 0 to the entry and exit relation of section 3. A pending transfer is reinstated only at its own return site. Check each applicable guard against the same incoming facts for errors and actions. Share a suffix only where all its inputs and continuation parameters agree. Deduplicate findings by source and violated rule. Count each visit, including those caused by differences in the waiting or closing state, against the work budget.

For `try { return make(); } finally { work(); }` keep the return value alive through work. A local catch can restore the waiting transfer. An escaping error displaces it. On a close of a surrounding suspended computation the same error can pass a different handler.

The driver may notify rules of entry, arrival, departure, resumption and loss of a result. Supply the selected start and action when applicable. Check any additional failure after losing a result. A notification without the corresponding route cannot supply a fact.

## 7. Suppliers and suspension

**What a function slot holds.** `verify/effects/suppliers` answers for a slot which closure or function constant every call of it runs and every release of it ends. The answer holds for the whole body and not for a point in it, so it is only given if the slot never holds anything else. A slot can get a value in these ways, and there is an answer only if exactly one of them occurs, and only once in the text of the body:

| Way | Counts as |
| --- | --- |
| an input, also the receiver, and a capture | a value that nobody here knows. It is there before the first operation, so a later assignment is always the second one. |
| an operation that fills the slot as a whole, also in one branch or in a loop | one for each such operation |
| an operation that takes a value apart, for a pattern, a list or a split | one for each of its slots. What a part holds is not known. |
| a loan for change of the slot | any number |

The one operation then has to be a closure, or a move, a copy, a loan or a write of a slot or a constant with an answer. A call, an `await`, an item of a loop and a place inside of something else, such as a field, an element or what a loan of an input refers to, have none. In a loop one operation can fill the slot many times. Each closure is then made by the same body, and its captures are slots with an answer of their own.

    function swap(g: owned<() => void>): void { g = () => {}; }     // releases the function of the caller, so it can fail
    function go(g: owned<() => void>): void { g(); g = () => {}; }           // calls it, so it is tied to its thread

Whoever needs an answer for a point in the body has to ask the walk and not this file. Without an answer the type decides: the call and the release of a function that nobody knows can do everything.

**Grants** (`verify/places/access`). At suspension a held synchronous guard fails in its own right, even when the frame owns the mutex. The frame does not own a reusable closure's capture. Apply the same support check to a loan derived from that capture as to a direct use. A copied input in frame storage has its own identity.

Check loop sources before other holders. Keep a traversed loop source in the route of an item even for a read that needs no continuing parent right. If that source failed here, report once for its loop and omit repeated blame for the same route through the item. Check a nested loop source in its own right. A different grant on the same owner can fail independently. Do not turn the route into a new obligation to retain the reader.

**Values** (`verify/releases/suspension`). The walk has one fact for each slot: the chain of suspensions since its value was stored. A suspension adds itself to the chain of each slot that holds something. A store of the whole slot removes it, and a join has the suspensions of both paths. Equal chains are one row, sorted by suspension. A use follows the chain, writes the pair of suspension and slot into `Facts.live`, and stops at a row that it has seen for this slot. So a use costs only what is new for it. A suspension looks at the slots that hold something. It gets them from the log of `flow/facts`, and each one is charged. An owned temporary without a release follows this same chain of later uses. A dead intermediate value needs no place in the frame. Owners with releases, unnamed loans, unnamed inputs, loop state and a result or an error waiting for a finalizer still live across each suspension while present. The arrival of a pending error identifies its storage even when the slot is a temporary. A retained loan keeps its backing as before.

Also record needs that arise only on a closed way, including cleanup roots, waiting results and saved indices. Do not infer all parts present just from acceptance of an owner. Apply the separate restriction on an incomplete owner at suspension first. An alternative backward computation must recover the same demands.

## 8. Checking the result

Check that input states cover all entries, every possible outcome has a route and its resulting state is accepted at the destination. Check every exclusion, including a claimed nonthrowing release, against the settled effect. For a loop require the entry and back edges to imply its header state. For a recursive call require the declared assumption to hold when checking the called body. Cover every live right and duty on failure, close and normal delivery. Reject incomplete material before sealing Verified. Tests remove one start, change a guard, exchange a receiver and input, and swap two empty-action loop destinations. Each mutation must be detected.

## 9. File responsibilities and build order

Paths below are under src/verify unless qualified. The stages are dependencies for building the checker. A stage is complete only with the stated negative and positive controls. L numbers identify the paired regression witnesses in the design review. Preserve the source and expected outcome of each as a case in the repository before replacing its owner. No writer fixes a missing source decision. Build the structural point enumerator, the single-fact and pair kernel in flow/facts and the independent small-body oracle in test/verify together before porting any rule.

| Stage and files | Responsibility and decisive controls |
| --- | --- |
| 1. checks/forward, checks/ways, checks/scan and core/bodies/walk | Generate starts and structural destinations for each operation and phase. Use checks/ways for the generic superset. Check each instantiated subset. L15 L20. In test/program/ownership/ways.test.mjs remove a failed-end row and exchange empty break and continue destinations. Both must fail validation. Keep the zero-work valid controls. Retire lookup by edge alone. |
| 2. state/entries, state/subjects, state/supports, places/origins, places/access, places/conditions and flow/facts | Use one finite relation of facts and required pairs for lifetimes and observations. Keep mandatory parent rights distinct from a path used only to find independent backing. In test/verify/loans.test.mjs and test/verify/parts.test.mjs pair direct and derived reads, conditional loan and edit, sibling change and parent reset. L3 L5 L6 L7 L8. An empty prior test must not resurrect a nullable fact. |
| 3. checks/loans, checks/ownership, places/demands, obligations/parts, obligations/threads, releases/retention | Check handoff by receiver contract across arguments, captures, stored parts and returned values. Keep independent read views and reject two writers by move and by mutable borrowing. Apply the approved relocation rule separately. Preserve payload identity including index zero when the same lock is reached through a copied handle. Test proven same, proven distinct and unknown with the specified runtime behavior. L1 L2 L12 L14 L16 L18. Check both distinct result positions, all origin examples and all 24 formerly unexplained cases. Test moved scalar versus copied capture. |
| 4. obligations/installing, obligations/closing, obligations/holdings, state/remainder, releases/standing and releases/release | Generate actions from actual occupancy and commit phase. L4 L9 L17 L19. Compare held return temporary with named equivalent. Trace skipped positions, reassigned locals and partial construction. An incoming failure preserves prior storage absent other effects. On failure of the old end the handler observes the installed incoming value. Use test/verify/verify.test.mjs and test/program/ownership/ways.test.mjs. |
| 5. effects/suppliers, effects/outcome, effects/callers, effects/waiting, releases/suspension and releases/handover | Solve actual and template effects including previous input suppliers and catch reached solely from a failed cleanup. L10 L11 L13. In test/verify/suspension.test.mjs close before first request and inside two finalizers. Keep the outer close for an inner jump. Compare temporary, loop, carried input and unsupported named loan. Include a close-only backing and index. Shared supplies the stability interval. Test actual relocation in the managed writer. |
| 6. checks/verify, state/evidence, releases/publish and program readers | Hold provisional results until all handover, effect, exit and support obligations close. Expose only verified rows. L15 L20. Remove each kind of evidence in turn and require failure before delivery. Run test/program/ownership/promises.test.mjs and ways.test.mjs with all, none and individual storage demands. Compare the interpreter and each applicable backend for results, cleanup order, error recipient and close. |

For a comparison, checks/scan enumerates the required ordered subjects, point and comparison kind from the operations, contracts, exposed rights and close uses. In places/demands close these requests backwards over operands, loops and matched entries. Reopen dependencies on any new effect or origin. In places/access require a registered and settled answer. In state/evidence check every applicable predecessor, including a proved exclusion for an impossible case, before releases/publish. An omitted request, unsupported empty result, stale answer or unmatched return is an internal compiler error. Withhold the body. Remove each in tests. In the paired swap controls require distinct loans after a loop and in a finalizer entered by fallthrough and return. Refuse the corresponding simultaneous editors of one list.

Run the independent small-body oracle in test/verify with varied work-list orders and the same resource settings. Compare the projection of exhaustively enumerated small source executions with each required single or paired observation, including the entry, first and later loop visits, guards after failure and nesting of waiting and closing. Run source controls through closed instances and generic wrappers, including an uncalled invalid definition. A matching accept or refusal cannot certify a generated cleanup. Trace the installed value, observable ends, delivery and runtime storage separately. Keep the self-build, architectural checks, shared corpus and per-target native checks. Compare checking time, distinct facts, join and summary steps and peak space before accepting a cache change.

Grow independent conditional moves and independent view changes through 5, 10, 20, 40, 80 and 160 places. Require every positive control to pass. On the same idle host and Node version alternate seven fresh reference and candidate runs per size and family. Limit the median time inside checkSource to 1.25 times the reference median plus 20 ms at each size. Count final occupancy and right facts by place. Neither family demands pairs between unrelated places. Also grow nested waiting transfers and partially constructed objects. Record summary edges, flag count, action count and native code size separately. Swap the two backing roots on opposite branches with two simultaneous mut arguments. The distinct pair must pass and a duplicated root must fail.
