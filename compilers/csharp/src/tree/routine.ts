import { Notes } from "./item.js";
import { type Expression, Reference } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import {
    type Line,
    type Statement,
    Assign,
    BlockStatement,
    Declare,
    Break,
    Continue,
    Goto,
    If,
    Raise,
    Return,
    Try,
    Yield,
} from "./statement.js";
import type { Type } from "./type.js";

export function stableAliases(row: Routine): Map<uint32, uint32> {
    let rebound = new Set<uint32>();
    let declared = new Set<uint32>();
    for (const node of row.statements) {
        if (is<Assign>(node) && node.operator === "= ref") {
            const target: borrow<Expression> = row.expressions[node.target];
            if (is<Reference>(target) && !target.constant) {
                rebound.insert(target.slot);
            }
        }
        if (is<Declare>(node) && !declared.insert(node.variable)) {
            rebound.insert(node.variable);
        }
    }
    let aliases = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < row.statements.len(); i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (
            !is<Declare>(item) ||
            item.initial === null ||
            item.materialized ||
            item.usingValue ||
            item.lendInitial ||
            row.statementNotes.containsKey(i) ||
            rebound.contains(item.variable)
        ) {
            continue;
        }
        const slot = row.variables[item.variable];
        if (
            (slot.mode !== "ref " && slot.mode !== "in ") ||
            slot.scoped ||
            (slot.fromSource && !item.savedOperand) ||
            slot.captured ||
            !slot.backing.isEmpty() ||
            slot.type.address ||
            slot.type.cell ||
            !slot.optional.isEmpty()
        ) {
            continue;
        }
        const source: borrow<Expression> = row.expressions[item.initial];
        if (!is<Reference>(source) || !source.plainLocal() || source.scalarArm || rebound.contains(source.slot)) {
            continue;
        }
        const local = row.variables[source.slot];
        if (
            (slot.mode === "in " && local.mode !== "in ") ||
            local.scoped ||
            local.captured ||
            local.type.cell ||
            local.type.address ||
            !local.backing.isEmpty() ||
            !local.optional.isEmpty() ||
            local.type.keyword !== slot.type.keyword ||
            local.type.parameter !== slot.type.parameter
        ) {
            continue;
        }
        const home = aliases.get(source.slot) ?? source.slot;
        aliases.set(item.variable, home);
    }
    return move(aliases);
}

export class Block {
    readonly parent: uint32;
    departs: boolean;
    nodes: uint32[];
    label: string;
    advance: string;
    outerAdvance: boolean;
    advanceAt: uint32 | null;
    constructor(parent: uint32) {
        this.parent = parent;
        this.departs = false;
        this.nodes = [];
        this.label = "";
        this.advance = "";
        this.outerAdvance = false;
        this.advanceAt = null;
    }
}

export class Direct implements ImplicitlyCopyable {}

export class ReadyTask implements ImplicitlyCopyable {}

export class AsyncTask implements ImplicitlyCopyable {}

export class IteratorBody implements ImplicitlyCopyable {
    readonly asyncRequest: boolean;
    constructor(asyncRequest: boolean) {
        this.asyncRequest = asyncRequest;
    }
}

export class GatedBody implements ImplicitlyCopyable {
    readonly asyncRequest: boolean;
    constructor(asyncRequest: boolean) {
        this.asyncRequest = asyncRequest;
    }
}

export type Execution = Direct | ReadyTask | AsyncTask | IteratorBody | GatedBody;

export class Routine {
    readonly method: uint32;
    executor: string;
    authored: string;
    lexical: boolean;
    flow: string;
    execute: string;
    symbol: string | null;
    sourceModule: uint32;
    styleNames: boolean;
    alternatives: Map<uint32, string[]>;
    notes: Notes;
    inputNotes: Map<uint32, Notes>;
    statementNotes: Map<uint32, Notes>;
    application: string;
    representative: uint32;
    parameters: string;
    constraints: string;
    transfer: string;
    constructorName: string;
    caller: string;
    receiver: uint32 | null;
    returnsReceiver: boolean;
    explicitReceiver: boolean;
    constructs: boolean;
    execution: Execution;
    fallible: boolean;
    outcome: Type;
    collecting: boolean;
    endPolicies: uint32[];
    element: uint32 | null;
    elementBinding: boolean;
    unopened: uint32 | null;
    gated: boolean;
    // C# takes a body for an iterator only when it contains a yield.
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
    labels: Set<string>;
    statements: Statement[];
    sites: Line[];
    blocks: Block[];
    current: uint32;

    record(this: mut<Routine>, item: owned<Statement>, site: Line): uint32 {
        const index = this.statements.len();
        if (is<Declare>(item) && item.initial !== null && !this.variables[item.variable].mode.isEmpty()) {
            this.variables[item.variable].addressDeclaration = index;
        }
        this.statements.push(move(item));
        this.sites.push(site);
        return index;
    }

    add(this: mut<Routine>, item: owned<Statement>, site: Line): void {
        if (is<Yield>(item)) {
            this.yields = true;
        }
        let departs = is<Return | Raise | Break | Continue | Goto>(item);
        if (is<BlockStatement>(item)) {
            departs = this.blocks[item.block].departs;
        } else if (is<If>(item)) {
            departs = item.no !== null && this.blocks[item.yes].departs && this.blocks[item.no].departs;
        } else if (is<Try>(item) && item.reader === null) {
            const handled = item.handler === null || this.blocks[item.handler].departs;
            departs =
                (item.finalizer !== null && this.blocks[item.finalizer].departs) ||
                (handled && this.blocks[item.body].departs);
        }
        this.blocks[this.current].departs = departs;
        const index = this.record(move(item), site);
        this.blocks[this.current].nodes.push(index);
    }

    child(this: mut<Routine>): uint32 {
        const index = this.blocks.len();
        this.blocks.push(new Block(this.current));
        return index;
    }

    enter(this: mut<Routine>, child: uint32): void {
        this.current = child;
    }

    appendPrefix(this: mut<Routine>, child: uint32): void {
        if (this.blocks[child].nodes.len() !== 0) {
            this.blocks[this.current].departs = this.blocks[child].departs;
        }
        for (let i: uint32 = 0; i < this.blocks[child].nodes.len(); i += 1) {
            const index = this.blocks[child].nodes[i];
            this.blocks[this.current].nodes.push(index);
        }
    }

    leave(this: mut<Routine>): void {
        this.current = this.blocks[this.current].parent;
    }

    constructor(method: uint32, result: Type) {
        this.method = method;
        this.taken = new Set<string>();
        this.labels = new Set<string>();
        this.executor = "";
        this.authored = "";
        this.application = "";
        this.representative = method;
        this.parameters = "";
        this.constraints = "";
        this.transfer = "";
        this.constructorName = "";
        this.caller = "executor";
        this.lexical = false;
        this.flow = "";
        this.execute = "";
        this.symbol = null;
        this.sourceModule = 0;
        this.styleNames = true;
        this.alternatives = new Map<uint32, string[]>();
        this.notes = new Notes();
        this.inputNotes = new Map<uint32, Notes>();
        this.statementNotes = new Map<uint32, Notes>();
        this.receiver = null;
        this.returnsReceiver = false;
        this.explicitReceiver = false;
        this.constructs = false;
        this.execution = new Direct();
        this.fallible = false;
        this.outcome = result;
        this.collecting = false;
        this.endPolicies = [];
        this.element = null;
        this.elementBinding = false;
        this.unopened = null;
        this.gated = false;
        this.yields = false;
        this.attributes = [];
        this.captures = [];
        this.inputs = [];
        this.variables = [];
        this.expressions = [];
        this.expressionSites = [];
        this.expressionTypes = [];
        this.statements = [];
        this.sites = [];
        this.blocks = [new Block(0)];
        this.current = 0;
        this.result = result;
    }
}

export class Variable implements ImplicitlyCopyable {
    suggestion: string;
    fromSource: boolean;
    name: string;
    type: Type;
    optional: string;
    mode: string;
    scoped: boolean;
    addressDeclaration: uint32 | null;
    captured: boolean;
    localStorage: boolean;
    conditional: boolean;
    backing: string;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        this.type = type;
        this.name = "";
        this.suggestion = "";
        this.fromSource = false;
        this.optional = "";
        this.addressDeclaration = null;
        this.captured = false;
        this.localStorage = mode.isEmpty();
        this.conditional = false;
        this.backing = "";
        this.mode = mode;
        this.scoped = false;
        this.scope = scope;
    }

    storage(scope: uint32): boolean {
        return !this.captured && this.scope === scope && this.mode === "" && this.type.storage();
    }
}

export function receiverLoan(row: Routine): boolean {
    const slot = row.receiver;
    if (slot === null || !row.explicitReceiver || !row.returnsReceiver || row.result.refReturn.isEmpty()) {
        return false;
    }
    const self = row.variables[slot];
    return (
        !row.constructs &&
        !row.lexical &&
        row.executor.isEmpty() &&
        row.captures.len() === 0 &&
        !self.type.address &&
        !self.type.indirect &&
        !self.type.view &&
        !self.type.union &&
        !self.type.scalar &&
        !self.type.block &&
        !self.type.stackOnly &&
        !self.scoped &&
        (self.mode === "in " || self.mode === "ref ") &&
        (row.inputs.len() === 0 || row.inputs[0] !== slot)
    );
}

// The caller must agree on passing and the lifetime of a result. The
// actual type spelling never forms part of the key for an open position.
export function nativeSignature(row: Routine): string {
    const receiver = row.receiver;
    if (
        receiver === null ||
        row.explicitReceiver ||
        row.representative !== row.method ||
        row.constructs ||
        !row.executor.isEmpty() ||
        !is<Direct>(row.execution) ||
        !row.result.refReturn.isEmpty() ||
        row.result.address ||
        row.result.indirect ||
        !row.parameters.isEmpty() ||
        row.attributes.len() !== 0 ||
        row.captures.len() !== 0
    ) {
        return "";
    }
    const self = row.variables[receiver];
    if (
        !self.type.parameter.isEmpty() ||
        self.type.stackOnly ||
        self.type.separate ||
        (self.mode !== "in " && self.mode !== "ref ")
    ) {
        return "";
    }
    let parts: string[] = [row.authored, self.mode, self.scoped ? "scoped" : "", row.result.keyword];
    for (const slot of row.inputs) {
        if (slot !== receiver) {
            const input = row.variables[slot];
            if (input.type.address || input.type.indirect || !input.type.parameter.isEmpty()) {
                return "";
            }
            parts.push((input.scoped ? "scoped " : "") + input.mode + input.type.keyword);
        }
    }
    return parts.join("|");
}
