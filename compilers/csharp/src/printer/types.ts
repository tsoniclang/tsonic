import { ExecutorInputs } from "./runtime/executor.js";
import { BeginScan, Guard, If, IfReleaseFailed, Loop, RequestItem, Scan, Try } from "../tree/statement.js";
import { type Struct, distinct } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import type { Tree } from "../tree/tree.js";
import type { Routine, Variable } from "../tree/routine.js";

// Slot numbers restart at zero in every routine. Share their spellings
// across this output without keeping any names alive between projects.
export class Symbols {
    readonly executor: ExecutorInputs;
    readonly runtime: boolean;
    readonly hidden: Set<string>;
    readonly immediate: Set<uint32>;
    scope: Set<string>;
    nullable: Set<uint32>;
    stackProducts: Set<uint32>;
    readonly products: Map<uint32, string>;
    readonly fields: Map<string, string[]>;
    readonly constructors: Map<uint32, string>;
    readonly members: Set<uint32>;
    readonly methods: Map<uint32, string>;
    patternLocal: string;
    cleanupFailure: string;
    taskFailure: string;
    received: string;
    lists: Map<uint32, string>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    private offsets: Map<uint32, uint32>;

    constructor(tree: Tree, types: Struct[], runtime: boolean) {
        this.executor = new ExecutorInputs(tree);
        this.runtime = runtime;
        this.hidden = conflicts(tree, types);
        this.immediate = immediateBodies(tree);
        this.scope = new Set<string>();
        this.nullable = new Set<uint32>();
        this.stackProducts = new Set<uint32>();
        let products = new Map<uint32, string>();
        let fields = new Map<string, string[]>();
        for (const type of types) {
            if (type.stack) {
                this.stackProducts.add(type.id);
            }
            products.set(type.id, type.type.keyword);
            let members: string[] = [];
            for (const name of type.names) {
                members.add(name);
            }
            fields.set(type.type.keyword, move(members));
        }
        this.products = move(products);
        this.fields = move(fields);
        let constructors = new Map<uint32, string>();
        let members = new Set<uint32>();
        let names = new Map<uint32, string>();
        let taken = new Set<string>();
        taken.add("M0");
        for (const row of tree.methods) {
            if (row.authored.isEmpty) {
                continue;
            }
            const receiver = row.receiver;
            if (receiver !== null) {
                const owner = row.slots[receiver].type.keyword;
                if (row.constructs) {
                    constructors.set(row.method, owner);
                } else {
                    members.add(row.method);
                }
                names.set(row.method, row.authored);
            } else {
                names.set(row.method, distinct(row.authored, taken));
            }
        }
        for (const row of tree.methods) {
            if (!row.authored.isEmpty) {
                continue;
            }
            names.set(row.method, distinct(`F${row.method}`, taken));
        }
        this.methods = move(names);
        this.members = move(members);
        this.constructors = move(constructors);
        this.patternLocal = "arm";
        this.cleanupFailure = "failure";
        this.taskFailure = "error";
        this.received = "received";
        this.lists = new Map<uint32, string>();
        this.offsets = new Map<uint32, uint32>();
        this.slots = ["v0"];
        this.defaults = ["v0 = default!"];
        this.constants = new Map<uint32, string>();
        for (const item of tree.constants) {
            this.constants.set(item.id, `M0.C${item.id}.Storage`);
        }
        this.positions(tree);
    }

    private positions(this: mut<Symbols>, tree: Tree): void {
        let next: uint32 = 0;
        for (const row of tree.methods) {
            if (row.sites.count !== 0) {
                this.offsets.set(row.method, next);
            }
            next += row.sites.count;
            while (this.slots.count < row.slots.count) {
                const name = `v${this.slots.count}`;
                this.slots.add(name);
                this.defaults.add(name + " = default!");
            }
        }
    }

    support(name: string): string {
        return this.runtime && !this.hidden.has(name) && !this.scope.has(name)
            ? name
            : "global::Tsonic.Runtime." + name;
    }

    spelling(name: string): string {
        const prefix = "global::Tsonic.Runtime.";
        if (!this.runtime || !name.contains(prefix)) {
            return name;
        }
        const parts = name.split(prefix);
        let result = parts[0];
        for (let i: uint32 = 1; i < parts.count; i += 1) {
            const part = parts[i];
            let id = "";
            for (const character of part) {
                const code = character.code;
                if (code === 60 || code === 62 || code === 44 || code === 91 || code === 63) {
                    break;
                }
                id += string.fromCode(code) ?? "";
            }
            if (id.contains(".") || this.hidden.has(id) || this.scope.has(id)) {
                result += prefix;
            }
            result += part;
        }
        return result;
    }

    product(id: uint32): string {
        const name = this.products.get(id);
        if (name === null) {
            throw new Error("Missing C# product");
        }
        return name;
    }

    field(name: string, index: uint32): string {
        const fields: borrow<string[] | null> = this.fields.get(name);
        if (fields === null || index >= fields.count) {
            throw new Error("Missing C# field");
        }
        return fields[index];
    }

    member(id: uint32 | null, index: uint32): string {
        return id === null ? `f${index}` : this.field(this.product(id), index);
    }

    method(id: uint32): string {
        const name = this.methods.get(id);
        if (name === null) {
            throw new Error("Missing method name");
        }
        return name;
    }

    enter(this: mut<Symbols>, row: Routine): void {
        this.lists = new Map<uint32, string>();
        let taken = new Set<string>();
        reserve(row, taken);
        this.nullable = new Set<uint32>();
        if (row.captures.count !== 0) {
            taken.add("context");
        }
        if (row.outcome !== null) {
            taken.add("flow");
            taken.add("Execute");
            taken.add("Interrupted");
            taken.add("wasInterrupted");
        }
        if (row.savesFailure) {
            taken.add("lastRelease");
        }
        if (row.collecting || row.fallible) {
            taken.add("releaseError");
        }
        for (const flag of row.flags) {
            taken.add(`flag${flag}`);
        }
        for (const scope of row.selectors) {
            taken.add(`case${scope}`);
        }
        for (const id of row.kept) {
            taken.add(`loan${id}`);
        }
        for (const name of row.sourceNames) {
            this.slots[name.key] = distinct(name.value, taken);
        }
        for (let i: uint32 = 0; i < row.slots.count; i += 1) {
            if (!row.sourceNames.has(i)) {
                this.slots[i] = distinct(`v${i}`, taken);
            }
            if (row.receiver !== null && row.receiver === i) {
                this.slots[i] = "this";
            }
            this.defaults[i] = this.slots[i] + " = default!";
            if (!row.slots[i].optional.isEmpty) {
                this.nullable.add(i);
            }
            const form = row.slots[i].type.listForm;
            if (!form.isEmpty && form !== "slice") {
                this.lists.set(i, form);
            }
        }
        for (const alias of row.aliases) {
            this.slots[alias.key] = this.slots[alias.value];
        }
        this.patternLocal = distinct("arm", taken);
        this.cleanupFailure = distinct("failure", taken);
        this.taskFailure = distinct("error", taken);
        this.received = distinct("received", taken);
        this.scope = move(taken);
    }

    site(method: uint32, index: uint32 | null): string {
        if (index === null) {
            return "";
        }
        const offset = this.offsets.get(method);
        if (offset === null) {
            throw new Error("Missing check site range");
        }
        return `global::Tsonic.Runtime.M0.SiteBase + ${offset + index}U`;
    }
}

export function typeName(type: Type): string {
    const name = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
    return type.address ? `Loan<${name}>` : name;
}

// Uninitialized slots can cross labels. Keep their default initialization
// before control flow, and never mix ref bindings with value declarations.
export function localsByType(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    let declarations: string[][] = [];
    let positions = new Map<string, uint32>();
    for (let slot: uint32 = 0; slot < row.slots.count; slot += 1) {
        const variable: borrow<Variable> = row.slots[slot];
        if (row.receiver !== null && slot === row.receiver) {
            continue;
        }
        if (row.omitted.has(slot) || row.atBinding.has(slot) || variable.captured || inputs.has(slot)) {
            continue;
        }
        const type = symbols.spelling(typeName(variable.type));
        if (variable.mode !== "") {
            const mode = variable.mode === "in " ? "ref readonly" : "ref";
            if (row.kept.has(slot)) {
                lines.add(`        Loan<${type}> loan${slot} = default;`);
            }
            lines.add(`        ${type} vacant${slot} = default!;`);
            lines.add(`        scoped ${mode} ${type} ${symbols.slots[slot]} = ref vacant${slot};`);
            continue;
        }
        if (row.kept.has(slot)) {
            cell(symbols, lines, slot, type, "default!");
            continue;
        }
        const span = variable.type.view && !row.result.view && type.startsWith("global::System.");
        const binding = variable.type.stackOnly || span ? "scoped " + type : type;
        const index = positions.get(binding);
        const name: borrow<string> = symbols.defaults[slot];
        if (index === null) {
            positions.set(binding, declarations.count);
            declarations.add([name]);
        } else {
            declarations[index].add(name);
        }
    }
    for (const entry of positions) {
        lines.add(`        ${entry.key} ${declarations[entry.value].join(", ")};`);
    }
}

export function cell(symbols: Symbols, lines: mut<string[]>, slot: uint32, type: string, initial: string): void {
    lines.add(`        var loan${slot} = new Loan<${type}>(new Cell<${type}>(${initial}));`);
    lines.add(`        ref ${type} ${symbols.slots[slot]} = ref loan${slot}.Value;`);
}

function conflicts(tree: Tree, types: Struct[]): Set<string> {
    let hidden = new Set<string>();
    for (const type of types) {
        hidden.add(type.type.keyword);
        for (const name of type.names) {
            hidden.add(name);
        }
    }
    for (const row of tree.methods) {
        if (!row.authored.isEmpty) {
            hidden.add(row.authored);
        }
    }
    return move(hidden);
}

function immediateBodies(tree: Tree): Set<uint32> {
    let ids = new Set<uint32>();
    for (const row of tree.methods) {
        if (row.onlyReady) {
            ids.add(row.method);
        }
    }
    return move(ids);
}

function reserve(row: Routine, taken: mut<Set<string>>): void {
    if (!row.executor.isEmpty) {
        taken.add("__executor");
    }
    taken.add("M0");
    for (const input of row.inputs) {
        if (row.kept.has(input)) {
            taken.add(`input${input}`);
        }
    }
    for (const cell of row.cells) {
        taken.add(`storage${cell.key}`);
    }
    for (let id: uint32 = 0; id < row.slots.count; id += 1) {
        if (!row.slots[id].mode.isEmpty && !row.atBinding.has(id)) {
            taken.add(`vacant${id}`);
        }
    }
    for (const item of row.nodes) {
        if (is<Guard>(item)) {
            taken.add(`way${item.id}`);
            taken.add(`pending${item.id}`);
            taken.add(`e${item.id}`);
        } else if (is<Try>(item)) {
            if (item.handler !== null) {
                taken.add(`caught${item.handler}`);
                taken.add(`closing${item.handler}`);
            }
            if (item.operation !== null) {
                taken.add(`done${item.operation}`);
                taken.add(`interrupted${item.operation}`);
            }
        } else if (is<Loop>(item) && row.outcome !== null) {
            taken.add(`closingLoop${item.mark}`);
        } else if (is<If>(item) && is<IfReleaseFailed>(item.test)) {
            taken.add(`fault${item.test.start}`);
        } else if (is<BeginScan>(item)) {
            taken.add(`scan${item.source}`);
            if (item.bounded) {
                taken.add(`extent${item.source}`);
            }
        } else if (is<Scan>(item)) {
            taken.add(`more${item.result}`);
        } else if (is<RequestItem>(item)) {
            const id = item.result;
            taken.add(`more${id}`);
            taken.add(`turn${id}`);
            taken.add(`reader${id}`);
            taken.add(`moves${id}`);
            taken.add(`pendingMove${id}`);
            taken.add(`pending${id}`);
            taken.add(`item${id}`);
            taken.add(`live${id}`);
            taken.add(`Take${id}`);
        }
    }
}
