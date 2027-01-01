import { scalarName } from "../layout/class.js";
import type { Product } from "../layout/products.js";
import { applicationOf, container, containerName } from "../layout/application.js";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { ShapeTable } from "../layout/size.js";
import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import { kindList, kindRecord } from "@types/domains/domains";
import { InterfaceType, ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { copiedInput, retainedLoan } from "../layout/loan.js";
import { plainType } from "../layout/shape.js";
import { Aggregate, Invoke, MachineUnit, Syntax, type Expression } from "../tree/expression.js";
import { distinct } from "../tree/item.js";
import { Direct, receiverLoan, nativeSignature, type Routine } from "../tree/routine.js";
import { className, title } from "../layout/platform.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { Contract, type Tree } from "../tree/tree.js";

class Criterion implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly contract: uint32;
    readonly name: string;
    readonly exact: boolean;
    constructor(position: uint32, contract: uint32, name: string, exact: boolean) {
        this.position = position;
        this.contract = contract;
        this.name = name;
        this.exact = exact;
    }
}

class Parameters {
    bounds: Criterion[];
    qualifiers: Map<uint32, string>;
    owner: uint32;
    fixed: Set<uint32>;
    names: string[];
    actuals: string[];
    releases: string[];
    slots: Map<uint32, string>;
    reads: Set<uint32>;
    result: string;
    products: Map<uint32, string>;
    policies: Map<uint32, string>;
    expressions: Map<uint32, string>;
    transfer: string;

    constructor(owner: uint32) {
        this.owner = owner;
        this.bounds = [];
        this.qualifiers = new Map<uint32, string>();
        this.fixed = new Set<uint32>();
        this.names = [];
        this.actuals = [];
        this.releases = [];
        this.slots = new Map<uint32, string>();
        this.reads = new Set<uint32>();
        this.result = "";
        this.products = new Map<uint32, string>();
        this.policies = new Map<uint32, string>();
        this.expressions = new Map<uint32, string>();
        this.transfer = "";
    }

    // Each argument of an applied product is traced to a declaration
    // position. The closed application supplies the actual storage policy.
    collect(this: mut<Parameters>, program: Program, table: ShapeTable, open: TypeId | null, closed: TypeId): boolean {
        if (open === null || !program.types.open(open)) {
            return true;
        }
        const around = container(program, open);
        if (around !== null) {
            const inside = container(program, closed);
            return inside !== null && this.collect(program, table, around.element, inside.element);
        }
        const source = applicationOf(program, table.definitions, open);
        if (source === null) {
            return true;
        }
        const product = table.products.get(closed.position);
        if (product === null || source.declaration !== product.owner || source.actuals.len() !== product.names.len()) {
            return false;
        }
        let parts: string[] = [];
        for (let i: uint32 = 0; i < product.names.len(); i += 1) {
            if (product.fixed.contains(i)) {
                continue;
            }
            const arg = source.actuals[i];
            const shape = program.types.at(arg).shape;
            if (is<Variable>(shape)) {
                if (shape.asked || shape.declaration.position !== this.owner || shape.position >= this.names.len()) {
                    return false;
                }
                this.actuals[shape.position] = product.actuals[i];
                if (this.fixed.contains(shape.position)) {
                    this.names[shape.position] = product.actuals[i];
                }
                parts.push(this.names[shape.position]);
            } else {
                if (!this.collect(program, table, arg, product.sources[i])) {
                    return false;
                }
                const name = this.parameter(program, arg);
                if (name === null) {
                    return false;
                }
                parts.push(name.isEmpty() ? product.actuals[i] : name);
            }
        }
        let at = product.names.len();
        for (const slot of product.policies) {
            if (product.fixed.contains(slot)) {
                at += 1;
                continue;
            }
            const arg = source.actuals[slot];
            const shape = program.types.at(arg).shape;
            if (!program.types.open(arg)) {
                parts.push(product.actuals[at]);
            } else if (is<Variable>(shape)) {
                this.policies.set(shape.position, product.actuals[at]);
                parts.push(this.policy(shape.position));
            } else {
                return false;
            }
            at += 1;
        }
        this.products.set(open.position, product.stem + "<" + parts.join(", ") + ">");
        return true;
    }

    private policy(position: uint32): string {
        return this.fixed.contains(position) ? this.policies[position] : this.names[position] + "Items";
    }

    constraints(): string {
        let where = "";
        for (let i: uint32 = 0; i < this.names.len(); i += 1) {
            if (this.fixed.contains(i)) {
                continue;
            }
            let suffix = "";
            const name = this.names[i];
            for (const bound of this.bounds) {
                if (bound.position === i) {
                    suffix += ", " + bound.name + (bound.exact ? "<" + name + ">" : "");
                }
            }
            if (!suffix.isEmpty()) {
                where += ` where ${name} : struct` + suffix;
            }
            if (this.policies.containsKey(i)) {
                where += ` where ${name}Items : struct, Items<${name}>`;
            }
        }
        return where;
    }

    require(this: mut<Parameters>, item: Criterion): boolean {
        for (const known of this.bounds) {
            if (known.contract === item.contract && known.position === item.position) {
                return false;
            }
        }
        this.bounds.push(item);
        return true;
    }

    list(declaration: boolean): string {
        let names: string[] = [];
        for (let i: uint32 = 0; i < this.names.len(); i += 1) {
            if (!this.fixed.contains(i)) {
                names.push(declaration ? this.names[i] : this.actuals[i]);
            }
        }
        for (const slot of this.policies) {
            if (!this.fixed.contains(slot.key)) {
                names.push(declaration ? this.policy(slot.key) : slot.value);
            }
        }
        return names.len() === 0 ? "" : "<" + names.join(", ") + ">";
    }

    // An empty answer is a fixed type. An unknown open shape forces a split.
    parameter(program: Program, open: TypeId | null): string | null {
        if (open === null || !program.types.open(open)) {
            return "";
        }
        const around = container(program, open);
        if (around !== null) {
            return containerName(program, around, this.parameter(program, around.element));
        }
        const applied = this.products.get(open.position);
        if (applied !== null) {
            return applied;
        }
        if (program.types.kind(open).same(kindList)) {
            const element = program.types.argument(open, 0);
            const part = program.types.at(element).shape;
            if (
                !is<Variable>(part) ||
                part.asked ||
                part.declaration.position !== this.owner ||
                !this.policies.containsKey(part.position)
            ) {
                return null;
            }
            const name = this.names[part.position];
            return `ListBlock<${name}, ${this.policy(part.position)}>`;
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
        return this.fixed.contains(shape.position) ? "" : this.names[shape.position];
    }

    arguments(program: Program, types: uint32[], target: Parameters | null): string | null {
        let parts: string[] = [];
        for (let i: uint32 = 0; i < types.len(); i += 1) {
            if (target !== null && target.fixed.contains(i)) {
                continue;
            }
            const type = new Id<TypeRow>(types[i]);
            const name = this.parameter(program, type);
            if (name === null) {
                return null;
            }
            if (name.isEmpty()) {
                const source = program.types.at(type).shape;
                const fixed = is<Variable>(source)
                    ? this.actuals[source.position]
                    : scalarName(program.types.kind(type));
                if (fixed === null) {
                    return null;
                }
                parts.push(fixed);
            } else {
                parts.push(name);
            }
        }
        if (target !== null) {
            for (const slot of target.policies) {
                if (target.fixed.contains(slot.key)) {
                    continue;
                }
                if (slot.key >= types.len()) {
                    return null;
                }
                const arg = program.types.at(new Id<TypeRow>(types[slot.key])).shape;
                if (!is<Variable>(arg) || !this.policies.containsKey(arg.position)) {
                    return null;
                }
                parts.push(this.policy(arg.position));
            }
        }
        return parts.len() === 0 ? "" : "<" + parts.join(", ") + ">";
    }
}

function binderOwner(program: Program, type: TypeId | null): uint32 | null {
    if (type === null || !program.types.open(type)) {
        return null;
    }
    const shape = program.types.at(type).shape;
    if (is<Variable>(shape)) {
        return shape.asked ? null : shape.declaration.position;
    }
    const kind = program.types.kind(type);
    if (!is<ClassType>(shape) && !kind.same(kindList) && !kind.same(kindRecord)) {
        return null;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const owner = binderOwner(program, program.types.argument(type, i));
        if (owner !== null) {
            return owner;
        }
    }
    return null;
}

function argumentName(program: Program, table: ShapeTable, type: TypeId): string {
    const position = table.indices.at(type.position);
    if (position !== 0) {
        const value = table.aggregates[position - 1];
        return value.indirect || value.stackOnly || value.separate ? "" : value.keyword;
    }
    const plain = plainType(program.types.kind(type));
    return plain === null || plain.retained || plain.keyword === "void" ? "" : plain.keyword;
}

function expressionLayouts(program: Program, table: ShapeTable, row: Routine, plan: mut<Parameters>): boolean {
    for (const item of row.expressionTypes) {
        if (
            item.origin !== null &&
            item.application !== null &&
            !plan.products.containsKey(item.origin) &&
            !plan.collect(program, table, new Id<TypeRow>(item.origin), new Id<TypeRow>(item.application))
        ) {
            return false;
        }
    }
    return true;
}

function routineNames(row: Routine): Set<string> {
    let taken = new Set<string>();
    for (const name of row.taken) {
        taken.insert(name);
    }
    taken.insert(row.authored);
    return move(taken);
}

function parameters(
    program: Program,
    selected: Selection,
    table: ShapeTable,
    row: Routine,
    varying: Set<uint32> | null,
): Parameters | null {
    const definitions: borrow<Definitions> = table.definitions;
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
    let owner = binderOwner(program, definitions.result(id));
    for (let i: uint32 = 0; owner === null && i < rowCount(body.bindings); i += 1) {
        owner = binderOwner(program, definitions.binding(id, new BindingRef(body.owner, i)));
    }
    if (owner === null) {
        return null;
    }
    let plan = new Parameters(owner);
    let taken = routineNames(row);
    for (let i: uint32 = 0; i < count; i += 1) {
        const arg = rowAt(body.definition.actuals, i);
        plan.actuals.push(argumentName(program, table, arg));
        plan.releases.push(`${table.released.at(arg.position)}`);
        if (varying !== null && !varying.contains(i)) {
            plan.fixed.insert(i);
            plan.names.push(plan.actuals[i]);
        } else {
            plan.names.push(distinct(count === 1 ? "T" : `T${i + 1}`, taken));
        }
    }
    if (!plan.collect(program, table, definitions.result(id), body.signature.result.type)) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const ref = new BindingRef(body.owner, i);
        if (!plan.collect(program, table, definitions.binding(id, ref), body.binding(ref).type)) {
            return null;
        }
    }
    if (!expressionLayouts(program, table, row, plan)) {
        return null;
    }
    for (const actual of plan.actuals) {
        if (actual.isEmpty()) {
            return null;
        }
    }
    const result = plan.parameter(program, definitions.result(id));
    if (
        result === null ||
        (!result.isEmpty() &&
            ((row.result.address && row.result.refReturn.isEmpty()) ||
                row.result.keyword === "global::Tsonic.Runtime.UnionLoan" ||
                row.result.indirect))
    ) {
        return null;
    }
    plan.result = result;
    for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
        const origin = row.variables[i].type.origin;
        const open = origin === null ? null : new Id<TypeRow>(origin);
        const name = plan.parameter(program, open);
        if (name === null) {
            return null;
        }
        if (!name.isEmpty()) {
            const variable = row.variables[i];
            const parameter = open === null ? null : program.types.at(open).shape;
            if (
                variable.type.indirect ||
                (is<Variable>(parameter) &&
                    (variable.type.storage() || variable.type.moveOnly) &&
                    !plan.policies.containsKey(parameter.position)) ||
                variable.type.address ||
                variable.type.stackOnly ||
                variable.type.keyword === "global::Tsonic.Runtime.UnionLoan" ||
                !variable.backing.isEmpty()
            ) {
                return null;
            }
            plan.slots.set(i, name);
        }
    }
    for (const slot of readInputs(program, selected, table, row)) {
        if (plan.slots.containsKey(slot)) {
            plan.reads.insert(slot);
        }
    }
    if (!expressionNames(program, row, plan)) {
        return null;
    }
    if (!plan.transfer.isEmpty()) {
        plan.transfer = distinct("Take", taken);
    }
    return move(plan);
}

// The scalar inputs that a shared definition takes like a struct: in K key
function readInputs(program: Program, selected: Selection, table: ShapeTable, row: Routine): uint32[] {
    let result: uint32[] = [];
    const id = new Id<InstanceKey>(row.method);
    const body = selected.body(row.method, new Host());
    for (const slot of row.inputs) {
        const variable = row.variables[slot];
        if (
            !variable.type.scalar ||
            !variable.mode.isEmpty() ||
            slot >= rowCount(body.bindings) ||
            copiedInput(body, slot)
        ) {
            continue;
        }
        const ref = new BindingRef(body.owner, slot);
        const binding = body.binding(ref);
        const open = table.definitions.binding(id, ref);
        if (
            open !== null &&
            is<Variable>(program.types.at(open).shape) &&
            binding.mode.read() &&
            !retainedLoan(table.definitions.groups, binding.storage)
        ) {
            result.push(slot);
        }
    }
    return move(result);
}

function expressionNames(program: Program, row: Routine, plan: mut<Parameters>): boolean {
    for (let i: uint32 = 0; i < row.expressions.len(); i += 1) {
        const item: borrow<Expression> = row.expressions[i];
        const origin = row.expressionTypes[i].origin;
        if (is<Aggregate>(item) && item.receiver !== null) {
            const factory = plan.slots.get(item.receiver);
            if (factory !== null) {
                plan.expressions.set(i, factory);
            }
        } else if (origin !== null) {
            const name = plan.parameter(program, new Id<TypeRow>(origin));
            if (name === null) {
                return false;
            }
            if (!name.isEmpty()) {
                plan.expressions.set(i, name);
            }
        }
        if (is<Syntax>(item) && item.transfer) {
            const name = plan.expressions.get(item.children[0]);
            if (name !== null && !name.contains("<")) {
                plan.transfer = "Take";
            }
        }
        if (
            is<Invoke>(item) &&
            item.openArguments.len() !== 0 &&
            plan.arguments(program, item.openArguments, null) === null
        ) {
            return false;
        }
    }
    return true;
}

function applyNames(row: mut<Routine>, plan: Parameters): void {
    row.parameters = plan.list(true);
    row.constraints = plan.constraints();
    for (const call of plan.qualifiers) {
        qualify(row.expressions[call.key], call.value);
    }
    row.transfer = plan.transfer;
    row.result.parameter = plan.result;
    for (const slot of plan.reads) {
        row.variables[slot].mode = "in ";
        row.variables[slot].scoped = !row.result.refReturn.isEmpty();
    }
    for (const slot of plan.slots) {
        row.variables[slot.key].type.parameter = slot.value;
    }
    for (const part of plan.expressions) {
        row.expressionTypes[part.key].parameter = part.value;
        setFactory(row.expressions[part.key], part.value);
    }
}

function qualify(item: mut<Expression>, owner: string): void {
    if (is<Invoke>(item)) {
        item.qualifier = owner;
    }
}

function setArguments(item: mut<Expression>, text: string): void {
    if (is<Invoke>(item)) {
        item.typeArguments = text;
    }
}

// A member call draws its arguments from the enclosing declaration.
// Reuse the normal open-call substitution without adding method binders.
function enclosing(program: Program, table: ShapeTable, product: Product): Parameters {
    let plan = new Parameters(product.owner);
    for (let i: uint32 = 0; i < product.names.len(); i += 1) {
        if (product.fixed.contains(i)) {
            plan.fixed.insert(i);
        }
        plan.names.push(product.fixed.contains(i) ? product.actuals[i] : product.names[i]);
        plan.actuals.push(product.actuals[i]);
    }
    let at = product.names.len();
    for (const slot of product.policies) {
        plan.policies.set(slot, product.actuals[at]);
        at += 1;
    }
    for (const link of product.links) {
        const name = product.applied(program, table.definitions, new Id<TypeRow>(link.key), table.products);
        if (name !== null) {
            plan.products.set(link.key, name);
        }
    }
    return move(plan);
}

function applications(
    program: Program,
    plans: Map<uint32, Parameters>,
    member: Parameters | null,
    row: mut<Routine>,
): void {
    for (let i: uint32 = 0; i < row.expressions.len(); i += 1) {
        const item: borrow<Expression> = row.expressions[i];
        if (!is<Invoke>(item) || !item.direct || item.native || item.lexical || item.slot !== null) {
            continue;
        }
        const target: borrow<Parameters | null> = plans.get(item.method);
        if (target === null) {
            continue;
        }
        let text = target.list(false);
        if (item.openArguments.len() !== 0 && member !== null) {
            text = member.arguments(program, item.openArguments, target) ?? text;
        }
        setArguments(row.expressions[i], text);
    }
}

function setFactory(item: mut<Expression>, name: string): void {
    if (is<Aggregate>(item)) {
        item.parameter = name;
    } else if (is<Invoke>(item)) {
        item.constructed = name;
    } else if (is<MachineUnit>(item) && item.method.name === "Create") {
        item.owner = name;
    }
}

function memberInputs(
    program: Program,
    selected: Selection,
    table: ShapeTable,
    row: mut<Routine>,
    members: mut<Map<uint32, Map<uint32, uint32>>>,
): boolean {
    const body = selected.body(row.method, new Host());
    const owner = body.definition.owner;
    const receiver = row.receiver;
    if (owner === null || receiver === null) {
        return false;
    }
    const product = table.products.get(owner.position);
    if (product === null) {
        return false;
    }
    const id = new Id<InstanceKey>(row.method);
    if (row.constructs) {
        row.constructorName = product.stem;
    }
    const group = table.definitions.groups.routine(id).position;
    if (receiverLoan(row)) {
        row.parameters = product.parameters(true);
        row.constraints = product.constraints();
    }
    const family = product.primary;
    if (!members.containsKey(family)) {
        members.set(family, new Map<uint32, uint32>());
    }
    const leader = members[family].get(group);
    if (leader !== null) {
        row.representative = leader;
        return true;
    }
    members[family].set(group, row.method);
    row.result.parameter =
        product.applied(program, table.definitions, table.definitions.result(id), table.products) ?? "";
    for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
        const origin = row.variables[i].type.origin;
        const open = origin === null ? null : new Id<TypeRow>(origin);
        row.variables[i].type.parameter =
            i === receiver
                ? product.stem + product.parameters(true)
                : (product.applied(program, table.definitions, open, table.products) ?? "");
    }
    for (let i: uint32 = 0; i < row.expressions.len(); i += 1) {
        const item: borrow<Expression> = row.expressions[i];
        const origin = row.expressionTypes[i].origin;
        const name =
            is<Aggregate>(item) && item.receiver !== null
                ? row.variables[item.receiver].type.parameter
                : origin === null
                  ? ""
                  : (product.applied(program, table.definitions, new Id<TypeRow>(origin), table.products) ?? "");
        if (!name.isEmpty()) {
            row.expressionTypes[i].parameter = name;
            setFactory(row.expressions[i], name);
        }
    }
    for (const slot of readInputs(program, selected, table, row)) {
        if (row.variables[slot].type.parameter === "" || slot === receiver) {
            continue;
        }
        row.variables[slot].mode = "in ";
        row.variables[slot].scoped = !row.result.refReturn.isEmpty();
    }
    for (const item of row.expressions) {
        if (is<Syntax>(item) && item.transfer) {
            const source = row.expressionTypes[item.children[0]].parameter;
            if (!source.isEmpty() && !source.contains("<")) {
                let taken = routineNames(row);
                row.transfer = distinct("Take", taken);
                break;
            }
        }
    }
    return true;
}

class Requirements {
    contracts: Map<uint32, Contract>;
    invalid: Set<uint32>;
    exact: Set<uint32>;
    rows: Map<uint32, uint32>;
    taken: Set<string>;

    constructor() {
        this.contracts = new Map<uint32, Contract>();
        this.invalid = new Set<uint32>();
        this.exact = new Set<uint32>();
        this.rows = new Map<uint32, uint32>();
        this.taken = new Set<string>();
    }

    observe(this: mut<Requirements>, program: Program, tree: Tree, item: Invoke): void {
        const use = item.requirement;
        if (use === null || this.invalid.contains(use.contract)) {
            return;
        }
        const type = new Id<TypeRow>(use.contract);
        const shape = program.types.at(type).shape;
        const target = this.rows.get(item.method);
        if (
            target === null ||
            !item.direct ||
            item.native ||
            item.lexical ||
            item.slot !== null ||
            !is<InterfaceType>(shape) ||
            program.types.open(type)
        ) {
            this.invalid.insert(use.contract);
            return;
        }
        const witness: borrow<Routine> = tree.methods[target];
        const key = nativeSignature(witness);
        const receiver = witness.receiver;
        if (receiver === null || key.isEmpty()) {
            this.invalid.insert(use.contract);
            return;
        }
        if (!this.contracts.containsKey(use.contract)) {
            const name = distinct("I" + className(title(program.name(shape.declaration), true)), this.taken);
            this.contracts.set(use.contract, new Contract(name));
        }
        const prior = this.contracts[use.contract].members.get(use.member);
        if (prior !== null && nativeSignature(tree.methods[this.rows[prior]]) !== key) {
            this.invalid.insert(use.contract);
            return;
        }
        if (witness.variables[receiver].mode === "in ") {
            this.contracts[use.contract].exact = true;
            this.exact.insert(item.method);
        }
        this.contracts[use.contract].members.set(use.member, item.method);
        this.contracts[use.contract].witnesses.set(item.method, use.member);
    }

    collect(this: mut<Requirements>, program: Program, table: ShapeTable, tree: Tree): void {
        for (const type of table.aggregates) {
            this.taken.insert(type.keyword);
        }
        for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
            this.rows.set(tree.methods[i].method, i);
        }
        for (const row of tree.methods) {
            for (const item of row.expressions) {
                if (is<Invoke>(item) && item.requirement !== null) {
                    this.observe(program, tree, item);
                }
            }
        }
        for (const entry of this.contracts) {
            let members = new Map<string, Set<uint32>>();
            for (const method of entry.value.witnesses) {
                const row: borrow<Routine> = tree.methods[this.rows[method.key]];
                const receiver = row.receiver;
                if (receiver !== null) {
                    const name = row.variables[receiver].type.keyword;
                    if (!members.containsKey(name)) {
                        members.set(name, new Set<uint32>());
                    }
                    if (!members[name].insert(method.value)) {
                        this.invalid.insert(entry.key);
                    }
                }
            }
            for (const owner of members) {
                if (owner.value.len() !== entry.value.members.len()) {
                    this.invalid.insert(entry.key);
                }
            }
        }
    }

    bind(program: Program, row: Routine, plan: mut<Parameters>): boolean {
        for (let i: uint32 = 0; i < row.expressions.len(); i += 1) {
            const item: borrow<Expression> = row.expressions[i];
            if (!is<Invoke>(item)) {
                continue;
            }
            const use = item.requirement;
            if (use === null) {
                continue;
            }
            const receiver = program.types.at(new Id<TypeRow>(use.owner)).shape;
            if (
                !is<Variable>(receiver) ||
                receiver.asked ||
                receiver.declaration.position !== plan.owner ||
                receiver.position >= plan.names.len() ||
                this.invalid.contains(use.contract)
            ) {
                return false;
            }
            if (plan.fixed.contains(receiver.position)) {
                continue;
            }
            const contract: borrow<Contract> = this.contracts[use.contract];
            plan.require(new Criterion(receiver.position, use.contract, contract.name, contract.exact));
            if (this.exact.contains(item.method)) {
                plan.qualifiers.set(i, plan.names[receiver.position]);
            }
        }
        return true;
    }
}

function forwarded(program: Program, item: Invoke, plans: Map<uint32, Parameters>, owner: uint32): Criterion[] {
    let answer: Criterion[] = [];
    const target: borrow<Parameters | null> = plans.get(item.method);
    if (target !== null) {
        for (const bound of target.bounds) {
            if (bound.position < item.openArguments.len()) {
                const type = new Id<TypeRow>(item.openArguments[bound.position]);
                const arg = program.types.at(type).shape;
                if (is<Variable>(arg) && !arg.asked && arg.declaration.position === owner) {
                    answer.push(new Criterion(arg.position, bound.contract, bound.name, bound.exact));
                }
            }
        }
    }
    return move(answer);
}

function obligations(program: Program, tree: Tree, plans: mut<Map<uint32, Parameters>>): Set<uint32> {
    let used = new Set<uint32>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const row of tree.methods) {
            if (!plans.containsKey(row.method)) {
                continue;
            }
            const owner = plans[row.method].owner;
            for (const item of row.expressions) {
                if (is<Invoke>(item) && item.openArguments.len() !== 0 && item.direct && !item.native) {
                    const add = forwarded(program, item, plans, owner);
                    for (const bound of add) {
                        if (!plans[row.method].fixed.contains(bound.position) && plans[row.method].require(bound)) {
                            changed = true;
                        }
                    }
                }
            }
        }
    }
    for (const plan of plans) {
        for (const bound of plan.value.bounds) {
            used.insert(bound.contract);
        }
    }
    return move(used);
}

function representation(row: Routine, plan: Parameters): string {
    let parts: string[] = [
        row.result.refReturn,
        plan.result,
        plan.constraints(),
        plan.releases.join(","),
        plan.transfer.isEmpty() ? "" : "take",
    ];
    for (const slot of row.inputs) {
        const variable = row.variables[slot];
        const mode = plan.reads.contains(slot) ? "in " : variable.mode;
        parts.push((variable.scoped ? "scoped " : "") + mode + (plan.slots.get(slot) ?? variable.type.keyword));
    }
    return parts.join("|");
}

function varyingInputs(
    selected: Selection,
    groups: Representatives,
    plans: Map<uint32, Parameters>,
    required: Map<uint32, Set<uint32>>,
): Map<uint32, Set<uint32>> {
    let varying = new Map<uint32, Set<uint32>>();
    for (const plan of plans) {
        const primary = groups.routine(new Id<InstanceKey>(plan.key)).position;
        const positions = required.get(plan.key);
        if (primary === plan.key && positions === null) {
            continue;
        }
        if (!varying.containsKey(primary)) {
            varying.set(primary, new Set<uint32>());
        }
        if (positions !== null) {
            for (const index of positions) {
                varying[primary].insert(index);
            }
        }
        const first = selected.body(primary, new Host());
        const member = selected.body(plan.key, new Host());
        for (let i: uint32 = 0; i < rowCount(first.definition.actuals); i += 1) {
            if (!rowAt(first.definition.actuals, i).same(rowAt(member.definition.actuals, i))) {
                varying[primary].insert(i);
            }
        }
    }
    return move(varying);
}

function memberCalls(
    program: Program,
    table: ShapeTable,
    row: Routine,
    owner: uint32,
    required: mut<Map<uint32, Set<uint32>>>,
): void {
    const product = table.products[owner];
    for (const call of row.expressions) {
        if (!is<Invoke>(call) || !call.direct || call.native || call.lexical || call.slot !== null) {
            continue;
        }
        for (let j: uint32 = 0; j < call.openArguments.len(); j += 1) {
            const open = new Id<TypeRow>(call.openArguments[j]);
            const name = product.applied(program, table.definitions, open, table.products);
            if (name !== null && !name.isEmpty()) {
                if (!required.containsKey(call.method)) {
                    required.set(call.method, new Set<uint32>());
                }
                required[call.method].insert(j);
            }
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
    let members = new Map<uint32, Map<uint32, uint32>>();
    let admitted = new Set<uint32>();
    let required = new Map<uint32, Set<uint32>>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (
            tree.methods[i].receiver !== null &&
            (!tree.methods[i].explicitReceiver || receiverLoan(tree.methods[i])) &&
            tree.methods[i].method < program.instances() &&
            memberInputs(program, selected, table, tree.methods[i], members)
        ) {
            const row: borrow<Routine> = tree.methods[i];
            admitted.insert(row.method);
            const owner = selected.body(row.method, new Host()).definition.owner;
            if (owner !== null && row.representative === row.method) {
                memberCalls(program, table, row, owner.position, required);
            }
            continue;
        }
        const row: borrow<Routine> = tree.methods[i];
        if (row.method < program.instances() && row.constructorName.isEmpty()) {
            const primary = definitions.groups.routine(new Id<InstanceKey>(row.method)).position;
            if (primary !== row.method) {
                candidates.insert(primary);
            }
        }
    }
    for (const call of required) {
        candidates.insert(definitions.groups.routine(new Id<InstanceKey>(call.key)).position);
    }
    if (candidates.len() === 0) {
        return;
    }
    let requirements = new Requirements();
    requirements.collect(program, table, tree);
    let plans = new Map<uint32, Parameters>();
    let forms = new Map<string, uint32>();
    for (const row of tree.methods) {
        const number = row.method;
        if (
            number >= program.instances() ||
            admitted.contains(number) ||
            !candidates.contains(definitions.groups.routine(new Id<InstanceKey>(number)).position)
        ) {
            continue;
        }
        let plan = parameters(program, selected, table, row, null);
        if (plan === null || !requirements.bind(program, row, plan)) {
            routines.replace(number, number + 1);
        } else {
            const form = representation(row, plan);
            if (!forms.containsKey(form)) {
                forms.set(form, number + 1);
            }
            routines.replace(number, forms[form]);
            plans.set(number, move(plan));
        }
    }
    const refined = definitions.refine(fields, routines, zeros(program.types.count()), zeros(program.instances()));
    const varying = varyingInputs(selected, refined, plans, required);
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const number = tree.methods[i].method;
        if (!plans.containsKey(number)) {
            continue;
        }
        const primary = refined.routine(new Id<InstanceKey>(number)).position;
        const positions: borrow<Set<uint32> | null> = varying.get(primary);
        if (positions === null) {
            plans.remove(number);
            continue;
        }
        if (positions.len() < plans[number].names.len()) {
            let partial = parameters(program, selected, table, tree.methods[i], positions);
            if (partial === null || !requirements.bind(program, tree.methods[i], partial)) {
                throw new Error("Missing C# application after fixing constant positions");
            }
            plans.set(number, move(partial));
        }
        tree.methods[i].representative = primary;
    }
    const used = obligations(program, tree, plans);
    for (const key of used) {
        let contract = requirements.contracts.remove(key);
        if (contract !== null) {
            tree.contracts.set(key, move(contract));
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const number = tree.methods[i].method;
        const plan: borrow<Parameters | null> = plans.get(number);
        if (plan !== null && number === tree.methods[i].representative) {
            applyNames(tree.methods[i], plan);
        }
        if (admitted.contains(number) && tree.methods[i].representative === number) {
            const owner = selected.body(number, new Host()).definition.owner;
            if (owner !== null) {
                const context = enclosing(program, table, table.products[owner.position]);
                applications(program, plans, context, tree.methods[i]);
                continue;
            }
        }
        applications(program, plans, plan, tree.methods[i]);
    }
}
