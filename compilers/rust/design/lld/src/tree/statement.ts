/** [lld]
 * Owns: Rust statements, labelled joins and explicit execution boundaries.
 * A checked payload records its scrutinee, optional variant path, binding, reference form and selected outcome. A guard requires an empty continuation arm and a terminating opposite arm.
 * A chain holds the ordered conditions on the path requiring every operand. An exported binding reaches beyond a terminating guard.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { Expression, Part, VariantPath } from "./expression.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Run } from "./run.js";
import type { Block } from "./block.js";
import type { Parameter, Type } from "./type.js";
import type { Id } from "@base/identity/id";

export class Declare implements ImplicitlyCopyable {
    /** [lld] Set only by the typed declaration with this binding. */
    authored: boolean;
    readonly variable: Parameter;

    constructor(variable: Parameter) {
        design();
    }
}

export class Hold implements ImplicitlyCopyable {
    /** [lld] Set only by the typed declaration with this binding. */
    authored: boolean;
    /** [lld] A native coercion or inference site needs the declared type at this let. */
    annotation: Type | null;
    variant: VariantPath | null;
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        design();
    }
}

/** [lld] One part of a held arm: the name that lends it, and the place that selects it from the union. Made by emit/frame/arms. */
export class HeldPart implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly place: Id<Expression>;
    readonly write: boolean;

    constructor(name: Id<Binding>, place: Id<Expression>, write: boolean) {
        design();
    }
}

/** [lld] The parts that one match lends. No part contains another. Without a part nothing needs the match. */
export class HeldMatch implements ImplicitlyCopyable {
    readonly parts: Run<HeldPart>;

    constructor(parts: Run<HeldPart>) {
        design();
    }
}

/** [lld] The place of such a match among the statements. Its row is written after the uses are known. */
export class HoldArm implements ImplicitlyCopyable {
    readonly match: Id<HeldMatch>;

    constructor(match: Id<HeldMatch>) {
        design();
    }
}

export class Assign implements ImplicitlyCopyable {
    assembly: boolean;
    /** [lld] Set only by the typed declaration with this binding. */
    authored: boolean;
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        design();
    }
}

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    /** [lld] Keep the original type when the expression needs a context even though its result is discarded. */
    annotation: Type | null;
    /** [lld] Rust requires an explicit use of this result even with no following read. */
    mustUse: boolean;

    constructor(value: Id<Expression>) {
        design();
    }
}

export class Return implements ImplicitlyCopyable {
    /** [lld] Forward a native call Result when both selected outcomes directly finish the routine. */
    direct: boolean;
    readonly success: boolean;
    readonly failure: boolean;
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null, success: boolean, failure: boolean) {
        design();
    }
}

export class MatchArm implements ImplicitlyCopyable {
    readonly keys: Run<Expression>;
    readonly body: Block;

    constructor(keys: Run<Expression>, body: Block) {
        design();
    }
}

export class Match implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly arms: Run<MatchArm>;
    readonly other: Block | null;

    constructor(value: Id<Expression>, arms: Run<MatchArm>, other: Block | null) {
        design();
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly body: Block;

    constructor(label: uint32, body: Block) {
        design();
    }
}

/** [lld] One operand and its required outcome. A binding can be needed inside the chain, outside it or both. */
export class ConditionTerm implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly taken: boolean;
    payload: CheckedPayload | null;
    /** [lld] Number of continuation reads of the bound payload left after consuming nested selections in this chain. */
    uses: uint32;
    constructor(test: Id<Expression>, taken: boolean, payload: CheckedPayload | null) {
        design();
    }
}

/** [lld] The ordered tests establishing one outcome of a branch. */
export class ConditionChain implements ImplicitlyCopyable {
    readonly terms: Run<ConditionTerm>;
    readonly taken: boolean;
    constructor(terms: Run<ConditionTerm>, taken: boolean) {
        design();
    }
}

/** [lld] One selected payload in a statement or expression. Its name is in scope only on the certified outcome. */
export class CheckedPayload implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tag: VariantPath | null;
    readonly name: Id<Binding>;
    readonly byReference: boolean;
    readonly taken: boolean;
    constructor(
        value: Id<Expression>,
        tag: VariantPath | null,
        name: Id<Binding>,
        byReference: boolean,
        taken: boolean,
    ) {
        design();
    }
}

export class Branch implements ImplicitlyCopyable {
    guard: boolean;
    /** [lld] The immutable option homes borrowed as Some patterns on entry to the true arm, in operand order. */
    present: Run<Binding> | null;
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Id<Expression>, yes: Block, no: Block) {
        design();
    }
}

/** [lld] Native for or indexed iteration over the selected source. */
export class Traversal implements ImplicitlyCopyable {
    readonly iterator: Id<Expression>;
    readonly item: Id<Binding>;
    readonly index: Id<Binding> | null;
    readonly copy: boolean;
    /** [lld] Native index only when a stable iterator would change the selected behavior. */
    readonly cursor: Id<Binding> | null;
    constructor(
        iterator: Id<Expression>,
        item: Id<Binding>,
        index: Id<Binding> | null,
        copy: boolean,
        cursor: Id<Binding> | null,
    ) {
        design();
    }
}
export class LoopHead implements ImplicitlyCopyable {
    /** [lld] The spelling of the authored target, if this transfer uses the loop itself. */
    name: string | null;
    /** [lld] The counter from Statement.counted and whether the body itself reads it. */
    counter: Id<Binding> | null;
    counterUsed: boolean;
    /** [lld] End the native body scope before evaluating the step. Independent of jumps to the step. */
    scopeBeforeStep: boolean;
    readonly prepare: Block;
    readonly test: Id<Expression> | null;
    readonly outer: boolean;
    readonly step: boolean;

    constructor(prepare: Block, test: Id<Expression> | null, outer: boolean, step: boolean) {
        design();
    }
}

export class Repeat implements ImplicitlyCopyable {
    readonly head: LoopHead;
    readonly traversal: Traversal | null;
    readonly label: uint32;
    readonly body: Block;
    readonly step: Block;

    constructor(label: uint32, body: Block, step: Block, traversal: Traversal | null, head: LoopHead) {
        design();
    }
}

export class Jump implements ImplicitlyCopyable {
    /** [lld] The spelling of the authored target, if this transfer uses the loop itself. */
    name: string | null;
    readonly label: uint32;
    readonly target: string;

    constructor(label: uint32, target: owned<string>) {
        design();
    }
}

export function localJump(label: uint32, exit: boolean): Jump {
    design();
}

export function repeatLoop(label: uint32): Jump {
    design();
}

export function exitLoop(label: uint32): Jump {
    design();
}

export function nextIteration(label: uint32): Jump {
    design();
}

export class Store implements ImplicitlyCopyable {
    /** [lld] Root of the source write. A writer-created store leaves it empty. */
    authored: Id<Binding> | null;
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        design();
    }
}

export class Initialize implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        design();
    }
}

export class Destroy implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    readonly native: boolean;

    readonly executor: boolean;
    constructor(value: Id<Expression>, native: boolean, executor: boolean) {
        design();
    }
}

export class Handled implements ImplicitlyCopyable {
    readonly error: Id<Binding>;
    readonly body: Block;
    readonly handler: Block;
    readonly completes: boolean;

    constructor(error: Id<Binding>, body: Block, handler: Block, completes: boolean) {
        design();
    }
}

export class Guarded implements ImplicitlyCopyable {
    readonly action: Id<Statement>;
    readonly failed: Block | null;
    readonly completes: boolean;

    constructor(action: Id<Statement>, failed: Block | null, completes: boolean) {
        design();
    }
}

export class Storage implements ImplicitlyCopyable {
    /** [lld] The first value, where the declaration writes it at once. */
    initial: Id<Expression> | null;
    readonly variable: Parameter;
    readonly input: boolean;

    constructor(variable: Parameter, input: boolean) {
        design();
    }
}

export class Offer implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly release: uint32;
    readonly closed: Block | null;
    constructor(value: Id<Expression> | null, release: uint32, closed: Block | null) {
        design();
    }
}

/** [lld] Destructure a cursor result only on delivery. The exhausted arm leaves this traversal. */
export class NextItem implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly advance: Id<Expression>;
    readonly exhausted: Block;
    constructor(target: Id<Binding>, advance: Id<Expression>, exhausted: Block) {
        design();
    }
}

/** [lld] One unit Result, a sequence of success continuations and one native end shared by all exits. */
export class UnitChain implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly calls: Run<Expression>;
    readonly owner: Id<Expression>;
    readonly executor: boolean;

    constructor(result: Id<Binding>, calls: Run<Expression>, owner: Id<Expression>, executor: boolean) {
        design();
    }
}

/** [lld] Forward the last close result only when either outcome returns directly to the closer. Null is the received child result. */
export class CloseResult implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly executor: boolean;
    constructor(value: Id<Expression> | null, executor: boolean) {
        design();
    }
}

export class RequestExits implements ImplicitlyCopyable {
    readonly exhausted: Block;
    readonly failed: Block | null;
    readonly closed: Block | null;
    constructor(exhausted: Block, failed: Block | null, closed: Block | null) {
        design();
    }
}

export class Request implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly target: Id<Binding>;
    readonly waits: boolean;
    readonly exits: RequestExits;
    constructor(source: Id<Binding>, target: Id<Binding>, waits: boolean, exits: RequestExits) {
        design();
    }
}

export class Delivery implements ImplicitlyCopyable {
    readonly task: Id<Expression>;
    readonly target: Id<Binding> | null;
    readonly failed: Block | null;
    readonly closed: Block | null;

    /** [lld] Poll a native future directly. Only a handle has a wait method. Readiness is a separate shared fact. */
    readonly direct: boolean;
    constructor(
        task: Id<Expression>,
        target: Id<Binding> | null,
        failed: Block | null,
        closed: Block | null,
        direct: boolean,
    ) {
        design();
    }
}

export class Finish implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly failed: boolean;
    readonly closed: boolean;
    constructor(value: Id<Expression> | null, failed: boolean, closed: boolean) {
        design();
    }
}

export class Endings implements ImplicitlyCopyable {
    readonly body: Block;
    readonly failed: Block;

    constructor(body: Block, failed: Block) {
        design();
    }
}

/** [lld] In an ordered run keep only the last failure. An explicit block follows the residual path immediately. */
export class Remember implements ImplicitlyCopyable {}
/** [lld] Use the unchanged Rust error result at an end whose failure is PassOn. */
export class PassEnd implements ImplicitlyCopyable {}

/** [lld] Save the end Result until the common installation has completed. */
export class SaveEnd implements ImplicitlyCopyable {
    readonly result: Id<Binding>;

    constructor(result: Id<Binding>) {
        design();
    }
}

/** [lld] Resume the saved end failure after one common installation, with ? for a direct exit. */
export class ReportEnd implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly failed: Block | null;

    constructor(result: Id<Binding>, failed: Block | null) {
        design();
    }
}

export type EndFailure = Remember | PassEnd | SaveEnd | Block | null;

export class End implements ImplicitlyCopyable {
    /** [lld] A shortening call is itself the end. Print its raw result inside the selected failure arm. */
    range: boolean;
    readonly value: Id<Expression> | null;
    readonly failed: EndFailure;

    readonly executor: boolean;
    constructor(value: Id<Expression> | null, failed: EndFailure, executor: boolean) {
        design();
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        design();
    }
}

export class Attempt implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly hook: boolean;

    readonly executor: boolean;
    constructor(value: Id<Expression>, hook: boolean, executor: boolean) {
        design();
    }
}

export class Defer implements ImplicitlyCopyable {
    readonly field: string;
    readonly job: uint32;
    constructor(field: owned<string>, job: uint32) {
        design();
    }
}

export class CatchError implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    constructor(target: Id<Binding>) {
        design();
    }
}

/** [lld] Keep braces on a nested sequence with declared bindings in its scope. Splice other groups directly. */
export class Group implements ImplicitlyCopyable {
    readonly body: Block;
    readonly scoped: boolean;

    constructor(body: Block, scoped: boolean) {
        design();
    }
}

/** [lld] In-place growth for the exact Store authorized by Event.giveTo. Both expressions have already been evaluated. */
export class Grow implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly suffix: Id<Expression>;
    readonly borrowed: boolean;
    constructor(target: Id<Expression>, suffix: Id<Expression>, borrowed: boolean) {
        design();
    }
}

export type Statement =
    | IndexGuard
    | PushItem
    | JoinExit
    | JoinBlock
    | Match
    | Choice
    | Grow
    | ReserveList
    | Offer
    | NextItem
    | UnitChain
    | CloseResult
    | Request
    | CatchError
    | Group
    | Installed
    | Delivery
    | ReportEnd
    | Endings
    | End
    | ErrorValue
    | Finish
    | Defer
    | Attempt
    | Cases
    | Decompose
    | Pair
    | Pause
    | Resume
    | CaughtValue
    | AwaitResult
    | Finalized
    | Handled
    | Storage
    | Destroy
    | Guarded
    | Initialize
    | Store
    | Declare
    | Hold
    | HoldArm
    | Assign
    | Evaluate
    | Return
    | Branch
    | Repeat
    | Jump;

export class Pause implements ImplicitlyCopyable {
    readonly target: uint32;
    readonly number: uint32;
    readonly failure: boolean;
    /** [lld] Selected pending return home moved out of this branch, absent for error and control transfers. */
    readonly payload: Id<Binding> | null;
    constructor(target: uint32, number: uint32, failure: boolean, payload: Id<Binding> | null) {
        design();
    }
}

export class Resume implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly body: Block;
    readonly error: boolean;
    /** [lld] Bind the value carried from Pause in the resumed match arm. */
    readonly payload: Id<Binding> | null;
    constructor(number: uint32, body: Block, error: boolean, payload: Id<Binding> | null) {
        design();
    }
}

export class Cases implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly arms: Block;
    constructor(label: uint32, arms: Block) {
        design();
    }
}

/** [lld] Save the direct match of a fallible return and its catch value before the finalizer. */
export class CaughtValue implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly call: Id<Expression>;
    readonly error: Id<Binding> | null;
    readonly fallback: Id<Expression>;
    constructor(result: Id<Binding>, call: Id<Expression>, error: Id<Binding> | null, fallback: Id<Expression>) {
        design();
    }
}

/** [lld] A delivery match followed by the shared terminal end of the delivered, failed and closed paths. */
export class AwaitResult implements ImplicitlyCopyable {
    readonly child: Id<Expression>;
    readonly name: Id<Binding>;
    readonly output: Id<Expression>;
    readonly owner: Id<Expression>;
    readonly executor: boolean;
    constructor(
        child: Id<Expression>,
        name: Id<Binding>,
        output: Id<Expression>,
        owner: Id<Expression>,
        executor: boolean,
    ) {
        design();
    }
}

export class Finalized implements ImplicitlyCopyable {
    /** [lld] Preserve a native unit Result for normal continuation and direct failure. */
    forward: boolean;
    readonly label: uint32;
    readonly body: Block;
    readonly finalizer: Block;
    /** [lld] Count distinct return payload representations. Only multiple types need a local enum. */
    readonly payloads: uint32;
    constructor(label: uint32, body: Block, finalizer: Block, payloads: uint32) {
        design();
    }
}

export class Pair implements ImplicitlyCopyable {
    readonly first: Id<Binding>;
    readonly second: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(first: Id<Binding>, second: Id<Binding>, value: Id<Expression>) {
        design();
    }
}

export class Destination implements ImplicitlyCopyable {
    /** [lld] Preserve the optional result of next at a counted list position, including absence until the check. */
    optional: boolean;
    /** [lld] Flatten one additional absence layer for an already nullable list element. */
    flatten: boolean;
    readonly field: string;
    readonly gap: uint32;
    readonly target: Id<Binding>;
    readonly next: Id<Expression> | null;
    constructor(gap: uint32, target: Id<Binding>, next: Id<Expression> | null, field: owned<string>) {
        design();
    }
}

export class Remainder implements ImplicitlyCopyable {
    readonly count: Id<Binding> | null;
    readonly skipped: Id<Binding> | null;
    readonly tail: Id<Binding> | null;
    readonly fixed: boolean;
    readonly gap: uint32;

    constructor(
        count: Id<Binding> | null,
        skipped: Id<Binding> | null,
        tail: Id<Binding> | null,
        fixed: boolean,
        gap: uint32,
    ) {
        design();
    }
}

export class BindingPattern implements ImplicitlyCopyable {
    /** [lld] True if the pattern names every part. Another pattern ends with `..`. */
    whole: boolean;
    readonly structure: string | null;
    readonly declare: boolean;

    constructor(structure: owned<string | null>, declare: boolean) {
        design();
    }
}

export class Decompose implements ImplicitlyCopyable {
    readonly pattern: BindingPattern | null;
    readonly owner: Id<Expression>;
    readonly named: Run<Destination>;
    readonly rest: Remainder | null;
    readonly width: uint32;

    constructor(
        owner: Id<Expression>,
        named: Run<Destination>,
        rest: Remainder | null,
        width: uint32,
        pattern: BindingPattern | null,
    ) {
        design();
    }
}

export class Installed implements ImplicitlyCopyable {
    readonly part: Part;
    readonly value: Id<Expression>;
    constructor(part: Part, value: Id<Expression>) {
        design();
    }
}

/** [lld] A Rust labelled block with one typed exit value. */
export class JoinBlock implements ImplicitlyCopyable {
    /** [lld] Label local to the emitted routine. */
    readonly label: uint32;
    /** [lld] Destination for the surviving native value, absent for unit. */
    readonly target: Id<Binding> | null;
    /** [lld] All preceding paths to this join. */
    readonly body: Block;
    constructor(label: uint32, target: Id<Binding> | null, body: Block) {
        design();
    }
}

/** [lld] Break to an enclosing typed join, optionally moving a pending value. */
export class JoinExit implements ImplicitlyCopyable {
    /** [lld] Enclosing label. */
    readonly label: uint32;
    /** [lld] Transferred expression, absent for unit. */
    readonly value: Id<Expression> | null;
    constructor(label: uint32, value: Id<Expression> | null) {
        design();
    }
}

/** [lld] One element of a list under construction. */
export class PushItem implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly value: Id<Expression>;
    constructor(target: Id<Expression>, value: Id<Expression>) {
        design();
    }
}

/** [lld] One checked destructuring element. */
export class IndexGuard implements ImplicitlyCopyable {
    readonly limit: Id<Expression>;
    readonly index: uint32;
    readonly failed: Block;
    constructor(limit: Id<Expression>, index: uint32, failed: Block) {
        design();
    }
}

/** [lld] Allocate the whole known list once, after earlier values are prepared. */
export class ReserveList implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly source: Id<Expression>;
    readonly additional: uint32;
    constructor(target: Id<Binding>, source: Id<Expression>, additional: uint32) {
        design();
    }
}
