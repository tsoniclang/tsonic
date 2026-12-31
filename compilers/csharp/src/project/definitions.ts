import type { ShapeTable } from "../layout/size.js";
import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Definitions } from "@program/targets/definitions";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { scalarName } from "../layout/shape.js";
import { Invoke, type Expression } from "../tree/expression.js";
import { distinct } from "../tree/item.js";
import { Direct, type Routine } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";

class Parameters {
    owner: uint32;
    names: string[];
    actuals: string[];
    slots: Map<uint32, string>;
    result: string;

    constructor(owner: uint32) {
        this.owner = owner;
        this.names = [];
        this.actuals = [];
        this.slots = new Map<uint32, string>();
        this.result = "";
    }

    // An empty answer is a fixed type. An unknown open shape forces a split.
    parameter(program: Program, open: TypeId | null): string | null {
        if (open === null || !program.types.open(open)) {
            return "";
        }
        const shape = program.types.at(open).shape;
        if (
            !is<Variable>(shape) ||
            shape.asked ||
            shape.declaration.position !== this.owner ||
            shape.position >= this.names.len()
        ) {
            return null;
        }
        return this.names[shape.position];
    }

    arguments(program: Program, types: uint32[]): string | null {
        let parts: string[] = [];
        for (let i: uint32 = 0; i < types.len(); i += 1) {
            const type = new Id<TypeRow>(types[i]);
            const name = this.parameter(program, type);
            if (name === null) {
                return null;
            }
            if (name.isEmpty()) {
                const fixed = scalarName(program.types.kind(type));
                if (fixed === null) {
                    return null;
                }
                parts.push(fixed);
            } else {
                parts.push(name);
            }
        }
        return "<" + parts.join(", ") + ">";
    }
}

function parameters(program: Program, selected: Selection, definitions: Definitions, row: Routine): Parameters | null {
    const id = new Id<InstanceKey>(row.method);
    if (
        row.receiver !== null ||
        !is<Direct>(row.execution) ||
        row.lexical ||
        row.captures.len() !== 0 ||
        row.symbol !== null ||
        row.attributes.len() !== 0 ||
        row.authored.isEmpty()
    ) {
        return null;
    }
    const body = selected.body(row.method, new Host());
    const count = rowCount(body.definition.actuals);
    if (body.definition.owner !== null || count === 0) {
        return null;
    }
    let owner: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const declared = definitions.binding(id, new BindingRef(body.owner, i));
        if (declared !== null) {
            const variable = program.types.at(declared).shape;
            if (is<Variable>(variable) && !variable.asked) {
                owner = variable.declaration.position;
                break;
            }
        }
    }
    if (owner === null) {
        return null;
    }
    let plan = new Parameters(owner);
    let taken = new Set<string>();
    for (const name of row.taken) {
        taken.insert(name);
    }
    taken.insert(row.authored);
    for (let i: uint32 = 0; i < count; i += 1) {
        const arg = rowAt(body.definition.actuals, i);
        const name = scalarName(program.types.kind(arg));
        if (name === null) {
            return null;
        }
        plan.actuals.push(name);
        plan.names.push(distinct(count === 1 ? "T" : `T${i + 1}`, taken));
    }
    const result = plan.parameter(program, definitions.result(id));
    if (result === null || (!result.isEmpty() && !row.result.scalar)) {
        return null;
    }
    plan.result = result;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const ref = new BindingRef(body.owner, i);
        const name = plan.parameter(program, definitions.binding(id, ref));
        if (name === null) {
            return null;
        }
        if (!name.isEmpty()) {
            const variable = row.variables[i];
            if (!variable.type.scalar || variable.type.address || !variable.backing.isEmpty()) {
                return null;
            }
            plan.slots.set(i, name);
        }
    }
    for (const item of row.expressions) {
        if (
            is<Invoke>(item) &&
            item.openArguments.len() !== 0 &&
            plan.arguments(program, item.openArguments) === null
        ) {
            return null;
        }
    }
    return move(plan);
}

function setArguments(item: mut<Expression>, text: string): void {
    if (is<Invoke>(item)) {
        item.typeArguments = text;
    }
}

function applications(program: Program, plans: Map<uint32, Parameters>, row: mut<Routine>): void {
    const member: borrow<Parameters | null> = plans.get(row.method);
    for (let i: uint32 = 0; i < row.expressions.len(); i += 1) {
        const item: borrow<Expression> = row.expressions[i];
        if (!is<Invoke>(item) || !item.direct || item.native || item.lexical || item.slot !== null) {
            continue;
        }
        const target: borrow<Parameters | null> = plans.get(item.method);
        if (target === null) {
            continue;
        }
        let text = "<" + target.actuals.join(", ") + ">";
        if (item.openArguments.len() !== 0 && member !== null) {
            text = member.arguments(program, item.openArguments) ?? text;
        }
        setArguments(row.expressions[i], text);
    }
}

function constructorInputs(program: Program, selected: Selection, table: ShapeTable, row: mut<Routine>): void {
    const body = selected.body(row.method, new Host());
    const owner = body.definition.owner;
    if (owner === null) {
        return;
    }
    const product = table.products.get(owner.position);
    if (product === null) {
        return;
    }
    row.constructorName = product.stem;
    const id = new Id<InstanceKey>(row.method);
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const ref = new BindingRef(body.owner, i);
        if (!body.binding(ref).type.same(owner)) {
            const open = table.definitions.binding(id, ref);
            row.variables[i].type.parameter = product.parameter(program, open) ?? "";
        }
    }
}

export function specialize(program: Program, selected: Selection, table: ShapeTable, tree: mut<Tree>): void {
    const definitions: borrow<Definitions> = table.definitions;
    let fields = zeros(program.types.count());
    let routines = zeros(program.instances());
    for (let i: uint32 = 0; i < fields.count(); i += 1) {
        const product = table.products.get(i);
        fields.replace(i, product === null ? i : product.primary);
    }
    let candidates = new Set<uint32>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (tree.methods[i].constructs && tree.methods[i].method < program.instances()) {
            constructorInputs(program, selected, table, tree.methods[i]);
        }
        const row: borrow<Routine> = tree.methods[i];
        if (row.method < program.instances() && row.constructorName.isEmpty()) {
            const primary = definitions.groups.routine(new Id<InstanceKey>(row.method)).position;
            if (primary !== row.method) {
                candidates.insert(primary);
            }
        }
    }
    if (candidates.len() === 0) {
        return;
    }
    let plans = new Map<uint32, Parameters>();
    for (const row of tree.methods) {
        const number = row.method;
        if (
            number >= program.instances() ||
            !candidates.contains(definitions.groups.routine(new Id<InstanceKey>(number)).position)
        ) {
            continue;
        }
        let plan = parameters(program, selected, definitions, row);
        if (plan === null) {
            routines.replace(number, number + 1);
        } else {
            plans.set(number, move(plan));
        }
    }
    const refined = definitions.refine(fields, routines);
    let shared = new Set<uint32>();
    for (const plan of plans) {
        const primary = refined.routine(new Id<InstanceKey>(plan.key)).position;
        if (primary !== plan.key) {
            shared.insert(primary);
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const number = tree.methods[i].method;
        if (!plans.containsKey(number)) {
            continue;
        }
        const primary = refined.routine(new Id<InstanceKey>(number)).position;
        if (!shared.contains(primary)) {
            plans.remove(number);
            continue;
        }
        tree.methods[i].representative = primary;
        if (number === primary) {
            const plan: borrow<Parameters> = plans[number];
            tree.methods[i].parameters = "<" + plan.names.join(", ") + ">";
            tree.methods[i].result.parameter = plan.result;
            for (const slot of plan.slots) {
                tree.methods[i].variables[slot.key].type.parameter = slot.value;
            }
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        applications(program, plans, tree.methods[i]);
    }
}
