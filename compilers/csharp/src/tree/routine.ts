import type { Expression } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import {
    type Line,
    type Statement,
    BlockStatement,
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

export class Block {
    readonly parent: uint32;
    nodes: uint32[];
    label: string;
    advance: string;
    advanceAt: uint32 | null;
    constructor(parent: uint32) {
        this.parent = parent;
        this.nodes = [];
        this.label = "";
        this.advance = "";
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
    receiver: uint32 | null;
    returnsReceiver: boolean;
    explicitReceiver: boolean;
    constructs: boolean;
    execution: Execution;
    fallible: boolean;
    outcome: Type;
    collecting: boolean;
    endPolicies: uint32[];
    consumesEnvironment: boolean;
    element: uint32 | null;
    elementBinding: boolean;
    unopened: uint32 | null;
    gated: boolean;
    resumeOnClose: boolean;
    // C# takes a body for an iterator only when it contains a yield.
    yields: boolean;
    nativeCalls: uint32[];
    result: Type;
    attributes: Attribute[];
    captures: uint32[];
    inputs: uint32[];
    variables: Variable[];
    expressions: Expression[];
    expressionSites: Line[];
    expressionTypes: Type[];
    taken: Set<string>;
    statements: Statement[];
    sites: Line[];
    blocks: Block[];
    current: uint32;

    add(this: mut<Routine>, item: owned<Statement>, site: Line): void {
        const index = this.statements.len();
        if (is<Yield>(item)) {
            this.yields = true;
        }
        this.statements.push(move(item));
        this.sites.push(site);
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
        for (let i: uint32 = 0; i < this.blocks[child].nodes.len(); i += 1) {
            const index = this.blocks[child].nodes[i];
            this.blocks[this.current].nodes.push(index);
        }
    }

    // Whether control never reaches the end of the block, as C# itself decides it.
    departs(block: uint32): boolean {
        const nodes: borrow<uint32[]> = this.blocks[block].nodes;
        if (nodes.len() === 0) {
            return false;
        }
        const last: borrow<Statement> = this.statements[nodes[nodes.len() - 1]];
        if (is<Return | Raise | Break | Continue | Goto>(last)) {
            return true;
        }
        if (is<BlockStatement>(last)) {
            return this.departs(last.block);
        }
        if (is<If>(last)) {
            return last.no !== null && this.departs(last.yes) && this.departs(last.no);
        }
        if (!is<Try>(last) || last.reader !== null) {
            return false;
        }
        const handled = last.handler === null || this.departs(last.handler);
        return (last.finalizer !== null && this.departs(last.finalizer)) || (handled && this.departs(last.body));
    }

    leave(this: mut<Routine>): void {
        this.current = this.blocks[this.current].parent;
    }

    constructor(method: uint32, result: Type) {
        this.method = method;
        this.taken = new Set<string>();
        this.executor = "";
        this.authored = "";
        this.lexical = false;
        this.flow = "";
        this.execute = "";
        this.symbol = null;
        this.sourceModule = 0;
        this.receiver = null;
        this.returnsReceiver = false;
        this.explicitReceiver = false;
        this.constructs = false;
        this.execution = new Direct();
        this.fallible = false;
        this.outcome = result;
        this.collecting = false;
        this.endPolicies = [];
        this.consumesEnvironment = false;
        this.element = null;
        this.elementBinding = false;
        this.unopened = null;
        this.gated = false;
        this.resumeOnClose = false;
        this.yields = false;
        this.nativeCalls = [];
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
    name: string;
    type: Type;
    optional: string;
    readonly mode: string;
    captured: boolean;
    localStorage: boolean;
    conditional: boolean;
    backing: string;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        this.type = type;
        this.name = "";
        this.optional = "";
        this.captured = false;
        this.localStorage = mode.isEmpty();
        this.conditional = false;
        this.backing = "";
        this.mode = mode;
        this.scope = scope;
    }

    storage(scope: uint32): boolean {
        return !this.captured && this.scope === scope && this.mode === "" && this.type.storage();
    }
}
