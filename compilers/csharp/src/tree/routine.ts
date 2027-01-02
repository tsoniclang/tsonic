import { Notes } from "./notes.js";
import {
    CheckedElement,
    Child,
    Conditional,
    FieldAccess,
    Invoke,
    Reference,
    Syntax,
    type Expression,
    type Operand,
} from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import {
    type Line,
    type Statement,
    Assign,
    BlockStatement,
    Declare,
    Evaluate,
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

// The last protected call of a block. The next one that fails into the same cleanup joins its try.
export class OpenRegion implements ImplicitlyCopyable {
    readonly cleanup: uint32;
    readonly body: uint32;
    readonly position: uint32;
    constructor(cleanup: uint32, body: uint32, position: uint32) {
        this.cleanup = cleanup;
        this.body = body;
        this.position = position;
    }
}

export class Block {
    readonly parent: uint32;
    departs: boolean;
    // A declaration or a nested statement needs the braces of this block.
    nests: boolean;
    open: OpenRegion | null;
    nodes: uint32[];
    label: string;
    advance: string;
    outerAdvance: boolean;
    advanceAt: uint32 | null;
    constructor(parent: uint32) {
        this.parent = parent;
        this.departs = false;
        this.nests = false;
        this.open = null;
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
    // Only some applications of the function need it, so it is the last input and has a default.
    optionalExecutor: boolean;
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
    // The name of a body for one application: getString.
    application: string;
    // The parameters of the class, which a static function repeats, and those of the function itself.
    ownerParameters: string[];
    ownerConstraints: string;
    ownParameters: string[];
    ownConstraints: string;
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
    elementCallable: boolean;
    // The end of a generic type that contains itself runs on the stack of the pending ends.
    stepped: boolean;
    unopened: uint32 | null;
    gated: boolean;
    // C# takes a body for an iterator only when it contains a yield.
    yields: boolean;
    result: Type;
    attributes: Attribute[];
    captures: uint32[];
    // The captures of an arrow of which the body lends the place. C# lends the place of a field, and none of an input.
    lent: Set<uint32>;
    // The function type whose class an arrow extends. A function with a name and a local function have none.
    base: string;
    inputs: uint32[];
    variables: Variable[];
    expressions: Expression[];
    expressionSites: Line[];
    expressionTypes: Type[];
    taken: Set<string>;
    labels: Set<string>;
    statements: Statement[];
    // The statements that C# admits between the semicolons of a for loop.
    components: Set<uint32>;
    sites: Line[];
    blocks: Block[];
    current: uint32;
    // The values of return ref, unless the function also returns another way.
    references: uint32[];
    // The locals whose reference stays within the function as long as none of them is returned.
    private confined: Set<uint32>;
    // A local and the reference that a later statement gives it.
    private targets: uint32[];
    private sources: uint32[];
    returnsValue: boolean;
    // The local functions that this one declares.
    nested: uint32[];

    record(this: mut<Routine>, item: owned<Statement>, site: Line): uint32 {
        const index = this.statements.len();
        if (is<Declare>(item)) {
            this.declared(item);
        }
        if (is<Declare | Evaluate | Assign>(item)) {
            this.components.insert(index);
        }
        this.statements.push(move(item));
        this.sites.push(site);
        return index;
    }

    private declared(this: mut<Routine>, item: Declare): void {
        const local = this.variables[item.variable];
        this.variables[item.variable].needed = true;
        if (local.mode.isEmpty()) {
            return;
        }
        if (local.initial !== null || item.initial === null || item.materialized) {
            this.variables[item.variable].rebound = true;
        } else {
            this.variables[item.variable].initial = item.initial;
        }
    }

    // What the statement says about the returned references of the function.
    private returned(this: mut<Routine>, item: Statement): void {
        if (is<Return>(item)) {
            const value = item.value;
            if (item.byRef && value !== null) {
                this.references.push(value);
                this.free(value);
            } else {
                this.returnsValue = true;
            }
        } else if (is<Assign>(item)) {
            const target: borrow<Expression> = this.expressions[item.target];
            const renewed = item.operator === "= ref";
            if (is<Reference>(target) && !target.constant && (renewed || this.variables[target.slot].type.stackOnly)) {
                this.variables[target.slot].rebound = this.variables[target.slot].rebound || renewed;
                this.targets.push(target.slot);
                this.sources.push(item.value);
                if (!this.confined.contains(target.slot)) {
                    this.free(item.value);
                }
            }
        }
    }

    // C# gives a ref local the lifetime of its first reference. One that starts at a static place could then not refer to
    // a local of the function. `scoped` gives it the lifetime of its block.
    confine(this: mut<Routine>, slot: uint32): void {
        this.variables[slot].scoped = true;
        this.confined.insert(slot);
    }

    // The function returns this reference, so what it comes from can leave the function too.
    private free(this: mut<Routine>, id: uint32): void {
        let pending: uint32[] = [id];
        while (true) {
            const next = pending.pop();
            if (next === null) {
                return;
            }
            const item: borrow<Expression> = this.expressions[next];
            if (is<Reference>(item) && !item.constant) {
                const slot: uint32 = item.slot;
                const initial = this.variables[slot].initial;
                if (initial !== null && initial < next) {
                    pending.push(initial);
                }
                if (this.confined.remove(slot)) {
                    this.variables[slot].scoped = false;
                    for (let i: uint32 = 0; i < this.targets.len(); i += 1) {
                        if (this.targets[i] === slot) {
                            pending.push(this.sources[i]);
                        }
                    }
                }
            } else if (is<FieldAccess | CheckedElement>(item)) {
                pending.push(item.receiver);
            } else if (is<Conditional>(item)) {
                pending.push(item.yes);
                pending.push(item.no);
            } else if (is<Syntax>(item)) {
                for (const child of item.children) {
                    pending.push(child);
                }
            } else if (is<Invoke>(item)) {
                for (let i: uint32 = 0; i < item.arguments.len(); i += 1) {
                    const argument: borrow<Operand> = item.arguments[i];
                    if (is<Child>(argument) && !item.modes[i].isEmpty()) {
                        pending.push(argument.index);
                    }
                }
            }
        }
    }

    // A reference into an array never refers to an input. A call says the same if the called function does.
    private inArray(this: Routine, id: uint32, calls: mut<uint32[]>): boolean {
        const item: borrow<Expression> = this.expressions[id];
        if (is<Reference>(item) && !item.constant && item.fields.len() === 0) {
            const local = this.variables[item.slot];
            const initial = local.initial;
            return (
                initial !== null &&
                initial < id &&
                !local.rebound &&
                !local.captured &&
                local.backing.isEmpty() &&
                this.inArray(initial, calls)
            );
        }
        if (is<Invoke>(item)) {
            calls.push(item.method);
            return item.direct && !item.native && item.slot === null;
        }
        let receiver: uint32 = 0;
        if (is<CheckedElement>(item)) {
            receiver = item.receiver;
        } else if (is<Syntax>(item) && item.projection && item.children.len() === 2) {
            receiver = item.children[0];
        } else {
            return false;
        }
        const type = this.expressionTypes[receiver];
        return type.listForm === "array" || (type.block && type.inlineStorage.isEmpty() && !type.emptyArray);
    }

    // The functions whose references have to lie in an array, so that those of this one do. Null if one cannot.
    arrayReturns(this: Routine): uint32[] | null {
        let calls: uint32[] = [];
        if (this.returnsValue || this.references.len() === 0) {
            return null;
        }
        for (const value of this.references) {
            if (!this.inArray(value, calls)) {
                return null;
            }
        }
        return move(calls);
    }

    // A declaration without a value can stand in front of the protected call before it.
    private movable(this: Routine, item: Statement): boolean {
        if (!is<Declare>(item) || item.initial !== null || item.usingValue || item.lendInitial || item.materialized) {
            return false;
        }
        const local = this.variables[item.variable];
        return (
            local.mode.isEmpty() &&
            local.backing.isEmpty() &&
            !local.captured &&
            !local.conditional &&
            !local.type.storage() &&
            !local.type.address &&
            !local.type.view &&
            !local.type.stackOnly
        );
    }

    // The protected call that was just written accepts the next one with the same cleanup.
    openRegion(this: mut<Routine>, cleanup: uint32, body: uint32): void {
        const last = this.blocks[this.current].nodes.len() - 1;
        this.blocks[this.current].open = new OpenRegion(cleanup, body, last);
    }

    closeRegion(this: mut<Routine>): void {
        this.blocks[this.current].open = null;
    }

    // The statements of the block continue the open protected call, behind the declarations written since.
    continueRegion(this: mut<Routine>, child: uint32): void {
        const open = this.blocks[this.current].open;
        if (open === null) {
            throw new Error("No protected call to continue");
        }
        const last = this.blocks[this.current].nodes.len() - 1;
        const region = this.blocks[this.current].nodes[open.position];
        for (let i = open.position; i < last; i += 1) {
            const next = this.blocks[this.current].nodes[i + 1];
            this.blocks[this.current].nodes[i] = next;
        }
        this.blocks[this.current].nodes[last] = region;
        for (let i: uint32 = 0; i < this.blocks[child].nodes.len(); i += 1) {
            const node = this.blocks[child].nodes[i];
            this.blocks[open.body].nodes.push(node);
        }
        this.openRegion(open.cleanup, open.body);
    }

    add(this: mut<Routine>, item: owned<Statement>, site: Line): void {
        if (is<Yield>(item)) {
            this.yields = true;
        }
        this.returned(item);
        if (!this.movable(item)) {
            this.closeRegion();
        }
        if (!is<Evaluate | Assign | Return | Raise>(item)) {
            this.blocks[this.current].nests = true;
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
            const open = this.blocks[child].open;
            const offset = this.blocks[this.current].nodes.len();
            this.blocks[this.current].departs = this.blocks[child].departs;
            this.blocks[this.current].nests = this.blocks[this.current].nests || this.blocks[child].nests;
            this.blocks[this.current].open =
                open === null ? null : new OpenRegion(open.cleanup, open.body, open.position + offset);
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
        this.optionalExecutor = false;
        this.authored = "";
        this.application = "";
        this.ownerParameters = [];
        this.ownerConstraints = "";
        this.ownParameters = [];
        this.ownConstraints = "";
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
        this.elementCallable = false;
        this.stepped = false;
        this.unopened = null;
        this.gated = false;
        this.yields = false;
        this.references = [];
        this.confined = new Set<uint32>();
        this.targets = [];
        this.sources = [];
        this.returnsValue = false;
        this.nested = [];
        this.attributes = [];
        this.captures = [];
        this.lent = new Set<uint32>();
        this.base = "";
        this.inputs = [];
        this.variables = [];
        this.expressions = [];
        this.expressionSites = [];
        this.expressionTypes = [];
        this.statements = [];
        this.components = new Set<uint32>();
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
    mode: string;
    scoped: boolean;
    // The place that a ref local stands for, and the loan of that place when one is taken.
    initial: uint32 | null;
    descriptor: uint32 | null;
    rebound: boolean;
    // A conditional home is declared only if a statement uses it.
    needed: boolean;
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
        this.initial = null;
        this.descriptor = null;
        this.rebound = false;
        this.needed = false;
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

// The Invoke of an arrow without a result. Its class is Function<T, Unit>.
export function givesUnit(row: Routine): boolean {
    return !row.base.isEmpty() && row.result.keyword === "void";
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
        row.constructs ||
        !row.executor.isEmpty() ||
        !is<Direct>(row.execution) ||
        !row.result.refReturn.isEmpty() ||
        row.result.address ||
        row.result.indirect ||
        row.ownParameters.len() !== 0 ||
        row.attributes.len() !== 0 ||
        row.captures.len() !== 0
    ) {
        return "";
    }
    const self = row.variables[receiver];
    if (self.type.stackOnly || self.type.separate || (self.mode !== "in " && self.mode !== "ref ")) {
        return "";
    }
    let parts: string[] = [row.authored, self.mode, self.scoped ? "scoped" : "", row.result.keyword];
    for (const slot of row.inputs) {
        if (slot !== receiver) {
            const input = row.variables[slot];
            if (input.type.address || input.type.indirect) {
                return "";
            }
            parts.push((input.scoped ? "scoped " : "") + input.mode + input.type.keyword);
        }
    }
    return parts.join("|");
}
