import type { Expression } from "./expression.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Attribute } from "./attribute.js";
import {
    Line,
    Park,
    Propagate,
    type Round,
    type Statement,
    type IfFlag,
    type When,
    type SelectCase,
    If,
    Switch,
    Try,
    Guard,
    type RememberFailure,
    type IfReleaseFailed,
    type IfEnded,
    Storage,
    Raise,
    Return,
    Passage,
    Goto,
    Continue,
    Break,
    Unreachable,
} from "./statement.js";
import type { Type } from "./type.js";

// Blocks alone determine execution order. Node identities remain stable
// while sibling blocks and failure handlers are built independently.
export class Block {
    readonly parent: uint32;
    nodes: uint32[];
    work: boolean;
    replacesFailure: boolean;
    yieldsItem: boolean;
    terminal: boolean;
    constructor(parent: uint32) {
        this.parent = parent;
        this.nodes = [];
        this.work = false;
        this.replacesFailure = false;
        this.yieldsItem = false;
        this.terminal = false;
    }
}

export class LoopScope {
    readonly mark: uint32;
    readonly step: boolean;
    stepping: boolean;
    readonly switches: uint32;
    constructor(mark: uint32, step: boolean, switches: uint32) {
        this.switches = switches;
        this.mark = mark;
        this.step = step;
        this.stepping = false;
    }
}

export class Routine {
    executor: string;
    readyPairs: Map<uint32, uint32>;
    inlineBody: boolean;
    consumesEnvironment: boolean;
    authored: string;
    receiver: uint32 | null;
    onlyReady: boolean;
    aliases: Map<uint32, uint32>;
    constructs: boolean;
    scalarChoice: boolean;
    switches: uint32;
    loops: LoopScope[];
    crossings: Set<string>;
    finishes: Set<uint32>;
    sourceNames: Map<uint32, string>;
    sourceModule: uint32;
    symbol: string | null;
    element: uint32 | null;
    elementBinding: boolean;
    readonly method: uint32;
    result: Type;
    outcome: Type | null;
    iterator: boolean;
    asyncIterator: boolean;
    kept: Set<uint32>;
    nativeSlots: Set<uint32>;
    directIterator: boolean;
    relays: Set<uint32>;
    makers: Map<uint32, Round>;
    attributes: Attribute[];
    flags: uint32[];
    selectors: Set<uint32>;
    selectedCases: Set<string>;
    endPolicies: uint32[];
    savesFailure: boolean;
    collecting: boolean;
    fallible: boolean;
    returns: Set<uint32>;
    lent: Set<uint32>;
    omitted: Set<uint32>;
    atBinding: Set<uint32>;
    captures: uint32[];
    cells: Map<uint32, Type>;
    stackEnvironment: boolean;
    inputs: uint32[];
    slots: Variable[];
    sites: Line[];
    nodes: Statement[];
    blocks: Block[];
    current: uint32;
    catches: uint32;
    caughtYield: boolean;

    add(this: mut<Routine>, item: owned<Statement>): void {
        if (!is<Line>(item)) {
            this.blocks[this.current].work = true;
        }
        if (is<Propagate>(item)) {
            this.blocks[this.current].replacesFailure = true;
        }
        if (is<Park>(item) && item.item !== null) {
            this.blocks[this.current].yieldsItem = true;
        }
        this.blocks[this.current].nodes.push(this.nodes.len());
        this.nodes.push(move(item));
    }

    child(this: mut<Routine>): uint32 {
        const id = this.blocks.len();
        this.blocks.push(new Block(this.current));
        return id;
    }

    enter(this: mut<Routine>, child: uint32): void {
        if (this.blocks[child].parent !== this.current) {
            throw new Error("Wrong parent block");
        }
        this.current = child;
    }

    leave(this: mut<Routine>): void {
        if (this.current === 0) {
            throw new Error("Cannot leave the method root");
        }
        const terminal = this.endsHere();
        this.blocks[this.current].terminal = terminal;
        const parent = this.blocks[this.current].parent;
        if (this.blocks[this.current].replacesFailure) {
            this.blocks[parent].replacesFailure = true;
        }
        if (this.blocks[this.current].yieldsItem) {
            this.blocks[parent].yieldsItem = true;
        }
        this.current = parent;
    }

    // A closed child has a definite CLR transfer on every emitted path.
    // Line records carry no execution. A label reopens fallthrough.
    private endsHere(): boolean {
        const entries: borrow<uint32[]> = this.blocks[this.current].nodes;
        for (let i = entries.len(); i > 0; i -= 1) {
            const item: borrow<Statement> = this.nodes[entries[i - 1]];
            if (is<Line>(item)) {
                continue;
            }
            if (is<If>(item)) {
                const no = item.no;
                return no !== null && this.blocks[item.yes].terminal && this.blocks[no].terminal;
            }
            if (is<Switch>(item)) {
                for (const arm of item.arms) {
                    if (!this.blocks[arm.body].terminal) {
                        return false;
                    }
                }
                return this.blocks[item.otherwise].terminal;
            }
            if (is<Storage>(item)) {
                return this.blocks[item.body].terminal;
            }
            if (is<Guard>(item)) {
                return this.blocks[item.finalizer].terminal;
            }
            if (is<Try>(item)) {
                if (item.handler === null) {
                    return this.blocks[item.body].terminal;
                }
                return this.blocks[item.body].terminal && this.blocks[item.other].terminal;
            }
            return is<Return | Raise | Passage | Goto | Break | Continue | Unreachable>(item);
        }
        return false;
    }

    requireExit(this: mut<Routine>): void {
        if (!this.endsHere()) {
            this.add(new Unreachable());
        }
    }

    // Only a read can disappear with the last work in its arms.
    branch(
        this: mut<Routine>,
        test: owned<Expression | IfFlag | When | SelectCase>,
        yes: uint32,
        no: uint32 | null,
    ): void {
        const positive = this.blocks[yes].work;
        const negative = no !== null && this.blocks[no].work;
        if (!positive && !negative) {
            return;
        }
        let branch = new If(move(test), positive || no === null ? yes : no, positive && negative ? no : null);
        branch.invert = !positive;
        this.add(move(branch));
    }

    conditional(this: mut<Routine>, test: RememberFailure | IfReleaseFailed | IfEnded): void {
        const yes = this.child();
        this.add(new If(test, yes, null));
        this.enter(yes);
    }

    hasBlock(): boolean {
        return this.nativeSlots.len() !== 0 || this.cells.len() !== 0;
    }

    constructor(method: uint32, result: Type) {
        this.readyPairs = new Map<uint32, uint32>();
        this.inlineBody = false;
        this.consumesEnvironment = false;
        this.authored = "";
        this.receiver = null;
        this.onlyReady = false;
        this.aliases = new Map<uint32, uint32>();
        this.constructs = false;
        this.scalarChoice = false;
        this.switches = 0;
        this.loops = [];
        this.crossings = new Set<string>();
        this.finishes = new Set<uint32>();
        this.sourceNames = new Map<uint32, string>();
        this.sourceModule = 0;
        this.symbol = null;
        this.element = null;
        this.elementBinding = false;
        this.executor = "";
        this.method = method;
        this.result = result;
        this.outcome = null;
        this.iterator = false;
        this.asyncIterator = false;
        this.kept = new Set<uint32>();
        this.nativeSlots = new Set<uint32>();
        this.directIterator = false;
        this.relays = new Set<uint32>();
        this.makers = new Map<uint32, Round>();
        this.attributes = [];
        this.flags = [];
        this.selectors = new Set<uint32>();
        this.selectedCases = new Set<string>();
        this.endPolicies = [];
        this.savesFailure = false;
        this.inputs = [];
        this.collecting = false;
        this.fallible = false;
        this.returns = new Set<uint32>();
        this.lent = new Set<uint32>();
        this.omitted = new Set<uint32>();
        this.atBinding = new Set<uint32>();
        this.captures = [];
        this.stackEnvironment = false;
        this.cells = new Map<uint32, Type>();
        this.slots = [];
        this.sites = [];
        this.nodes = [];
        this.blocks = [new Block(0)];
        this.current = 0;
        this.catches = 0;
        this.caughtYield = false;
    }
}

export class Variable implements ImplicitlyCopyable {
    type: Type;
    optional: string;
    readonly mode: string;
    captured: boolean;
    readonly scope: uint32;

    constructor(type: Type, mode: string, scope: uint32) {
        this.type = type;
        this.optional = "";
        this.mode = mode;
        this.scope = scope;
        this.captured = false;
    }

    storage(scope: uint32): boolean {
        return !this.captured && this.scope === scope && this.mode === "" && this.type.storage();
    }
}
