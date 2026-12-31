import { design } from "../../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "@platform/core";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import type { Expression as SelectedExpression } from "@program/targets/control/bodies";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression } from "../../tree/expression.js";
import { Protect, type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import { type List } from "@platform/list";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import type { Emission } from "@program/targets/control/bodies";
import type { Guard } from "@program/targets/control/events";
import type { Program, SourceSite } from "@program/rows/program";
import type { Homes } from "./bindings.js";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] One reserved flag of the cleanup, with its value at routine entry and whether the output uses it. */
export class LiveFlag {
    readonly id: Id<Binding>;
    /** [lld] Null if the first write is a later one. */
    readonly initial: boolean | null;
    used: boolean;

    /** [lld] Start as unused. */
    constructor(id: Id<Binding>, initial: boolean | null) {
        design();
    }
}

export class FaultSite implements ImplicitlyCopyable {
    readonly operation: string;
    /** [lld] Use SourceSite.instance, source, start and exclusive end from the event, including a foreign module. */
    readonly site: SourceSite;

    /** [lld] Supply the native fault spelling and preserve the original site. */
    constructor(operation: string, site: SourceSite) {
        design();
    }
}

export function receipt(link: mut<Link>, body: Block): Protect {
    design();
}

export class Frame {
    link: mut<Link>;
    /** [lld] Stable native locations for this body only. */
    homes: Homes;
    /** [lld] The emission record with the selected cleanup projection. Shared credits ordinary sequential completion. Only the corresponding operation discharges any remaining duty. */
    emission: Emission;
    /** [lld] Active lexical finalizer during emission, restored after each nested finalizer. */
    active: StatementRef | null;
    /** [lld] Destination while preparing a store value, for exact Event.giveTo matching. */
    storing: StatementRef | null;
    /** [lld] The declaration whose initial value is written now, for exact matching in declaredBy. */
    declaring: StatementRef | null;
    /** [lld] The local that a following declaration gives to an unnamed part of a decomposition, by the position of the part. */
    partNames: PairIndex;
    /** [lld] Optional binding holding the prefix only on a granted arm. */
    prefix: Id<Binding> | null;
    /** [lld] The list type of the prefix. The destination can be an untagged union that holds the list. */
    prefixType: TypeId | null;
    /** [lld] Lexically enclosing native source catch bodies while writing protected children, from outermost to innermost. */
    handlers: Uint32Vector;
    /** [lld] Count native catches outside each finalizer before entering the protected child. */
    finalizerDepth: PairIndex;
    /** [lld] Local rethrow binding by handler body, only for a failure transferred beyond that catch. */
    bypasses: PairIndex;
    /** [lld] Routine-local flag, allocated on the first offer enclosed by a source catch. */
    closing: Id<Binding> | null;
    /** [lld] Per-finalizer native selectors for entries with several destinations. */
    selectors: PairIndex;
    /** [lld] Per scope, first ordered end handled by an open native finally, initially the end count. Ineligible scopes have no native suffix. loopLimit marks a scope whose one end the native loop writes. */
    limits: Uint32Vector;
    labels: PairIndex;
    /** [lld] Loops whose header has the step, so that a native continue runs it. */
    steps: PairIndex;
    /** [lld] Uses that a consumer takes whole, by expression position. */
    direct: PairIndex;
    /** [lld] The wide result of an operation before its last reduction, by the position of the reduced expression. */
    exact: PairIndex;
    /** [lld] A local whose declaration is left to the store that follows. */
    unset: BindingRef | null;
    /** [lld] Snapshots valid only in the current cleanup entry. */
    samples: List<PairIndex>;
    /** [lld] Actual nesting at the current child, including the depth of an enclosing closure creation. */
    depth: uint32;
    /** [lld] Number of open conditional expression arms. */
    armDepth: uint32;
    executor: Id<Binding> | null;
    /** [lld] Caller-provided trailing key destination for a returned address. */
    outputKey: Id<Binding> | null;

    /** [lld] Enter an empty native block with the prepared homes and a stack of snapshots for nested cleanup entries. */
    constructor(link: mut<Link>, homes: owned<Homes>, limits: owned<Uint32Vector>, emission: owned<Emission>) {
        design();
    }

    /** [lld] Reserve one routine-local selector binding by finalizer statement identity. */
    selector(this: mut<Frame>, body: StatementRef): Id<Binding> {
        design();
    }

    /** [lld] Reserve the flag of one InitialFlag with the value for routine entry. finish declares it only if flag was asked for it. */
    guard(this: mut<Frame>, guard: Guard, initial: boolean | null): void {
        design();
    }

    /** [lld] The native boolean of a guard, which the body now uses. */
    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        design();
    }

    /** [lld] Count nested native blocks as they are entered, with sibling alternatives at one level. Record JS_LIMIT at the opening site beyond the supported depth. */
    enterLevel(this: mut<Frame>, site: SourceSite): void {
        design();
    }

    start(): uint32 {
        design();
    }

    /** [lld] Use the first and last statement emitted since start, ignoring a statement that emitted nothing. */
    annotate(this: mut<Frame>, program: Program, site: SourceSite, start: uint32): void {
        design();
    }

    /** [lld] Restore the parent mark, waiting context and lexical depth after a child. */
    leaveLevel(this: mut<Frame>): void {
        design();
    }

    /** [lld] Read the native executor supplied to this routine. */
    executorValue(this: mut<Frame>): ExpressionId {
        design();
    }

    statement(this: mut<Frame>, statement: Statement): void {
        design();
    }

    effect(this: mut<Frame>, value: ExpressionId): void {
        design();
    }

    include(this: mut<Frame>, statement: Id<Statement>): void {
        design();
    }

    /** [lld] Give the value a name of its own, also if it can be repeated. The old content of a place needs it before the store. */
    name(this: mut<Frame>, value: ExpressionId, wanted: string): ExpressionId {
        design();
    }

    /** [lld] Save a nonrepeatable value with the selected expression's spelling, retaining a direct input when no save is needed. */
    saved(this: mut<Frame>, value: ExpressionId, origin: SelectedExpression): ExpressionId {
        design();
    }

    keep(this: mut<Frame>, value: ExpressionId, wanted: string): ExpressionId {
        design();
    }

    /** [lld] Protect a body with its finalizer. A block without a statement cannot fail, so its finalizer follows directly. */
    finalize(this: mut<Frame>, body: Block, finalizer: Block): void {
        design();
    }

    enter(this: mut<Frame>): void {
        design();
    }

    leave(this: mut<Frame>): IdList<Statement> {
        design();
    }

    keys(this: mut<Frame>): ExpressionId {
        design();
    }

    returnedKey(this: mut<Frame>): ExpressionId {
        design();
    }

    /** [lld] Start collecting a lazy expression arm. Nested arms share their outermost declaration scope. */
    enterArm(this: mut<Frame>): void {
        design();
    }

    /** [lld] Return the arm statements. At the outermost arm emit declarations for its save slots in the containing scope. */
    leaveArm(this: mut<Frame>): IdList<Statement> {
        design();
    }

    /** [lld] Assign in place. Reserve the name once at routine scope for pending exits, or at the outer expression for an arm save. */
    setSlot(this: mut<Frame>, binding: Id<Binding>, value: ExpressionId, throughExit: boolean): void {
        design();
    }

    /** [lld] Place the pending declarations and optional returned-key array before the native body. */
    finish(this: mut<Frame>): Block {
        design();
    }

    fault(this: mut<Frame>, test: ExpressionId, failure: RuntimeFunction, site: FaultSite): void {
        design();
    }

    locate(this: mut<Frame>, inputs: mut<IdList<Expression>>, site: FaultSite): void {
        design();
    }
}
