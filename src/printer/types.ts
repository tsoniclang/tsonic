import type { Type } from "../tree/type.js";
import type { Tree } from "../tree/tree.js";
import type { Routine, Variable } from "../tree/routine.js";

// Slot numbers restart at zero in every routine. Share their spellings
// across this output without keeping any names alive between projects.
export class Symbols {
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    private offsets: Map<uint32, uint32>;
    readonly reader: boolean;

    constructor(tree: Tree, reader: boolean) {
        this.reader = reader;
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

    site(method: uint32, index: uint32 | null): string {
        if (index === null) return "";
        const offset = this.offsets.get(method);
        if (offset === null) throw new Error("Missing check site range");
        const number = `${offset + index}U`;
        return this.reader ? "PatternReader.M0.SiteCount + " + number : number;
    }
}

export function typeName(type: Type): string {
    const name = type.indirect ? "Owner" : type.keyword;
    return type.address ? `Address<${name}>` : name;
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
            lines.add("        // Binding crosses a block boundary. Every read follows a verified assignment.");
            lines.add(`        scoped ${mode} ${type} v${slot} = ref global::System.Runtime.CompilerServices.Unsafe.NullRef<${type}>();`);
            continue;
        }
        const index = positions.get(type);
        const name: borrow<string> = symbols.defaults[slot];
        if (index === null) {
            positions.set(type, declarations.count);
            declarations.add([name]);
        } else declarations[index].add(name);
    }
    for (const entry of positions) lines.add(`        ${entry.key} ${declarations[entry.value].join(", ")};`);
}
