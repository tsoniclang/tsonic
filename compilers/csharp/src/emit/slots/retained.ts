import type { Adapter } from "../../tree/binding.js";
import type { Program } from "@program/rows/program";
import type { Struct } from "../../tree/item.js";
import { recordCandidates, connectRecords, localRecords } from "./local-record.js";
import { Refusal } from "@program/targets/refusal";
import type { Publication } from "../../tree/publication.js";
import { Type } from "../../tree/type.js";
import { Graph } from "@base/order/graph";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Tree, Dispatch } from "../../tree/tree.js";
import type { Routine } from "../../tree/routine.js";
import {
    type Expression,
    type Operand,
    CollectionCall,
    Environment,
    Invoke,
    Reference,
    View,
    Widening,
} from "../../tree/expression.js";
import { Assign, Return, type Statement } from "../../tree/statement.js";

// These edges select storage, never permissions. The checked operations
// already identify every source and destination.
function key(id: uint32, slot: uint32 | null): string {
    return slot === null ? `D${id}` : `I${id}_${slot}`;
}

class Nodes {
    readonly products: Map<string, uint32>;
    readonly starts: uint32[];
    readonly inputs: Map<string, uint32[]>;
    readonly readLists: Map<uint32, string>;
    readonly aliases: Set<uint32>;
    readonly results: Map<string, uint32>;
    ranges: Graph;
    spans: Uint32Vector;
    edges: Graph;
    held: Uint32Vector;

    constructor(tree: Tree, names: Set<string>) {
        let starts: uint32[] = [];
        let inputs = new Map<string, uint32[]>();
        let results = new Map<string, uint32>();
        let reads = new Map<uint32, string>();
        let aliases = new Set<uint32>();
        let next: uint32 = 0;
        for (const row of tree.methods) {
            starts.push(next);
            let args: uint32[] = [];
            for (const slot of row.inputs) {
                const form = row.slots[slot].type.listForm;
                if (form === "read" || form === "slice") {
                    reads.set(next + slot, form);
                }
                if (row.slots[slot].mode !== "") {
                    aliases.insert(next + slot);
                }
                args.push(next + slot);
            }
            inputs.set(`F${row.method}`, move(args));
            next += row.slots.len();
            if (row.result.view || row.result.address) {
                results.set(`F${row.method}`, next);
                next += 1;
            }
        }
        for (const table of tree.dispatches) {
            let args: uint32[] = [];
            for (let i: uint32 = 0; i < table.inputs.len(); i += 1) {
                if (table.inputs[i].mode !== "") {
                    aliases.insert(next);
                }
                args.push(next);
                next += 1;
            }
            const name = key(table.id, table.slot);
            inputs.set(name, move(args));
            if (table.result.view || table.result.address) {
                results.set(name, next);
                next += 1;
            }
        }
        this.readLists = move(reads);
        this.aliases = move(aliases);
        this.starts = move(starts);
        this.inputs = move(inputs);
        this.results = move(results);
        this.ranges = new Graph(next);
        this.spans = zeros(next);
        this.edges = new Graph(next);
        this.products = connectRecords(tree, names, this.starts, this.edges);
        this.held = zeros(next);
    }

    // A range may flow through a return or several subranges before a wait.
    // Use the same edges in reverse to find which provider results need memory.
    providerRanges(this: mut<Nodes>, tree: mut<Tree>): void {
        let providers = new Map<uint32, uint32>();
        let addresses = new Set<uint32>();
        for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
            const row: borrow<Adapter> = tree.adapters[i];
            if (row.access === "raw" && (row.operation === "View" || row.operation === "Edit")) {
                providers.set(row.id, i);
            } else if (row.access === "runtime" && row.operation === "Pin") {
                addresses.insert(row.id);
            }
        }
        if (providers.len() === 0) {
            return;
        }
        const count = this.ranges.count();
        let reverse = new Graph(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            for (let edge = this.ranges.first(i); edge !== 0; edge = this.ranges.next(edge)) {
                reverse.connect(this.ranges.target(edge), i);
            }
        }
        let needs = zeros(count);
        let calls: uint32[] = [];
        let targets: uint32[] = [];
        for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
            const row: borrow<Routine> = tree.methods[i];
            const base = this.starts[i];
            for (let j: uint32 = 0; j < row.slots.len(); j += 1) {
                if (row.nativeSlots.contains(j) || row.slots[j].captured || this.held.at(base + j) !== 0) {
                    needs.replace(base + j, 1);
                }
            }
            for (const item of row.nodes) {
                if (!is<Assign>(item) || !is<Invoke>(item.value) || !item.value.native) {
                    continue;
                }
                const value: borrow<Invoke> = item.value;
                if (addresses.contains(value.method)) {
                    const arg: borrow<Operand> = value.arguments[0];
                    if (is<Reference>(arg) && !arg.constant) {
                        needs.replace(base + arg.slot, 1);
                    }
                }
                const index = providers.get(value.method);
                if (index !== null && item.target !== null && !item.target.constant) {
                    calls.push(index);
                    targets.push(base + item.target.slot);
                }
            }
        }
        reverse.spread(needs);
        for (let i: uint32 = 0; i < calls.len(); i += 1) {
            if (needs.at(targets[i]) !== 0) {
                tree.adapters[calls[i]].retainedRange = true;
            }
        }
        for (let i: uint32 = 0; i < calls.len(); i += 1) {
            if (!tree.adapters[calls[i]].retainedRange) {
                this.spans.replace(targets[i], 1);
            }
        }
    }

    join(this: mut<Nodes>, table: Dispatch): void {
        const formals = this.inputs.get(key(table.id, table.slot));
        if (formals === null) {
            throw new Error("Missing dispatch nodes");
        }
        const output = this.resultNode(key(table.id, table.slot));
        if (output !== null && table.result.address && (table.managed || table.adapters.len() !== 0)) {
            this.held.replace(output, 1);
        }
        for (const target of table.targets) {
            const actuals = this.inputs.get(`F${target}`);
            if (actuals === null) {
                throw new Error("Missing implementation nodes");
            }
            const result = this.resultNode(`F${target}`);
            if (result !== null && output !== null) {
                if (table.result.address) {
                    this.edges.connect(output, result);
                    this.edges.connect(result, output);
                } else {
                    this.ranges.connect(result, output);
                }
            }
            const offset: uint32 = table.slot === null ? 0 : 1;
            for (let i: uint32 = 0; i < formals.len(); i += 1) {
                if (table.inputs[i].type.view) {
                    this.ranges.connect(formals[i], actuals[i + offset]);
                    this.ranges.connect(actuals[i + offset], formals[i]);
                }
                this.edges.connect(formals[i], actuals[i + offset]);
                this.edges.connect(actuals[i + offset], formals[i]);
            }
        }
    }

    argument(this: mut<Nodes>, base: uint32, value: Operand, parameter: uint32 | null): void {
        if (!is<Reference>(value) || value.constant) {
            return;
        }
        if (value.lend || (value.arm !== null && !value.scalarArm)) {
            this.held.replace(base + value.slot, 1);
        }
        if (parameter !== null && this.aliases.contains(parameter)) {
            this.edges.connect(parameter, base + value.slot);
        }
    }

    call(this: mut<Nodes>, base: uint32, invoke: Invoke, target: Reference | null): void {
        const name = invoke.direct ? `F${invoke.method}` : key(invoke.method, invoke.slot);
        const result = this.resultNode(name);
        if (!invoke.native && result !== null && target !== null) {
            if (invoke.address) {
                if (target.address) {
                    this.held.replace(result, 1);
                } else {
                    this.edges.connect(base + target.slot, result);
                }
            } else {
                this.ranges.connect(result, base + target.slot);
            }
        }
        for (let i: uint32 = 0; i < invoke.arguments.len(); i += 1) {
            let parameter: uint32 | null = null;
            if (!invoke.native) {
                const args = this.inputs.get(name);
                if (args !== null) {
                    parameter = args[i];
                }
            }
            const value: borrow<Operand> = invoke.arguments[i];
            if (parameter !== null && is<Reference>(value) && !value.constant && value.fields.len() === 0) {
                this.ranges.connect(base + value.slot, parameter);
            }
            this.argument(base, value, parameter);
        }
    }

    private resultNode(name: string): uint32 | null {
        return this.results.get(name);
    }

    // A scoped local initialized from a vacant slot stays scoped through
    // later ref assignments. CLR ref returns can also carry the scope of
    // any byref argument, independently of the checked semantic origin.
    private scopedReturn(row: Routine, base: uint32): boolean {
        let limited = zeros(row.slots.len());
        let links = new Graph(row.slots.len());
        for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
            if (!row.slots[i].mode.isEmpty() && !row.atBinding.contains(i) && !this.aliases.contains(base + i)) {
                limited.replace(i, 1);
            }
        }
        for (const item of row.nodes) {
            if (!is<Assign>(item) || item.target === null || item.target.constant) {
                continue;
            }
            const target = item.target.slot;
            const value: borrow<Expression> = item.value;
            if (item.bind && is<Reference>(value) && !value.constant) {
                links.connect(value.slot, target);
            } else if (is<Invoke>(value) && value.address) {
                for (let i: uint32 = 0; i < value.arguments.len(); i += 1) {
                    const input: borrow<Operand> = value.arguments[i];
                    if (is<Reference>(input) && !input.constant && !value.modes[i].isEmpty()) {
                        links.connect(input.slot, target);
                    }
                }
            }
        }
        links.spread(limited);
        for (const item of row.nodes) {
            if (is<Return>(item) && item.slot !== null) {
                const id = item.slot;
                if (limited.at(id) !== 0 || (!row.atBinding.contains(id) && !this.aliases.contains(base + id))) {
                    return true;
                }
            }
        }
        return false;
    }

    record(this: mut<Nodes>, row: Routine, at: uint32): void {
        const base = this.starts[at];
        for (const input of row.inputs) {
            if (row.outcome !== null && !row.inlineBody && row.slots[input].mode !== "") {
                this.held.replace(base + input, 1);
            }
        }
        for (const slot of row.nativeSlots) {
            if (row.slots[slot].mode !== "") {
                this.held.replace(base + slot, 1);
            }
        }
        const output = this.resultNode(`F${row.method}`);
        if (output !== null && row.result.address && this.scopedReturn(row, base)) {
            this.held.replace(output, 1);
        }
        for (const item of row.nodes) {
            if (is<Return>(item) && item.slot !== null) {
                const value = base + item.slot;
                if (output !== null && row.result.address) {
                    this.edges.connect(output, value);
                } else if (output !== null) {
                    this.ranges.connect(value, output);
                } else if ((row.outcome ?? row.result).address) {
                    this.held.replace(value, 1);
                }
            }
            if (!is<Assign>(item)) {
                continue;
            }
            const target: borrow<Reference | null> = item.target;
            const value: borrow<Expression> = item.value;
            if (is<Environment>(value)) {
                if (value.stack) {
                    continue;
                }
                for (const cap of value.captures) {
                    if (cap.loan) {
                        this.held.replace(base + cap.source, 1);
                    }
                }
            } else if (is<View>(value) && !value.own && !value.type.view) {
                this.held.replace(base + value.source, 1);
            } else if (is<Invoke>(value)) {
                this.call(base, value, target);
            } else if (
                is<CollectionCall>(value) &&
                value.slot !== null &&
                target !== null &&
                row.slots[target.slot].type.view
            ) {
                if (!row.slots[value.slot].type.inlineStorage.isEmpty()) {
                    this.spans.replace(base + target.slot, 1);
                }
                this.ranges.connect(base + value.slot, base + target.slot);
            } else if (is<Reference>(value) && !value.constant) {
                this.argument(base, value, null);
                if (target !== null && value.fields.len() === 0 && row.slots[target.slot].type.view) {
                    this.ranges.connect(base + value.slot, base + target.slot);
                }
                if (target !== null && target.address) {
                    if (!target.constant && this.products.containsKey(row.slots[target.slot].type.keyword)) {
                        this.edges.connect(base + target.slot, base + value.slot);
                    } else {
                        this.held.replace(base + value.slot, 1);
                    }
                }
                if (target !== null && item.bind) {
                    this.edges.connect(base + target.slot, base + value.slot);
                }
            } else if (is<Widening>(value)) {
                this.argument(base, value.source, null);
            }
        }
    }

    exportInputs(this: mut<Nodes>, rows: mut<Publication[]>): void {
        for (let i: uint32 = 0; i < rows.len(); i += 1) {
            let row: mut<Publication> = rows[i];
            const args = this.inputs.get(`F${row.id}`);
            if (args === null) {
                throw new Error("Missing public method");
            }
            for (let j: uint32 = 0; j < row.inputs.len(); j += 1) {
                const node = args[j];
                if (row.inputs[j].mode === "span") {
                    this.spans.replace(node, 1);
                }
                if (this.aliases.contains(node) && this.held.at(node) !== 0) {
                    row.inputs[j].kept = true;
                }
            }
        }
        this.ranges.spread(this.spans);
    }

    result(name: string, type: Type): Type {
        const node = this.resultNode(name);
        if (node === null) {
            return type;
        }
        if (type.address && this.held.at(node) !== 0) {
            let kept = type;
            kept.refReturn = "";
            return kept;
        }
        return type.view && this.spans.at(node) !== 0 ? stackView(type) : type;
    }

    install(row: mut<Routine>, at: uint32): Refusal | null {
        const base = this.starts[at];
        if (row.result.view || row.result.address) {
            row.result = this.result(`F${row.method}`, row.result);
        }
        for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
            if (row.slots[i].type.view && this.spans.at(base + i) !== 0) {
                if (row.nativeSlots.contains(i) || row.slots[i].captured || this.held.at(base + i) !== 0) {
                    return new Refusal(
                        "CSHARP_EXPORT",
                        "A caller's span would enter managed storage. Supply a managed backing for this slice.",
                        null,
                    );
                }
                const view = stackView(row.slots[i].type);
                row.slots[i].type = view;
            }
            if (this.held.at(base + i) === 0) {
                continue;
            }
            row.kept.insert(i);
        }
        for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
            let item: mut<Statement> = row.nodes[i];
            if (!is<Assign>(item)) {
                continue;
            }
            if (is<CollectionCall>(item.value)) {
                const slot = item.value.slot;
                const target: borrow<Reference | null> = item.target;
                if (slot !== null && row.slots[slot].type.listForm === "array") {
                    item.value.view = row.slots[slot].type.viewItem;
                } else if (
                    slot !== null &&
                    target !== null &&
                    !row.slots[slot].type.inlineStorage.isEmpty() &&
                    row.slots[target.slot].type.view
                ) {
                    item.value.view = row.slots[target.slot].type.writableView ? "Part" : "ReadPart";
                }
                continue;
            }
            if (!is<Invoke>(item.value) || item.value.native) {
                continue;
            }
            let invoke: mut<Invoke> = item.value;
            const name = invoke.direct ? `F${invoke.method}` : key(invoke.method, invoke.slot);
            const output = this.resultNode(name);
            if (invoke.address && output !== null && this.held.at(output) === 0) {
                invoke.address = false;
            }
            const args = this.inputs.get(name);
            if (args === null) {
                continue;
            }
            for (let n: uint32 = 0; n < args.len(); n += 1) {
                const read = this.readLists.get(args[n]);
                if (read !== null) {
                    const arg: borrow<Operand> = invoke.arguments[n];
                    const form =
                        is<Reference>(arg) && !arg.constant && arg.fields.len() === 0
                            ? row.slots[arg.slot].type.listForm
                            : "";
                    invoke.modes[n] = form.isEmpty()
                        ? "readList"
                        : read === "slice" && form === "array"
                          ? "arraySlice"
                          : "";
                } else if (this.held.at(args[n]) !== 0 && this.aliases.contains(args[n])) {
                    invoke.modes[n] = "loan";
                }
            }
        }
        return null;
    }
}

function stackView(type: Type): Type {
    const kind = type.writableView ? "Span" : "ReadOnlySpan";
    let result = new Type(`global::System.${kind}<${type.viewItem}>`);
    result.include(type);
    result.view = true;
    result.viewItem = type.viewItem;
    result.writableView = type.writableView;
    return result;
}

export function retained(
    program: Program,
    tree: mut<Tree>,
    types: mut<Struct[]>,
    exports: mut<Publication[]>,
): Refusal | null {
    const names = recordCandidates(program, tree, types);
    let nodes = new Nodes(tree, names);
    for (const table of tree.dispatches) {
        nodes.join(table);
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        nodes.record(tree.methods[i], i);
    }
    nodes.edges.spread(nodes.held);
    localRecords(tree, types, nodes.products, nodes.held);
    nodes.providerRanges(tree);
    nodes.exportInputs(exports);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const issue = nodes.install(tree.methods[i], i);
        if (issue !== null) {
            return issue;
        }
    }
    for (let i: uint32 = 0; i < tree.dispatches.len(); i += 1) {
        let table: mut<Dispatch> = tree.dispatches[i];
        const inputs = nodes.inputs.get(key(table.id, table.slot));
        if (inputs === null) {
            throw new Error("Missing dispatch arguments");
        }
        for (let j: uint32 = 0; j < inputs.len(); j += 1) {
            if (nodes.held.at(inputs[j]) !== 0) {
                table.kept.insert(j);
            }
        }
        for (let j: uint32 = 0; j < inputs.len(); j += 1) {
            if (table.inputs[j].type.view && nodes.spans.at(inputs[j]) !== 0) {
                const view = stackView(table.inputs[j].type);
                table.inputs[j].type = view;
            }
        }
        if (table.result.view || table.result.address) {
            table.result = nodes.result(key(table.id, table.slot), table.result);
        }
        if (table.slot === null) {
            continue;
        }
        for (const target of table.targets) {
            const args = nodes.inputs.get(`F${target}`);
            if (args !== null && nodes.held.at(args[0]) !== 0) {
                table.receiversKept.insert(target);
            }
        }
    }
    return null;
}
