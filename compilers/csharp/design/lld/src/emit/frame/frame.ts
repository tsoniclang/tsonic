import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import { Requirements } from "../../layout/requirements.js";
import type { SourceSite, Program } from "@program/rows/program";
import type { Homes } from "./bindings.js";
import type { Source } from "./source.js";
import { type Routine } from "../../tree/routine.js";
import type { Emission } from "@program/targets/control/bodies";
import type { Refusal } from "@program/targets/refusal";
import { Line, type Statement } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { type Expression } from "../../tree/expression.js";
import type { Layout } from "../../layout/layout.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { FinalizeAt } from "@program/targets/control/events";

/** [lld] The store that is written now, and what already belongs to its place. */
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    /** [lld] The binding of a compound store that holds the old text, if the store may extend it. */
    readonly old: BindingRef | null;
    /** [lld] The replacement ends nothing, so it can add to the old list. */
    readonly plain: boolean;

    constructor(store: StatementRef, old: BindingRef | null, plain: boolean) {
        design();
    }
}

/** [lld] One native routine, its current lexical block and the exact selected cleanup context. */
export class Frame {
    /** [lld] Restored by each store after its value, so a nested store never sees the outer one. */
    growing: Growing | null;
    /** [lld] The value of the store holds only what comes after the old list. The installation consumes the mark. */
    grown: boolean;
    /** [lld] Concrete union types required solely by native conversions in this routine. */
    variants: TypeId[];
    requests: Requirements;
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
    /** [lld] A void call already emitted by its failure region. The enclosing Evaluate consumes the same expression once. */
    performed: uint32 | null;
    nextLabel: uint32;
    switches: uint32[];
    protectedScopes: Set<uint32>;
    /** [lld] Only source finalizers that yield have an explicit join. Errors replace pending transfers through ordinary CLR propagation and await keeps ordinary suspension. */
    joins: FinalizerJoin[];
    /** [lld] Active Sequence.enter selectors by finalizer body. Explicit joins publish their existing selector. A native finalizer requests one only for differing emitted work. */
    waiting: Map<uint32, uint32>;
    pendingResults: Set<uint32>;
    /** [lld] The immediate use requires a storable loan. Restore the outer requirement after each recursive expression. */
    /** [lld] The outer expression of a by-reference return during its evaluation. A conditional with arm-local statements consumes it by returning from each selected arm. */
    returnPlace: uint32 | null;
    storedResult: boolean;
    resultHome: uint32 | null;

    /** [lld] Append to the current block with the selected range. */
    emit(this: mut<Frame>, item: owned<Statement>): void {
        design();
    }

    /** [lld] Reserve a temporary after every authored name. */
    temporary(this: mut<Frame>, type: Type, stem: string): uint32 {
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
        site: SourceSite,
        emission: owned<Emission>,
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

    /** [lld] Evaluate a pending result before a native statement prefix. Preserve a returned reference and its access. */
    hold(this: mut<Frame>, value: uint32, mode: string): uint32 {
        design();
    }

    /** [lld] Consume the whole frame and extract its routine, or return the first capability refusal. Require emission.check before accepting the body. */
    finish(this: owned<Frame>, layout: mut<Layout>, program: Program): Routine | Refusal {
        design();
    }
}

/** [lld] Map the supplied module and half-open range to its line and column. The path is the one of the module, so an uncaught error prints `src/main.ts:1:32`. Hide a site in the module of the program's start driver: it is generated and no file bears its label. */
export function mark(source: Source, site: SourceSite): Line {
    design();
}

/** [lld] One non-CLR transfer join, scoped to the protected body and handler. Record the exact finalizer statement, exit label, optional entry selector and live typed result homes. */
export class FinalizerJoin {
    readonly body: uint32;
    readonly label: uint32;
    readonly selector: uint32 | null;
    results: Set<uint32>;
    jumped: boolean;

    constructor(body: uint32, label: uint32, selector: uint32 | null) {
        design();
    }
}

/** [lld] A native exit crossing a local iterator. A loop retains its selected target. Otherwise position names an enclosing finalizer join. */
export class ReaderExit implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly loop: StatementRef | null;
    readonly breaking: boolean;
    constructor(position: uint32, loop: StatementRef | null, breaking: boolean) {
        design();
    }
}

/** [lld] Record loop and join depths at a local iterator boundary. Only exits to earlier depths pass through its caller. */
export class OpenReader {
    readonly selector: uint32;
    readonly loops: uint32;
    readonly joins: uint32;
    exits: ReaderExit[];
    constructor(selector: uint32, loops: uint32, joins: uint32) {
        design();
    }
}

/** [lld] Mark a call whose raw range stays in its statement or in a ref struct local. Every unmarked range of the same provider is kept, and its adapter then lends through a memory manager. */
export function callOnly(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld] The value behind a stored loan. Any other value, a returned reference and a performed call stay as they are. */
export function loaded(frame: mut<Frame>, value: uint32): uint32 {
    design();
}

/** [lld] Execute a discarded value exactly once. Use a discard assignment for a value and a call statement for void, respecting already performed calls. */
export function discard(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld] Complete a never-typed use for C# control flow after its required evaluation. No language failure or result is created. */
export function finishNever(frame: mut<Frame>, value: uint32): void {
    design();
}

/** [lld] Give an owned local used as a long-lived address one stable managed home. Reuse a prior one. Parameters and caller loans keep their existing representation. An owned parameter can also require a stable local. Method and activation signatures keep the original name. The first executable block initializes its cell exactly once. */
export function stableHome(frame: mut<Frame>, slot: uint32): void {
    design();
}

/** [lld] Give the receiver of a struct constructor a cell of its own and print the constructor as the static factory of part 4. A lambda of a loan cannot name `this` of a struct. The factory returns the value of the cell. */
export function factoryHome(frame: mut<Frame>, slot: uint32): void {
    design();
}

/** [lld] Assign the shared context number to a native join selector when present. A direct transfer has its published destination. A CLR catch already has the current join and the raised outcome of Sequence.enter. Neither writes a shared record. */
export function selectContext(frame: mut<Frame>, selector: uint32 | null, context: uint32): void {
    design();
}

/** [lld] An entering direct transfer saves the payload before cleanup and records FinalizeAt.context before leaving the protected block. The normal entry needs no jump. */
export function redirect(
    frame: mut<Frame>,
    destination: FinalizeAt,
    payload: uint32 | null,
    result: uint32 | null,
    prefix: uint32 | null,
): boolean {
    design();
}

/** [lld] Record a crossing at its source, set the selector and end this local iterator. Keep internal jumps in their own lexical scope. */
export function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    design();
}

/** [lld] Target the selected pending join directly or through its local iterator. */
export function jumpToJoin(frame: mut<Frame>, position: uint32): void {
    design();
}

/** [lld] Bind a retained loan under the original name. Its ordinary place reads use the descriptor's Value. This is an alias, so never allocate a new cell for the referent. */
export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    design();
}
