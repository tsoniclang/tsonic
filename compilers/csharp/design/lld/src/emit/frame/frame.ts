import { design } from "../../design.js";
import { type Suggestion } from "@program/targets/selection/suggestions";
import type { TypeId } from "@types/rows/type-rows";
import { Requirements } from "../../layout/requirements.js";
import type { Program } from "@program/rows/program";
import { type Homes } from "./bindings.js";
import type { Source } from "./source.js";
import { type Routine } from "../../tree/routine.js";
import type { Emission } from "@program/targets/control/bodies";
import type { Refusal, SourceSite } from "@program/targets/refusal";
import { Line, type Statement } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { type Expression } from "../../tree/expression.js";
import type { Layout } from "../../layout/layout.js";
import type { Scopes } from "../../layout/scopes.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, ExpressionRef, StatementRef, Point } from "@core/bodies/structure";

/** [lld] A retained result carries a location, or a payload view when required by a union destination. No request means immediate use. */
export class StoredResult implements ImplicitlyCopyable {
    readonly payload: boolean;

    constructor(payload: boolean) {
        design();
    }
}

export class ResultHome implements ImplicitlyCopyable {
    readonly local: uint32;
    readonly selected: boolean;

    constructor(local: uint32, selected: boolean) {
        design();
    }
}

export class Initializing implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly local: uint32;

    constructor(expression: ExpressionRef, local: uint32) {
        design();
    }
}

/** [lld] The store that is written now, and what already belongs to its place. */
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    /** [lld] The replacement ends nothing, so it can add to the old list. */
    readonly plain: boolean;

    constructor(store: StatementRef, plain: boolean) {
        design();
    }
}

/** [lld] One selected branch outcome, subject slot and arm. The payload variable gives its own declaration scope. */
export class ArmBinding implements ImplicitlyCopyable {
    readonly decision: Point;
    readonly taken: boolean;
    readonly subject: uint32;
    readonly arm: uint32;
    readonly local: uint32;

    constructor(decision: Point, taken: boolean, subject: uint32, arm: uint32, local: uint32) {
        design();
    }
}

/** [lld] One native routine, its current lexical block and the exact selected cleanup context. */
export class Frame {
    /** [lld] The shared value origin while emitting an expression. Restore the enclosing origin on return. Use the reason for target-only saves. */
    /** [lld] Keep the current expression's ordered choices through its own saves. Restore the parent's choices after a nested expression. */
    names: Suggestion | null;
    /** [lld] Restored by each store after its value, so a nested store never sees the outer one. */
    growing: Growing | null;
    /** [lld] The value of the store holds only what comes after the old list. The installation consumes the mark. */
    grown: boolean;
    /** [lld] Concrete union types required solely by native conversions in this routine. */
    variants: TypeId[];
    branchDecisions: Point[];
    narrowed: ArmBinding[];
    requests: Requirements;
    scopes: Scopes;
    /** [lld] Current expression or statement origin, saved across recursive calls for accurate dispatch diagnostics. */
    site: SourceSite;
    homes: Homes;
    routine: Routine;
    emission: Emission;
    finalizers: uint32[];
    issue: Refusal | null;
    line: Line;
    type: Type;
    readers: OpenReader[];
    loops: uint32[];
    loopBlocks: uint32[];
    guards: Map<string, uint32>;
    /** [lld] Binding position of an item already transferred by native yield during the closed path. */
    /** [lld] The consumer took this offer or the task gate already closed this child. Scope the binding to the selected close transfer. */
    claimed: uint32 | null;
    samples: Map<string, uint32>;
    places: uint32;
    /** [lld] A void call already emitted by its failure region. The enclosing Evaluate consumes the same expression once. */
    performed: uint32 | null;
    copies: Map<uint32, uint32>;
    nextLabel: uint32;
    /** [lld] Shared impossible destination for a permanently displaced value that cannot be a CLR return. Allocated only on first use. */
    displacedExit: uint32 | null;
    switches: uint32[];
    /** [lld] First deferred end per active lexical scope. Earlier ends remain explicit. */
    /** [lld] The declaration of each direct physical owner after the first in a common interval writes to the previously declared zero home. */
    predeclared: Set<uint32>;
    protectedScopes: Map<uint32, uint32>;
    /** [lld] Active Sequence.enter selectors by finalizer body. A native finalizer requests one only for differing emitted work. */
    waiting: Map<uint32, uint32>;
    /** [lld] The immediate use requires a storable loan. Restore the outer requirement after each recursive expression. */
    /** [lld] The outer expression of a by-reference return during its evaluation. A conditional with arm-local statements consumes it by returning from each selected arm. */
    returnPlace: uint32 | null;
    storedResult: StoredResult | null;
    resultHome: ResultHome | null;
    /** [lld] The block in front of the choice between two places that is written now. Null elsewhere, also in the sides of a choice between values. */
    lead: uint32 | null;
    initializing: Initializing | null;
    received: uint32 | null;

    protect(this: mut<Frame>, body: uint32, finalizer: uint32): void {
        design();
    }

    /** [lld] Append to the current block with the selected range. */
    /** [lld] Consume a private protected result only in an immediately adjacent declaration of the same value representation. Retarget the declaration and the single assignment together. Keep both source sites and every cleanup path. */
    emit(this: mut<Frame>, item: owned<Statement>): void {
        design();
    }

    /** [lld] Write a declaration into the lead of the current choice, or here if there is none. The current block stays current. */
    before(this: mut<Frame>, item: owned<Statement>): void {
        design();
    }

    /** [lld] Both sides of a choice are written. Put its lead in front of it, or into the lead of the choice around it. */
    joined(this: mut<Frame>, around: uint32 | null, lead: uint32): void {
        design();
    }

    /** [lld] Reserve a temporary after authored names, retaining shared alternatives for final C# declaration spaces. */
    temporary(this: mut<Frame>, type: Type, names: Suggestion): uint32 {
        design();
    }

    /** [lld] Index a native expression in the current origin and type context. */
    add(this: mut<Frame>, item: owned<Expression>): uint32 {
        design();
    }

    /** [lld] Enter the initial context with the signature and homes prepared. Source owns all immutable projected entries. */
    constructor(
        routine: owned<Routine>,
        homes: owned<Homes>,
        requests: owned<Requirements>,
        scopes: owned<Scopes>,
        source: Source,
    ) {
        design();
    }

    /** [lld] Append one native expression with its source range and return its routine-local index. */
    value(this: mut<Frame>, expression: owned<Expression>, site: Line): uint32 {
        design();
    }

    /** [lld] Bind a native expression at its actual evaluation point before a later child emits statements. */
    keep(this: mut<Frame>, value: uint32): uint32 {
        design();
    }

    /**
     * [lld] Add a routine variable of the binding's type and make it the binding's home. All returns of a body share one
     * payload binding, and C# rejects two declarations of one name in overlapping scopes, so each written departure
     * needs its own. The caller restores the first home with Homes.rebind.
     */
    departureLocal(this: mut<Frame>, binding: BindingRef): uint32 {
        design();
    }

    /** [lld] Name a reserved local, declare it with the value and return a reference to it. The name is distinct in the routine. */
    declare(this: mut<Frame>, local: uint32, value: uint32): uint32 {
        design();
    }

    /** [lld] Evaluate a pending result before a native statement prefix. Preserve a returned reference and its access. Take the supplied expression names even after returning to the parent expression. */
    hold(this: mut<Frame>, value: uint32, mode: string, names: Suggestion | null): uint32 {
        design();
    }

    /** [lld] For a value that the written code reads more than once. A plain local, neither captured nor a reference, already is such a value and is returned as it is. Whether its content has to be saved first is decided by Use.save alone. Any other value is held. */
    once(this: mut<Frame>, value: uint32, mode: string, names: Suggestion | null): uint32 {
        design();
    }

    /** [lld] Consume the whole frame and extract its routine, or return the first capability refusal. Require emission.check before accepting the body. */
    finish(this: owned<Frame>, layout: mut<Layout>, program: Program): Routine | Refusal {
        design();
    }

    receives(home: uint32): boolean {
        design();
    }
}

export function directHome(frame: Frame, type: Type): uint32 | null {
    design();
}

export function receive(frame: mut<Frame>, home: uint32): uint32 {
    design();
}

export function settle(frame: mut<Frame>, home: uint32, value: uint32): boolean {
    design();
}

/** [lld] Map the supplied module and half-open range to its line and column. The path is the one of the module, so an uncaught error prints `src/main.ts:1:32`. Use Program.driverModule to hide the synthetic source, including worker wrappers reached without the start entry. */
export function mark(source: Source, site: SourceSite): Line {
    design();
}

/** [lld] A native exit crossing a local iterator. A loop retains its selected target. */
export class ReaderExit implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly loop: StatementRef;
    readonly breaking: boolean;
    constructor(position: uint32, loop: StatementRef, breaking: boolean) {
        design();
    }
}

/** [lld] Record the loop depth at a local iterator boundary. Only exits to earlier depths pass through its caller. */
export class OpenReader {
    readonly selector: uint32;
    readonly loops: uint32;
    exits: ReaderExit[];
    constructor(selector: uint32, loops: uint32) {
        design();
    }
}

/** [lld] Execute a discarded value exactly once. A Boolean literal has no effect left to evaluate. Use a discard assignment for a value and a call statement for void, respecting already performed calls. */
export function discard(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld] Complete a never-typed use for C# control flow after its required evaluation. No language failure or result is created. */
export function finishNever(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld] Mark a call whose raw range stays in its statement or in a ref struct local. Every unmarked range of the same provider is kept, and its adapter then lends through a memory manager. */
export function callOnly(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld]
 * Preserve a retained address when passing from physical field storage to an
 * ordinary descriptor. For a stored cell use Loan.Of on the cell once, and
 * record a Loan expression with the same referent. Leave every other value
 * alone. Apply before holding a descriptor in an ordinary local. Direct
 * loads of field payloads and stores into physical cells need no conversion.
 */
export function ordinaryLoan(frame: mut<Frame>, value: uint32): uint32 {
    design();
}

/** [lld] The value behind a stored loan. Any other value, a returned reference and a performed call stay as they are. */
export function loaded(frame: mut<Frame>, value: uint32): uint32 {
    design();
}

/** [lld] Whether the local is an input of this function. Its value cannot be given by reference from a lambda. */
export function formalInput(frame: Frame, slot: uint32): boolean {
    design();
}

/** [lld] Give an owned local used as a long-lived address one stable managed home. Reuse a prior one. Keep the slot name for the sole declaration of a local. For a separate cell beside a formal or method receiver reserve its identifier with Cell appended, skipping authored names. Parameters and caller loans keep their existing representation. An owned parameter can also require a stable local. Method and activation signatures keep the original name. The first executable block initializes its cell exactly once. */
export function stableHome(frame: mut<Frame>, slot: uint32): void {
    design();
}

/** [lld] Give the receiver of a struct constructor a cell of its own and print the constructor as the static factory of part 4. A lambda of a loan cannot name `this` of a struct. The factory declares the cell under the reserved receiver name and returns its value. */
export function factoryHome(frame: mut<Frame>, slot: uint32): void {
    design();
}

/** [lld] Record a crossing at its source, set the selector and end this local iterator. Keep internal jumps in their own lexical scope. */
export function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    design();
}

/** [lld] Bind a retained loan under the original name. Its ordinary place reads use the descriptor's Value. This is an alias, so never allocate a new cell for the referent. */
export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    design();
}

/** [lld] Record each branch result into the same temporary of the current type. Keep all work inside the producing branch. */
export function chosen(frame: mut<Frame>, yes: uint32, first: uint32, no: uint32, second: uint32): uint32 {
    design();
}

export function joinReads(frame: mut<Frame>, yes: uint32, first: uint32, no: uint32, second: uint32): uint32 {
    design();
}
