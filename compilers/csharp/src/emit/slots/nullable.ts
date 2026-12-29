import { Graph } from "@base/order/graph";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { optionalPayload } from "@program/types/type-contents";
import type { TypeId } from "@types/rows/type-rows";
import { armType } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import {
    ArmTest,
    Aggregate,
    DefaultValue,
    Invoke,
    Reference,
    type Expression,
    type Operand,
    type Member,
} from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { Assign, If, Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { producedSlot, uses } from "./places.js";

export function optionalName(shapes: Shapes, type: TypeId): string {
    const payload = optionalPayload(shapes.program, type);
    if (payload === null) {
        return "";
    }
    const arm = armType(shapes, payload);
    return arm.scalar && !arm.storage() ? arm.keyword + "?" : "";
}

function whole(value: Expression): boolean {
    return (
        is<Reference>(value) &&
        !value.constant &&
        value.fields.len() === 0 &&
        !value.address &&
        !value.retain &&
        !value.take &&
        value.arm === null &&
        value.materialize === null
    );
}

function payload(value: Reference): boolean {
    if (value.take || value.retain || value.address || value.lend || value.arm !== null || value.materialize !== null) {
        return false;
    }
    const fields: borrow<Member[]> = value.fields;
    if (fields.len() === 2) {
        return fields[0].name === "Data" && fields[1].name === "a";
    }
    return fields.len() === 1 && fields[0].name === "payload" && fields[0].armType !== null && fields[0].armType.scalar;
}

// A borrowed scalar read loses its location only if every use is a
// value use. Join representations in both directions at calls and copies.
// A routine result has its own position after its slots.
class Choices {
    readonly starts: uint32[];
    readonly inputs: Map<uint32, uint32[]>;
    readonly outputs: Map<uint32, uint32>;
    names: Map<uint32, string>;
    rejected: Uint32Vector;
    edges: Graph;

    constructor(tree: Tree, separate: Set<uint32>) {
        let starts: uint32[] = [];
        let inputs = new Map<uint32, uint32[]>();
        let outputs = new Map<uint32, uint32>();
        let names = new Map<uint32, string>();
        let next: uint32 = 0;
        for (const row of tree.methods) {
            starts.push(next);
            const privateBody =
                !separate.contains(row.method) &&
                row.captures.len() === 0 &&
                row.outcome === null &&
                row.symbol === null &&
                row.attributes.len() === 0;
            let args: uint32[] = [];
            let external = new Set<uint32>();
            for (const id of row.inputs) {
                args.push(next + id);
                if (!privateBody) {
                    external.insert(id);
                }
            }
            inputs.set(row.method, move(args));
            for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
                const local = row.slots[i];
                if (
                    local.optional.isEmpty() ||
                    local.captured ||
                    external.contains(i) ||
                    row.lent.contains(i) ||
                    row.kept.contains(i) ||
                    (row.nativeSlots.contains(i) &&
                        (row.outcome === null || local.mode !== "" || row.atBinding.contains(i)))
                ) {
                    continue;
                }
                names.set(next + i, local.optional);
            }
            next += row.slots.len();
            if (privateBody && row.result.union && !row.result.storage() && !row.result.address) {
                for (const item of row.nodes) {
                    if (!is<Return>(item) || item.slot === null) {
                        continue;
                    }
                    const name = row.slots[item.slot].optional;
                    if (!name.isEmpty()) {
                        names.set(next, name);
                    }
                }
            }
            outputs.set(row.method, next);
            next += 1;
        }
        this.starts = move(starts);
        this.inputs = move(inputs);
        this.outputs = move(outputs);
        this.names = move(names);
        this.rejected = zeros(next);
        this.edges = new Graph(next);
    }

    private join(this: mut<Choices>, left: uint32, right: uint32): void {
        const name = this.names.get(left);
        const other = this.names.get(right);
        if (name === null || other === null || name !== other) {
            this.rejected.replace(left, 1);
            this.rejected.replace(right, 1);
        } else {
            this.edges.connect(left, right);
            this.edges.connect(right, left);
        }
    }

    private input(method: uint32, i: uint32): uint32 {
        const args: borrow<uint32[] | null> = this.inputs.get(method);
        if (args === null || i >= args.len()) {
            throw new Error("Missing direct parameter");
        }
        return args[i];
    }

    private call(
        this: mut<Choices>,
        base: uint32,
        value: Invoke,
        target: Reference | null,
        allow: mut<Set<uint32>>,
    ): void {
        if (value.native || !value.direct || value.slot !== null) {
            return;
        }
        const result = this.outputs.get(value.method);
        if (result === null) {
            return;
        }
        if (target !== null && whole(target)) {
            allow.insert(target.slot);
            this.join(base + target.slot, result);
        } else if (target !== null) {
            this.rejected.replace(result, 1);
        }
        for (let i: uint32 = 0; i < value.arguments.len(); i += 1) {
            const parameter = this.input(value.method, i);
            const arg: borrow<Operand> = value.arguments[i];
            if (is<Reference>(arg) && whole(arg) && value.modes[i].isEmpty()) {
                allow.insert(arg.slot);
                this.join(base + arg.slot, parameter);
            } else {
                this.rejected.replace(parameter, 1);
            }
        }
    }

    private assignment(this: mut<Choices>, base: uint32, item: Assign, allow: mut<Set<uint32>>): void {
        const value: borrow<Expression> = item.value;
        const target: borrow<Reference | null> = item.target;
        if (is<Invoke>(value)) {
            this.call(base, value, target, allow);
            if (item.bind || item.install) {
                if (target !== null && !target.constant) {
                    this.rejected.replace(base + target.slot, 1);
                }
            }
            return;
        }
        if (item.bind || item.install || target === null || !whole(target)) {
            return;
        }
        if (is<DefaultValue>(value) || (is<Aggregate>(value) && value.armIndex !== null)) {
            allow.insert(target.slot);
        } else if (is<Reference>(value) && !value.constant) {
            if (whole(value)) {
                allow.insert(value.slot);
                allow.insert(target.slot);
                this.join(base + target.slot, base + value.slot);
            } else if (payload(value)) {
                allow.insert(value.slot);
            }
        } else if (is<ArmTest>(value)) {
            condition(value, allow);
        }
    }

    observe(this: mut<Choices>, row: Routine, base: uint32): void {
        for (const item of row.nodes) {
            let allow = new Set<uint32>();
            if (is<Assign>(item)) {
                this.assignment(base, item, allow);
            } else if (is<If>(item) && is<ArmTest>(item.test)) {
                condition(item.test, allow);
            } else if (is<Return>(item) && item.slot !== null) {
                allow.insert(item.slot);
                this.join(base + item.slot, base + row.slots.len());
            } else {
                const output = producedSlot(item);
                if (output !== null) {
                    this.rejected.replace(base + output, 1);
                }
            }
            let touched = new Map<uint32, uint32>();
            uses(touched, 0, item);
            for (const slot of touched) {
                if (!allow.contains(slot.key)) {
                    this.rejected.replace(base + slot.key, 1);
                }
            }
        }
    }

    apply(row: mut<Routine>, base: uint32): void {
        for (let i: uint32 = 0; i <= row.slots.len(); i += 1) {
            const name = this.names.get(base + i);
            if (name === null || this.rejected.at(base + i) !== 0) {
                if (i < row.slots.len()) {
                    row.slots[i].optional = "";
                }
                continue;
            }
            if (i === row.slots.len()) {
                row.result = new Type(name);
            } else {
                row.slots[i].type = new Type(name);
            }
        }
        for (let i: uint32 = 0; i < row.nodes.len(); i += 1) {
            let item: mut<Statement> = row.nodes[i];
            if (!is<Assign>(item)) {
                continue;
            }
            if (is<Reference>(item.value) && !item.value.constant && !row.slots[item.value.slot].optional.isEmpty()) {
                item.value.lend = false;
            }
            if (!is<Invoke>(item.value)) {
                continue;
            }
            for (let j: uint32 = 0; j < item.value.arguments.len(); j += 1) {
                let arg: mut<Operand> = item.value.arguments[j];
                if (is<Reference>(arg) && !arg.constant && !row.slots[arg.slot].optional.isEmpty()) {
                    arg.lend = false;
                }
            }
        }
    }
}

function condition(test: ArmTest, allow: mut<Set<uint32>>): void {
    const source: borrow<Operand> = test.source;
    if (test.tags.len() === 1 && is<Reference>(source) && whole(source)) {
        allow.insert(source.slot);
    }
}

export function selectNullable(tree: mut<Tree>, separate: Set<uint32>): void {
    let choices = new Choices(tree, separate);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const base = choices.starts[i];
        choices.observe(tree.methods[i], base);
    }
    choices.edges.spread(choices.rejected);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        choices.apply(tree.methods[i], choices.starts[i]);
    }
}
