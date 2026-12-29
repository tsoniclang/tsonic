import type { StatementRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Emission } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Requirements } from "../../layout/requirements.js";
import { design } from "../../../design.js";
import type { Homes } from "./bindings.js";
import type { Routine } from "../../tree/routine.js";
import type { Refusal } from "@program/targets/refusal";
import type { Type } from "../../tree/type.js";
import type { Line, Statement } from "../../tree/statement.js";
import type { Program, SourceSite } from "@program/rows/program";
import type { Expression } from "../../tree/expression.js";

/** [lld] One native routine, its current lexical block and the exact selected cleanup context. */
export class Frame {
    /** [lld] Concrete union types required solely by native conversions in this routine. */
    variants: TypeId[];
    requests: Requirements;
    /** [lld] Current expression or statement origin, saved across recursive calls for accurate dispatch diagnostics. */
    site: SourceSite;
    readonly homes: Homes;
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
    /** [lld] Only source finalizers that may override a transfer have an explicit join. */
    joins: FinalizerJoin[];
    /** [lld] Active Sequence.enter selectors by finalizer body. Explicit joins publish their existing selector. A native finalizer requests one only for differing emitted work. */
    waiting: Map<uint32, uint32>;
    pendingResults: Set<uint32>;
    /** [lld] The immediate use requires a storable loan. Restore the outer requirement after each recursive expression. */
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

    /** [lld] Evaluate a pending result before a native statement prefix. Preserve a returned reference and its access. */
    hold(this: mut<Frame>, value: uint32, mode: string): uint32 {
        design();
    }

    /** [lld] Consume the whole frame and extract its routine, or return the first capability refusal. Require emission.check before accepting the body. */
    finish(this: owned<Frame>, layout: mut<Layout>, program: Program): Routine | Refusal {
        design();
    }
}

/** [lld] Map the supplied module and half-open range to the native source mark. */
export function mark(program: Program, root: string, site: SourceSite): Line {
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

/** [lld] Execute a discarded value exactly once. Use a discard assignment for a value and a call statement for void, respecting already performed calls. */
export function discard(frame: mut<Frame>, value: uint32): void {
    design();
}
