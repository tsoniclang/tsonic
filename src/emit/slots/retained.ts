import { Graph } from "@base/order/graph";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Tree, Dispatch } from "../../tree/tree.js";
import type { Routine } from "../../tree/routine.js";
import { type Expression, type Operand, Environment, Invoke, Reference, View, Widening } from "../../tree/expression.js";
import { Assign, Return, type Statement } from "../../tree/statement.js";

// These edges select storage, never permissions. The checked operations
// already identify every source and destination.
function key(id: uint32, slot: uint32 | null): string {
    return slot === null ? `D${id}` : `I${id}_${slot}`;
}

class Nodes {
    readonly starts: uint32[];
    readonly inputs: Map<string, uint32[]>;
    readonly aliases: Set<uint32>;
    edges: Graph;
    held: Uint32Vector;

    constructor(tree: Tree) {
        let starts: uint32[] = [];
        let inputs = new Map<string, uint32[]>();
        let aliases = new Set<uint32>();
        let next: uint32 = 0;
        for (const row of tree.methods) {
            starts.add(next);
            let args: uint32[] = [];
            for (const slot of row.inputs) {
                if (row.slots[slot].mode !== "") aliases.add(next + slot);
                args.add(next + slot);
            }
            inputs.set(`F${row.method}`, move(args));
            next += row.slots.count;
        }
        for (const table of tree.dispatches) {
            let args: uint32[] = [];
            for (let i: uint32 = 0; i < table.inputs.count; i += 1) {
                if (table.inputs[i].mode !== "") aliases.add(next);
                args.add(next);
                next += 1;
            }
            inputs.set(key(table.id, table.slot), move(args));
        }
        this.aliases = move(aliases);
        this.starts = move(starts);
        this.inputs = move(inputs);
        this.edges = new Graph(next);
        this.held = zeros(next);
    }

    join(this: mut<Nodes>, table: Dispatch): void {
        const formals = this.inputs.get(key(table.id, table.slot));
        if (formals === null) throw new Error("Missing dispatch nodes");
        for (const target of table.targets) {
            const actuals = this.inputs.get(`F${target}`);
            if (actuals === null) throw new Error("Missing implementation nodes");
            const offset: uint32 = table.slot === null ? 0 : 1;
            for (let i: uint32 = 0; i < formals.count; i += 1) {
                this.edges.connect(formals[i], actuals[i + offset]);
                this.edges.connect(actuals[i + offset], formals[i]);
            }
        }
    }

    argument(this: mut<Nodes>, base: uint32, value: Operand, parameter: uint32 | null): void {
        if (!is<Reference>(value) || value.constant) return;
        if (value.lend || (value.arm !== null && !value.scalarArm)) this.held.replace(base + value.slot, 1);
        if (parameter !== null && this.aliases.has(parameter)) this.edges.connect(parameter, base + value.slot);
    }

    call(this: mut<Nodes>, base: uint32, invoke: Invoke): void {
        const name = invoke.direct ? `F${invoke.method}` : key(invoke.method, invoke.slot);
        for (let i: uint32 = 0; i < invoke.arguments.count; i += 1) {
            let parameter: uint32 | null = null;
            if (!invoke.native) {
                const args = this.inputs.get(name);
                if (args !== null) parameter = args[i];
            }
            this.argument(base, invoke.arguments[i], parameter);
        }
    }

    record(this: mut<Nodes>, row: Routine, at: uint32): void {
        const base = this.starts[at];
        for (const input of row.inputs) {
            if (row.outcome !== null && row.immediate === null && row.slots[input].mode !== "") this.held.replace(base + input, 1);
        }
        for (const slot of row.nativeSlots) if (row.slots[slot].mode !== "") this.held.replace(base + slot, 1);
        for (const item of row.statements) {
            if (is<Return>(item) && (row.outcome ?? row.result).address && item.slot !== null) this.held.replace(base + item.slot, 1);
            if (!is<Assign>(item)) continue;
            const target: borrow<Reference | null> = item.target;
            const value: borrow<Expression> = item.value;
            if (is<Environment>(value)) {
                for (const cap of value.captures) if (cap.loan) this.held.replace(base + cap.source, 1);
            } else if (is<View>(value) && !value.own && !value.type.view) this.held.replace(base + value.source, 1);
            else if (is<Invoke>(value)) this.call(base, value);
            else if (is<Reference>(value) && !value.constant) {
                this.argument(base, value, null);
                if (target !== null && target.address) this.held.replace(base + value.slot, 1);
                if (target !== null && item.bind) this.edges.connect(base + target.slot, base + value.slot);
            } else if (is<Widening>(value)) this.argument(base, value.source, null);
        }
    }

    install(row: mut<Routine>, at: uint32): void {
        const base = this.starts[at];
        for (let i: uint32 = 0; i < row.slots.count; i += 1) {
            if (this.held.at(base + i) === 0) continue;
            row.kept.add(i);
            if (row.directPlaces.has(i)) {
                row.directPlaces.remove(i);
                row.omitted.remove(i);
                row.atBinding.add(i);
            }
        }
        for (let i: uint32 = 0; i < row.statements.count; i += 1) {
            let item: mut<Statement> = row.statements[i];
            if (!is<Assign>(item) || !is<Invoke>(item.value) || item.value.native) continue;
            let invoke: mut<Invoke> = item.value;
            const args = this.inputs.get(invoke.direct ? `F${invoke.method}` : key(invoke.method, invoke.slot));
            if (args === null) continue;
            for (let n: uint32 = 0; n < args.count; n += 1) {
                if (this.held.at(args[n]) !== 0 && this.aliases.has(args[n])) invoke.modes[n] = "loan";
            }
        }
    }
}

export function retained(tree: mut<Tree>): void {
    let nodes = new Nodes(tree);
    for (const table of tree.dispatches) nodes.join(table);
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) nodes.record(tree.methods[i], i);
    nodes.edges.spread(nodes.held);
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) nodes.install(tree.methods[i], i);
    for (let i: uint32 = 0; i < tree.dispatches.count; i += 1) {
        let table: mut<Dispatch> = tree.dispatches[i];
        const inputs = nodes.inputs.get(key(table.id, table.slot));
        if (inputs === null) throw new Error("Missing dispatch arguments");
        for (let j: uint32 = 0; j < inputs.count; j += 1) if (nodes.held.at(inputs[j]) !== 0) table.kept.add(j);
        if (table.slot === null) continue;
        for (const target of table.targets) {
            const args = nodes.inputs.get(`F${target}`);
            if (args !== null && nodes.held.at(args[0]) !== 0) table.receiversKept.add(target);
        }
    }
}
