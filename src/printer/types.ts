import type { Type } from "../tree/type.js";
import type { Tree } from "../tree/tree.js";
import type { Routine, Variable } from "../tree/routine.js";

// Slot numbers restart at zero in every routine. Share their spellings
// across this output without keeping any names alive between projects.
export class Symbols {
    lists: Map<uint32, string>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    private offsets: Map<uint32, uint32>;

    constructor(tree: Tree) {
        this.lists = new Map<uint32, string>();
        this.offsets = new Map<uint32, uint32>();
        let next: uint32 = 0;
        this.slots = ["v0"];
        this.defaults = ["v0 = default!"];
        this.constants = new Map<uint32, string>();
        for (const item of tree.constants) this.constants.set(item.id, `C${item.id}.Storage`);
        for (const row of tree.methods) {
            if (row.sites.count !== 0) this.offsets.set(row.method, next);
            next += row.sites.count;
            while (this.slots.count < row.slots.count) {
                const name = `v${this.slots.count}`;
                this.slots.add(name);
                this.defaults.add(name + " = default!");
            }
        }
    }

    enter(this: mut<Symbols>, row: Routine): void {
        this.lists = new Map<uint32, string>();
        for (let i: uint32 = 0; i < row.slots.count; i += 1) {
            const form = row.slots[i].type.listForm;
            if (!form.isEmpty) this.lists.set(i, form);
        }
    }

    site(method: uint32, index: uint32 | null): string {
        if (index === null) return "";
        const offset = this.offsets.get(method);
        if (offset === null) throw new Error("Missing check site range");
        return `SiteBase + ${offset + index}U`;
    }
}

export function typeName(type: Type): string {
    const name = type.indirect ? "Owner" : type.keyword;
    return type.address ? `Loan<${name}>` : name;
}

// Uninitialized slots can cross labels. Keep their default initialization
// before control flow, and never mix ref bindings with value declarations.
export function localsByType(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    let declarations: string[][] = [];
    let positions = new Map<string, uint32>();
    for (let slot: uint32 = 0; slot < row.slots.count; slot += 1) {
        const variable: borrow<Variable> = row.slots[slot];
        if (row.omitted.has(slot) || row.atBinding.has(slot) || variable.captured || inputs.has(slot)) continue;
        const type = typeName(variable.type);
        if (variable.mode !== "") {
            const mode = variable.mode === "in " ? "ref readonly" : "ref";
            if (row.kept.has(slot)) lines.add(`        Loan<${type}> loan${slot} = default;`);
            lines.add(`        ${type} vacant${slot} = default!;`);
            lines.add(`        scoped ${mode} ${type} v${slot} = ref vacant${slot};`);
            continue;
        }
        if (row.kept.has(slot)) {
            cell(lines, slot, type, "default!");
            continue;
        }
        const binding = variable.type.view && !row.result.view && type.startsWith("global::System.") ? "scoped " + type : type;
        const index = positions.get(binding);
        const name: borrow<string> = symbols.defaults[slot];
        if (index === null) {
            positions.set(binding, declarations.count);
            declarations.add([name]);
        } else declarations[index].add(name);
    }
    for (const entry of positions) lines.add(`        ${entry.key} ${declarations[entry.value].join(", ")};`);
}

export function cell(lines: mut<string[]>, slot: uint32, type: string, initial: string): void {
    lines.add(`        var loan${slot} = new Loan<${type}>(new Cell<${type}>(${initial}));`);
    lines.add(`        ref ${type} v${slot} = ref loan${slot}.Value;`);
}
