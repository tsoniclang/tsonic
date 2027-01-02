/** [lld]
 * Owns: Group whole list positions and propagate storage needs along selected loans
 * Visit the constants of a selection through the demand index, once per
 * distinct identity, without scanning constants outside the selection.
 * Join each whole owner with its direct formal, including a task or sequence
 * producer. A synchronous read constrains the lender without joining callers.
 * A loan into a producer needs general storage on both sides. Inputs exposed
 * through entries, function values or interface slots, and inputs supplied
 * without a storage slot, cannot assume a private caller representation.
 * For a stored loan use the selected graph's field, environment
 * and wait-frame destinations. Carry the mark towards origins, including projection
 * and result paths. Isolate the outside node in both directions. At
 * external calls connect each returned loan only to its declared
 * sources. A loan carried in the returned value already has storage.
 * The whole-place restriction applies to replacement alone.
 * Excludes: Choosing a native representation
 */

import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { LoanFlow, LoanScope } from "../../loans/flow.js";
import type { Dispatch } from "./dispatch.js";

/** [lld]
 * The closed call and loan graphs suffice to determine storage. In
 * particular whole replacements are known before end and failure selection.
 */
export class StorageScope {
    readonly scope: borrow<LoanScope, scope>;
    readonly loans: borrow<LoanFlow, loans>;
    readonly dispatch: borrow<Dispatch, dispatch>;

    constructor(scope: LoanScope, loans: LoanFlow, dispatch: Dispatch) {
        design();
    }
}

const lengthChange: uint32 = 4;
const capacity: uint32 = 8;
const removal: uint32 = 16;
const readProjection: uint32 = 32;
const changeProjection: uint32 = 64;

export class StorageNeeds implements ImplicitlyCopyable {
    /** [lld] The storage group. All bindings with this number need one native representation, across calls too. */
    readonly group: uint32;
    readonly lengthChange: boolean;
    readonly capacity: boolean;
    readonly removal: boolean;
    readonly readProjection: boolean;
    readonly changeProjection: boolean;

    /** [lld] This whole list group includes a read input in the current body. */
    readonly readInput: boolean;

    constructor(group: uint32, bits: uint32, readInput: boolean) {
        design();
    }
    /** [lld] Join the obligations at one source place, keeping the common representative node. */
    join(other: StorageNeeds): StorageNeeds {
        design();
    }
}

/** [lld]
 * Independent demands on the same loan. A borrowed interface view
 * needs its referent's identity even for a synchronous call that
 * stores nothing. A stored field need not involve an interface.
 */
export class LoanNeeds implements ImplicitlyCopyable {
    readonly stored: boolean;
    readonly interfaceLoan: boolean;

    /** [lld] Identity in the selected loan graph, only for joining written families. */
    readonly node: uint32;
    constructor(bits: uint32, node: uint32) {
        design();
    }
    /** [lld] Join the obligations at one source place, keeping the common representative node. */
    join(other: LoanNeeds): LoanNeeds {
        design();
    }
}

export class StorageUses {
    constructor(
        groups: owned<Uint32Vector>,
        marks: owned<Uint32Vector>,
        readInputs: owned<PairIndex>,
        locations: owned<Uint32Vector>,
    ) {
        design();
    }

    /** [lld]
     * Resolve the private whole-owner group and read its closed marks. Look
     * up readInput by body and group, never by group alone. Return null for
     * a nonlist or an open group with unknown requirements.
     */
    needs(body: uint32, node: uint32): StorageNeeds | null {
        design();
    }

    /** [lld] Compare two nodes in this closed partition. Its representatives stay private to selection. */
    sameGroup(left: uint32, right: uint32): boolean {
        design();
    }

    /** [lld] Whether a whole referent reached from this node can be replaced, including on a failing call. */
    replaces(node: uint32): boolean {
        design();
    }

    /** [lld] Preserve the location for a boundary, whole replacement, keyed scalar field or mutable scalar local loan. */
    requiresAddress(node: uint32): boolean {
        design();
    }

    /** [lld] Read the closed loan requirements of this node independently of whole replacement. */
    loans(node: uint32): LoanNeeds {
        design();
    }

    /** [lld] Read the existing lasting mark before its restriction to collection backing, including stored loans and required addresses. */
    requiresPlace(node: uint32): boolean {
        design();
    }

    /** [lld] Whether a surviving projection requires this origin to keep its backing. */
    requiresBacking(node: uint32): boolean {
        design();
    }
}

/** [lld]
 * Close the selected storage groups once. Propagate length changes, capacity
 * operations, removals and read and change projections independently. Reserve
 * without insertion need not change length. Mark read formals by body and
 * final group after joining owners. A read view does not join unrelated callers.
 *
 * Keep four independent requirements per node. Start from LoanFlow.replaced
 * and each mutable external input's effective writes on success and failure,
 * including defaults. Follow the selected receiver, input and supplier
 * edges. Include later writes through a loan returned or retained by the
 * callee. For a function value with an open target set or an unknown
 * effect, preserve the possibility of whole replacement wherever authorized.
 * Exclude it only when every possible use excludes it. A closed set of
 * contents-only uses stays contents-only even through a stored loan.
 * At an indirect call include the effective writes of selected external
 * suppliers and of callable types received from outside, including across
 * selected widenings. A known callee uses its own effects. Apply open
 * effects to the caller's mutable actual, never to an unrelated supplier.
 * An open interface can also replace its mutable arguments. A slice
 * authorizes contents changes alone.
 *
 * Keep the location of mutable inputs at selected entries and indirect
 * suppliers and of mutable actuals at native and indirect calls. A slice
 * supplies a view of its contents. It needs no slot address on that account.
 * Carry the location requirement to origins along the same whole-referent
 * edges even when no replacement occurs. Do not infer a write or retention.
 * A closed direct call alone adds no such requirement.
 *
 * Input zero of ReplaceValue exchanges the value at its original place.
 * Retain the whole replacement fact, but the operation creates no address
 * requirement. Preserve any address required by a separate use.
 *
 * Close replacement first. Require an address where a mutable loan can
 * replace its whole referent across a call (both actual and formal),
 * a return or storage in a local or field. Include a named owner lent
 * through a temporary even when no subsequent local write is visible.
 * A caller's later write through a returned loan counts as replacement
 * along that input path. Carry each
 * requirement back through transfers and reborrows of the same whole
 * referent. Use LentPlace.whole, including an arm selected by narrowing.
 * Stop at proper projections and the common outside node. Lexical
 * capture of a binding and suspension alone impose no address.
 * A write through a projected loan does not replace its containing binding.
 *
 * Mark loans stored in fields or closure environments, even when the
 * holder is local. At a wait, mark each non-owning root kept by a live
 * place, its supporting places or the outstanding slot. Apply the same
 * keyed location requirement as for a field. Leave other locals alone. Follow the selected loan flow back to supplying
 * loans through transfers, reborrows, constructors, receivers and
 * direct or indirect calls. Keep the mark at each intermediate node,
 * including a saved result behind a stored projection. Include retention
 * allowed by an external contract. Preserve the source of each loan
 * across calls and results.
 * Never connect unrelated inputs via a common outside node. Passing a
 * loan, reading or changing its contents or copying the referent into
 * a field does not by itself store the loan. Decide this independently
 * of escape from the current body and whole replacement.
 *
 * At each reached InterfaceBuild that borrows its object, mark the
 * supplying loan. Follow selected loan edges back through forwarded
 * arguments, projections and returned loans to every supplying root.
 * Stop at the outside node. Do not seed a delivery by value, a plain
 * interface method call or another caller merely using the same type.
 * The view needs that identity while valid, even if it never escapes.
 * This alone implies neither a field store nor whole replacement.
 *
 * Preserve the location of a scalar lent to a keyed field or stored
 * as a mutable loan in a local, even when no later use reads the loan.
 * The local store installs an actual location. A read-only local or a
 * copy of the scalar alone does not impose this requirement.
 * Carry the address requirement
 * through the same whole-referent edges to the supplying owner, including
 * the actual behind a constructor argument. Keep a projected loan's
 * backing at its own place. Never promote it to whole replacement or
 * require the containing binding's address on that account.
 *
 * Seed lasting projections from returned, captured, suspended and escaping
 * views and uses requiring a stable element address. Include slice input
 * slots at entry to a body with a suspension frame or a lazy producer.
 * Leave suspended, escapes and ordinary synchronous reads unchanged.
 * Follow the selected
 * loan edges back once through fields and calls. Mark all lists, fixed
 * arrays and slices on those paths. A slice must preserve the backing it
 * supplies even when only a subview survives. Retain backing on uncertainty.
 * A read confined to the call alone does not require it. No target
 * representation enters this pass.
 * A loan entering an indirect call, interface method or cleanup does not
 * last on that account. Keep the edges through the signature to all selected
 * consumers. A retained view, a use by a hook and a possible outside
 * implementation must still reach the original operand.
 */
export function storage(program: Program, selected: StorageScope): StorageUses {
    design();
}

/** [lld]
 * Connect corresponding loan nodes named by the written partition. Store
 * only nodes with a correspondence. Spread both requirements between peers
 * and carry any new mark towards the origins on the selected graph. Stop
 * at outside. Keep the two bits independent and report only new marks.
 */
export class LoanPeers {
    constructor() {
        design();
    }
    join(this: mut<LoanPeers>, a: uint32 | null, b: uint32 | null): void {
        design();
    }
    close(storage: StorageUses, loans: LoanFlow): PairIndex {
        design();
    }
}
