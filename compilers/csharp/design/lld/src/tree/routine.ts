import { design } from "../design.js";
import { Notes } from "./notes.js";
import { type Expression } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import { type Line, type Statement } from "./statement.js";
import type { Type } from "./type.js";

export class OpenRegion implements ImplicitlyCopyable {
    readonly cleanup: uint32;
    readonly body: uint32;
    readonly position: uint32;
    constructor(cleanup: uint32, body: uint32, position: uint32) {
        design();
    }
}

export class Block {
    readonly parent: uint32;
    /** [lld] Whether the last appended statement leaves on every C# path. Empty blocks fall through. */
    departs: boolean;
    nests: boolean;
    open: OpenRegion | null;
    nodes: uint32[];
    /** [lld] Targets are allocated only for nonlocal exits or a continue that must reach an explicit step. */
    label: string;
    advance: string;
    /** [lld] A continue from a nested loop needs a label even for a simple step. */
    outerAdvance: boolean;
    /** [lld] Index immediately after the authored loop body when a step or post-test prefix follows. */
    advanceAt: uint32 | null;
    constructor(parent: uint32) {
        design();
    }
}

/** [lld] Synchronous method or constructor with no control state after return. */
export class Direct implements ImplicitlyCopyable {}

/** [lld] A completed task retains its owned outcome without storing a continuation. */
export class ReadyTask implements ImplicitlyCopyable {}

/** [lld] A suspending task. Its selected inputs and native continuation own its storage. */
export class AsyncTask implements ImplicitlyCopyable {}

/** [lld] Native yield return. The request API can be asynchronous even when the underlying iteration never awaits. */
export class IteratorBody implements ImplicitlyCopyable {
    readonly asyncRequest: boolean;
    constructor(asyncRequest: boolean) {
        design();
    }
}

/** [lld] Use the runtime request and offer gates when ordinary CLR disposal or yield cannot implement the required close. */
export class GatedBody implements ImplicitlyCopyable {
    readonly asyncRequest: boolean;
    constructor(asyncRequest: boolean) {
        design();
    }
}

export type Execution = Direct | ReadyTask | AsyncTask | IteratorBody | GatedBody;

/** [lld] A finished member with C# expressions, blocks and variables. Native suspension storage is separate from the writer's temporary Frame. */
export class Routine {
    readonly method: uint32;
    executor: string;
    optionalExecutor: boolean;
    authored: string;
    /** [lld] True only for a lexical declaration at a LocalFunction node. */
    lexical: boolean;
    /** [lld] Local names reserved after every authored name, for the task owner and the SDK async function. */
    flow: string;
    execute: string;
    /** [lld] Export symbol named by the selected cname attribute. */
    symbol: string | null;
    sourceModule: uint32;
    styleNames: boolean;
    /** [lld] Additional C# candidates from shared in order, indexed by the native slot that actually needs storage. */
    alternatives: Map<uint32, string[]>;
    notes: Notes;
    /** [lld] Indexed by input slot. */
    inputNotes: Map<uint32, Notes>;
    /** [lld] Indexed by native statement. Preserve commented nodes through control shaping. */
    statementNotes: Map<uint32, Notes>;
    /** [lld] Shared application spelling for competing closed methods. Reserve the injected executor among local bindings. */
    application: string;
    ownerParameters: string[];
    ownerConstraints: string;
    ownParameters: string[];
    ownConstraints: string;
    caller: string;
    /** [lld] The native receiver variable carries the chosen in, ref or owning mode. Use a readonly struct member for implicit read access. */
    receiver: uint32 | null;
    /** [lld] The result borrows the struct receiver according to Signature.result.origins. The completed body distinguishes an independent array place from a reference to the receiver slot. */
    returnsReceiver: boolean;
    /** [lld] A static method takes the actual receiver as a byref argument instead of making a defensive struct copy. */
    explicitReceiver: boolean;
    constructs: boolean;
    execution: Execution;
    fallible: boolean;
    outcome: Type;
    collecting: boolean;
    endPolicies: uint32[];
    element: uint32 | null;
    elementBinding: boolean;
    stepped: boolean;
    unopened: uint32 | null;
    gated: boolean;
    /** [lld] Set when a yield is added. C# takes a body for an iterator only when it contains one. */
    yields: boolean;
    result: Type;
    attributes: Attribute[];
    captures: uint32[];
    inputs: uint32[];
    variables: Variable[];
    expressions: Expression[];
    expressionSites: Line[];
    expressionTypes: Type[];
    taken: Set<string>;
    /** [lld] Names of actual loop destinations in this routine, disjoint from generated jumps. */
    labels: Set<string>;
    statements: Statement[];
    components: Set<uint32>;
    sites: Line[];
    blocks: Block[];
    current: uint32;
    references: uint32[];
    returnsValue: boolean;
    nested: uint32[];

    /** [lld] Record the incoming statement's C# departure before moving it. Inspect only its direct child block facts. */
    /** [lld] Register one native statement and its position. A header component is referenced from the loop rather than the surrounding block. */
    record(this: mut<Routine>, item: owned<Statement>, site: Line): uint32 {
        design();
    }

    arrayReturns(this: Routine): uint32[] | null {
        design();
    }

    /** [lld] Declare this reference local as scoped. A later return of the reference takes the scope away again, and that of every local whose reference it can hold. */
    confine(this: mut<Routine>, slot: uint32): void {
        design();
    }

    openRegion(this: mut<Routine>, cleanup: uint32, body: uint32): void {
        design();
    }

    closeRegion(this: mut<Routine>): void {
        design();
    }

    continueRegion(this: mut<Routine>, child: uint32): void {
        design();
    }

    add(this: mut<Routine>, item: owned<Statement>, site: Line): void {
        design();
    }

    child(this: mut<Routine>): uint32 {
        design();
    }

    enter(this: mut<Routine>, child: uint32): void {
        design();
    }

    /** [lld] Append a finished operand prefix at the current evaluation point after preserving the earlier operands. Keep lexical compound statements intact. Transfer the departure fact for a nonempty prefix. */
    appendPrefix(this: mut<Routine>, child: uint32): void {
        design();
    }

    leave(this: mut<Routine>): void {
        design();
    }

    constructor(method: uint32, result: Type) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    /** [lld] A source binding keeps its name. Defer naming a save until its emitted declaration space is known. Give source-based suggestions priority. */
    suggestion: string;
    fromSource: boolean;
    name: string;
    type: Type;
    /** [lld] The selected input mode can become in on a shared open readonly parameter before printing. */
    mode: string;
    /** [lld] A by-reference input excluded by the selected by-reference result origins. Declaration only. */
    scoped: boolean;
    initial: uint32 | null;
    descriptor: uint32 | null;
    rebound: boolean;
    needed: boolean;
    captured: boolean;
    /** [lld] A declaration emitted in the routine can host a cell. Never promote an incoming reference or the receiver this way. */
    localStorage: boolean;
    /** [lld] An owned local with conditional occupancy needs storage visible to its later guarded end. */
    conditional: boolean;
    /** [lld] Native name of the stable Loan for a captured owner that needs a shared cell. Empty for a lexical capture. */
    backing: string;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        design();
    }

    storage(scope: uint32): boolean {
        design();
    }
}

/** [lld] Use an extension for a direct inline value whose ref result requires an explicit by-reference receiver. Do not expose any receiver descriptor as a ref parameter. */
export function receiverLoan(row: Routine): boolean {
    design();
}

/** [lld] Compare the actual passing, scope and result of a direct value receiver witness. A nonrepresentative, generic, indirect, suspended or otherwise ineligible method has no native witness signature. */
export function nativeSignature(row: Routine): string {
    design();
}
