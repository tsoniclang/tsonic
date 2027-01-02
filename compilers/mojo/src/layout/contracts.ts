import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject } from "@program/targets/parameters/subject";
import { forwarded } from "./step-input.js";
import { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey, InstanceId, RequirementKey } from "@core/storage/key";
import { Error, is, move, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "@platform/core";
import { createList, rowCount, rowAt, appendRow, editRow, type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Target, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { kindVoid } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

import { genericClass } from "./class.js";
import type { Layout } from "./layout.js";
import { scalar } from "./union.js";

function witness(body: SelectedBody, ref: ExpressionRef): InstanceId | null {
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    if (!is<Call<Use, Invocation>>(call) || !is<Host>(call.target.domain) || call.target.requiresExecutor) {
        return null;
    }
    const target: borrow<Target> = call.target.target;
    return is<Id<InstanceKey>>(target) ? target : null;
}

function supplies(source: Definitions, id: InstanceId, key: RequirementKey): boolean {
    const formals = source.formals(id);
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        const row = rowAt(formals, i);
        if (!row.type.same(key.owner) || !row.complete) {
            continue;
        }
        for (let j: uint32 = 0; j < row.contracts.count(); j += 1) {
            if (row.contracts.at(j).same(key.contract)) {
                return true;
            }
        }
    }
    return false;
}

// Both the receiver and the member must survive under their native spelling.
// A signature needing a descriptor or an origin projection has a different ABI.
function direct(program: Program, source: Definitions, key: RequirementKey, target: InstanceId): boolean {
    const contract = source.contract(key.contract);
    const instance = program.instance(target);
    const signature = instance.signature;
    const type = instance.application.owner;
    if (contract === null || type === null || program.types.argumentCount(type) !== 0) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(contract.members); i += 1) {
        const member = rowAt(contract.members, i);
        if (!member.declaration.same(key.member)) {
            continue;
        }
        const receiver = member.receiver;
        const actual = program.input(program.at(signature.inputs, 0)).content;
        return (
            member.name === instance.name &&
            receiver !== null &&
            !receiver.owned() &&
            receiver.mutable() === actual.mutable()
        );
    }
    return false;
}

// Collect before considering individual callers. A single module answer changes the convention of the member.
export class Answers {
    private operands: PairIndex;
    constructor(program: Program, layout: Layout, witnesses: Uint32Vector) {
        this.operands = new PairIndex();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!layout.demand.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const body = layout.selected.body(i, new Host());
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                const ref = body.expressionRef(j);
                if (!body.expression(ref).reachable) {
                    continue;
                }
                const key = layout.source.requirement(id, ref);
                if (key === null) {
                    continue;
                }
                const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
                const method = instanceTarget(call);
                if (method !== null && witnesses.at(method.position) === 0) {
                    this.operands.insert(key.member.position, 0, 1);
                }
            }
        }
    }

    operation(key: RequirementKey): boolean {
        return this.operands.lookup(key.member.position, 0) !== null;
    }

    available(program: Program, layout: Layout, id: InstanceId): boolean {
        const body = layout.selected.body(id.position, new Host());
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            if (!body.expression(ref).reachable) {
                continue;
            }
            const key = layout.source.requirement(id, ref);
            if (key === null) {
                continue;
            }
            const target = witness(body, ref);
            if (target === null || !supplies(layout.source, id, key) || !fixedSignature(program, key, target)) {
                return false;
            }
            const method = layout.selected.body(target.position, new Host());
            if (method.canSuspend || rowCount(method.signature.implicit) !== 0) {
                return false;
            }
            if (this.operation(key)) {
                if (!callable(program, layout, target)) {
                    return false;
                }
            } else if (!direct(program, layout.source, key, target)) {
                return false;
            }
        }
        return true;
    }
}

// The receiver travels as a type parameter. Other arguments currently have a fixed scalar representation.
function fixedSignature(program: Program, key: RequirementKey, target: InstanceId): boolean {
    const instance = program.instance(target);
    const signature = instance.signature;
    if (key.actuals.count !== 0 || instance.application.actuals.count !== 0 || !signature.content.owned()) {
        return false;
    }
    const result = program.types.kind(signature.result);
    if (!result.same(kindVoid) && !scalar(result)) {
        return false;
    }
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!scalar(program.types.kind(input.type))) {
            return false;
        }
    }
    return true;
}

function callable(program: Program, layout: Layout, target: InstanceId): boolean {
    const type = program.instance(target).application.owner;
    const method = layout.selected.body(target.position, new Host());
    const receiver = method.signature.receiver;
    return (
        type !== null &&
        !genericClass(program, type) &&
        receiver !== null &&
        !method.binding(receiver).mode.owned() &&
        !layout.looped(method.number) &&
        !layout.loans.keeps(type) &&
        !layout.loans.cell(type)
    );
}

export class Operation implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly position: uint32;
    readonly key: RequirementKey;
    readonly method: InstanceId;
    constructor(declared: TypeId, position: uint32, key: RequirementKey, method: InstanceId) {
        this.declared = declared;
        this.position = position;
        this.key = key;
        this.method = method;
    }
}

// Keep the answer on each application. The word in an open caller refers to a declaration, not a
// substituted type. Two parameters may have the same concrete value at a particular call.
export class Operations {
    private rows: List<List<Operation>>;
    constructor(program: Program) {
        this.rows = createList<List<Operation>>();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            appendRow(this.rows, createList<Operation>());
        }
    }
    count(id: InstanceId): uint32 {
        return rowCount(rowAt(this.rows, id.position));
    }
    at(id: InstanceId, index: uint32): Operation {
        return rowAt(rowAt(this.rows, id.position), index);
    }
    find(id: InstanceId, declared: TypeId, key: RequirementKey): uint32 | null {
        for (let i: uint32 = 0; i < this.count(id); i += 1) {
            const row = this.at(id, i);
            if (row.declared.same(declared) && row.key.member.same(key.member)) {
                return i;
            }
        }
        return null;
    }
    uses(id: InstanceId, position: uint32): boolean {
        for (let i: uint32 = 0; i < this.count(id); i += 1) {
            if (this.at(id, i).position === position) {
                return true;
            }
        }
        return false;
    }
    add(this: mut<Operations>, id: InstanceId, row: Operation): boolean {
        if (this.find(id, row.declared, row.key) !== null) {
            return false;
        }
        appendRow(editRow(this.rows, id.position), row);
        return true;
    }
    forward(
        this: mut<Operations>,
        program: Program,
        layout: Layout,
        groups: Representatives,
        positions: PairIndex,
    ): void {
        let changed = true;
        while (changed) {
            changed = false;
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (!layout.demand.body(i)) {
                    continue;
                }
                const id = new Id<InstanceKey>(i);
                const caller = routineSubject(program, layout.selected, id);
                if (caller.count === 0) {
                    continue;
                }
                const first = groups.routine(id);
                const body = layout.selected.body(i, new Host());
                for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                    const ref = body.expressionRef(j);
                    const row = body.expression(ref);
                    const target = row.reachable ? instanceTarget(row.kind) : null;
                    if (target === null || this.count(target) === 0) {
                        continue;
                    }
                    const key = layout.source.call(id, ref);
                    if (key === null) {
                        continue;
                    }
                    const callee = routineSubject(program, layout.selected, target);
                    const count = this.count(target);
                    for (let k: uint32 = 0; k < count; k += 1) {
                        const op = this.at(target, k);
                        const declared = forwarded(program, caller, callee, key, op.declared);
                        if (declared === null) {
                            continue;
                        }
                        const position = caller.position(program, declared);
                        if (position === null || positions.lookup(first.position, position) === null) {
                            continue;
                        }
                        if (this.add(id, new Operation(declared, position, op.key, op.method))) {
                            changed = true;
                        }
                    }
                }
            }
        }
    }
    // The same member on the same open receiver must keep its native call contract at every application.
    same(program: Program, layout: Layout, id: InstanceId, first: InstanceId): boolean {
        if (this.count(id) !== this.count(first)) {
            return false;
        }
        for (let i: uint32 = 0; i < this.count(id); i += 1) {
            const a = this.at(id, i);
            const b = this.at(first, i);
            if (a.position !== b.position || !a.key.member.same(b.key.member)) {
                return false;
            }
            const left = layout.selected.body(a.method.position, new Host());
            const right = layout.selected.body(b.method.position, new Host());
            const x = program.instance(a.method).signature;
            const y = program.instance(b.method).signature;
            if (
                left.signature.fails !== right.signature.fails ||
                !x.result.same(y.result) ||
                x.inputs.count !== y.inputs.count
            ) {
                return false;
            }
            for (let j: uint32 = 0; j < x.inputs.count; j += 1) {
                const p = program.input(program.at(x.inputs, j));
                const q = program.input(program.at(y.inputs, j));
                if (
                    p.content.mutable() !== q.content.mutable() ||
                    p.content.owned() !== q.content.owned() ||
                    (j !== 0 && !p.type.same(q.type))
                ) {
                    return false;
                }
            }
        }
        return true;
    }
}

export class Association implements ImplicitlyCopyable {
    readonly source: TypeId;
    readonly actual: TypeId;
    readonly position: uint32;
    readonly receiver: uint32;
    readonly name: string;
    constructor(source: TypeId, actual: TypeId, position: uint32, receiver: uint32, name: string) {
        this.source = source;
        this.actual = actual;
        this.position = position;
        this.receiver = receiver;
        this.name = name;
    }
}

export class Projection {
    associated: List<Association>;
    readonly contract: TypeId;
    readonly owner: TypeId;
    keys: List<RequirementKey>;
    methods: IdList<InstanceKey>;
    bounds: PairIndex;

    constructor(key: RequirementKey) {
        this.contract = key.contract;
        this.owner = key.owner;
        this.associated = createList<Association>();
        this.keys = createList<RequirementKey>();
        this.methods = new IdList<InstanceKey>();
        this.bounds = new PairIndex();
    }
    add(this: mut<Projection>, key: RequirementKey, method: InstanceId): void {
        for (let i: uint32 = 0; i < rowCount(this.keys); i += 1) {
            if (rowAt(this.keys, i).member.same(key.member)) {
                return;
            }
        }
        appendRow(this.keys, key);
        this.methods.append(method);
    }
    same(program: Program, source: Definitions, groups: Representatives, other: Projection): boolean {
        if (rowCount(this.associated) !== rowCount(other.associated)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(this.associated); i += 1) {
            const left = rowAt(this.associated, i);
            const right = rowAt(other.associated, i);
            if (left.name !== right.name) {
                return false;
            }
        }
        if (rowCount(this.keys) !== rowCount(other.keys)) {
            return false;
        }
        if (!this.contract.same(other.contract)) {
            const left = source.contract(this.contract);
            const right = source.contract(other.contract);
            if (left === null || right === null || !left.type.same(right.type)) {
                return false;
            }
            for (let i: uint32 = 0; i < program.types.argumentCount(this.contract); i += 1) {
                const a = program.types.argument(this.contract, i);
                const b = program.types.argument(other.contract, i);
                if (!a.same(b) && (!program.types.at(a).open || !program.types.at(b).open)) {
                    return false;
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(this.keys); i += 1) {
            const a = rowAt(this.keys, i);
            const b = rowAt(other.keys, i);
            if (!a.member.same(b.member) || groups.requirementFails(a) !== groups.requirementFails(b)) {
                return false;
            }
        }
        return true;
    }
}

function demand(rows: mut<List<Projection>>, key: RequirementKey): uint32 {
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        if (row.owner.same(key.owner) && row.contract.same(key.contract)) {
            return i;
        }
    }
    const index = rowCount(rows);
    appendRow(rows, new Projection(key));
    return index;
}

// Positions are absolute across the enclosing owner and function parameter lists.
// Compare the open declaration, never two substituted types.
function slot(
    program: Program,
    source: Definitions,
    id: InstanceId,
    original: TypeId,
    variable: Variable,
): uint32 | null {
    const key = program.instance(id).application;
    const owner = key.owner;
    if (variable.asked) {
        return null;
    }
    if (owner !== null) {
        const shape = program.types.at(owner).shape;
        if (is<ClassType>(shape) && shape.declaration.same(variable.declaration)) {
            return variable.position;
        }
    }
    const formals = source.formals(id);
    if (variable.position >= rowCount(formals) || !rowAt(formals, variable.position).type.same(original)) {
        return null;
    }
    const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
    return offset + variable.position;
}

function argumentsOf(
    program: Program,
    source: Definitions,
    id: InstanceId,
    key: RequirementKey,
): List<Association> | null {
    let result = createList<Association>();
    const count = program.types.argumentCount(key.contract);
    if (count === 0) {
        return move(result);
    }
    const declaration = source.contract(key.contract);
    if (declaration === null) {
        return null;
    }
    const formals = source.formals(declaration.type);
    const application = program.instance(id).application;
    const owner = application.owner;
    const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
    const receiver = program.types.at(key.owner).shape;
    if (!is<Variable>(receiver) || count !== rowCount(formals)) {
        return null;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const original = program.types.argument(key.contract, i);
        if (!program.types.at(original).open) {
            continue;
        }
        const variable = program.types.at(original).shape;
        const formal = rowAt(formals, i);
        const name = formal.name;
        if (!is<Variable>(variable) || name === null) {
            return null;
        }
        const at = slot(program, source, id, original, variable);
        if (at === null || at === offset + receiver.position || original.same(key.owner)) {
            return null;
        }
        const actual =
            owner !== null && at < offset
                ? program.types.argument(owner, at)
                : program.at(application.actuals, at - offset);
        appendRow(result, new Association(original, actual, at, offset + receiver.position, name));
    }
    return move(result);
}

export class Contracts {
    private mappings: PairIndex;
    private resolvedTypes: PairIndex;
    private labels: TextIndex;
    private related: List<Association>;
    private conflicts: IdList<InstanceKey>;
    traits: List<Projection>;

    operands: Operations;
    private conformances: PairIndex;
    constructor(program: Program, layout: Layout, answers: Answers, groups: Representatives, positions: PairIndex) {
        const source: borrow<Definitions> = layout.source;
        this.operands = new Operations(program);
        this.mappings = new PairIndex();
        this.labels = new TextIndex(0xffff_fff0);
        this.resolvedTypes = new PairIndex();
        this.related = createList<Association>();
        this.conflicts = new IdList<InstanceKey>();
        this.traits = createList<Projection>();
        this.conformances = new PairIndex();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (!layout.demand.body(i) || program.instance(id).application.actuals.count === 0) {
                continue;
            }
            const body = layout.selected.body(i, new Host());
            const first = groups.routine(id);
            const owner = program.instance(id).application.owner;
            const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
            let demands = createList<Projection>();
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                const ref = body.expressionRef(j);
                if (!body.expression(ref).reachable) {
                    continue;
                }
                const key = source.requirement(id, ref);
                if (key === null) {
                    continue;
                }
                const formal = program.types.at(key.owner).shape;
                if (!is<Variable>(formal) || positions.lookup(first.position, offset + formal.position) === null) {
                    continue;
                }
                if (answers.operation(key)) {
                    const target = witness(body, ref);
                    if (target === null) {
                        throw new Error("Missing static operation");
                    }
                    this.operands.add(id, new Operation(key.owner, offset + formal.position, key, target));
                    continue;
                }
                if (groups.requirementFails(key) && !groups.requirementCallFails(body, ref)) {
                    this.conflicts.append(id);
                    continue;
                }
                const method = witness(body, ref);
                if (method === null) {
                    throw new Error("Missing native constraint witness");
                }
                const supplier = program.instance(method).application.owner;
                if (supplier !== null && genericClass(program, supplier)) {
                    this.conflicts.append(id);
                    continue;
                }
                const at = demand(demands, key);
                editRow(demands, at).add(key, method);
            }
            for (let j: uint32 = 0; j < rowCount(demands); j += 1) {
                let row = editRow(demands, j);
                const target = program.instance(row.methods.at(0)).application.owner;
                if (target === null) {
                    throw new Error("Missing native receiver");
                }
                const formal = program.types.at(row.owner).shape;
                if (!is<Variable>(formal)) {
                    throw new Error("Expected a static receiver parameter");
                }
                const args = argumentsOf(program, source, id, rowAt(row.keys, 0));
                if (args === null) {
                    this.conflicts.append(id);
                    continue;
                }
                for (let k: uint32 = 0; k < rowCount(args); k += 1) {
                    const entry = rowAt(args, k);
                    if (
                        positions.lookup(first.position, entry.position) === null ||
                        !scalar(program.types.kind(entry.actual)) ||
                        !this.connect(first, target, entry)
                    ) {
                        this.conflicts.append(id);
                        continue;
                    }
                    appendRow(row.associated, entry);
                }
                const trait = this.intern(program, source, groups, row);
                editRow(this.traits, trait).bounds.insert(first.position, offset + formal.position, 1);
                this.conformances.insert(target.position, trait, 1);
            }
        }
        this.operands.forward(program, layout, groups, positions);
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const first = groups.routine(id);
            if (!id.same(first) && !this.operands.same(program, layout, id, first)) {
                this.conflicts.append(id);
            }
        }
    }
    private connect(this: mut<Contracts>, first: InstanceId, type: TypeId, part: Association): boolean {
        const index = this.mappings.insert(first.position, part.position, rowCount(this.related));
        if (index === null) {
            appendRow(this.related, part);
        } else {
            const existing = rowAt(this.related, index);
            if (existing.name !== part.name || existing.receiver !== part.receiver) {
                return false;
            }
        }
        const field = this.labels.intern(part.name);
        if (field === null) {
            throw new Error("Too many associated types");
        }
        const previous = this.resolvedTypes.insert(type.position, field, part.actual.position);
        return previous === null || previous === part.actual.position;
    }

    association(first: InstanceId, position: uint32): Association | null {
        const index = this.mappings.lookup(first.position, position);
        return index === null ? null : rowAt(this.related, index);
    }

    resolved(type: TypeId, name: string): TypeId {
        const field = this.labels.lookup(name);
        const position = field === null ? null : this.resolvedTypes.lookup(type.position, field);
        if (position === null) {
            throw new Error("Missing associated type of a static witness");
        }
        return new Id<TypeRow>(position);
    }

    refine(this: mut<Contracts>, groups: Representatives, keys: mut<Uint32Vector>): boolean {
        if (this.conflicts.count() === 0) {
            return false;
        }
        let excluded = new PairIndex();
        for (let i: uint32 = 0; i < this.conflicts.count(); i += 1) {
            excluded.insert(groups.routine(this.conflicts.at(i)).position, 0, 1);
        }
        for (let i: uint32 = 0; i < keys.count(); i += 1) {
            const first = groups.routine(new Id<InstanceKey>(i));
            if (excluded.lookup(first.position, 0) !== null) {
                keys.replace(i, i + 1);
            }
        }
        return true;
    }

    private intern(
        this: mut<Contracts>,
        program: Program,
        source: Definitions,
        groups: Representatives,
        row: Projection,
    ): uint32 {
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            if (rowAt(this.traits, i).same(program, source, groups, row)) {
                return i;
            }
        }
        const index = rowCount(this.traits);
        let copy = new Projection(rowAt(row.keys, 0));
        for (let i: uint32 = 0; i < rowCount(row.keys); i += 1) {
            copy.add(rowAt(row.keys, i), row.methods.at(i));
        }
        for (let i: uint32 = 0; i < rowCount(row.associated); i += 1) {
            appendRow(copy.associated, rowAt(row.associated, i));
        }
        appendRow(this.traits, move(copy));
        return index;
    }
    required(routine: InstanceId, position: uint32, trait: uint32): boolean {
        return rowAt(this.traits, trait).bounds.lookup(routine.position, position) !== null;
    }
    // Whether the body calls a requirement of this parameter.
    bounded(routine: InstanceId, position: uint32): boolean {
        if (this.operands.uses(routine, position)) {
            return true;
        }
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            if (this.required(routine, position, i)) {
                return true;
            }
        }
        return false;
    }
    implementsTrait(type: TypeId, trait: uint32): boolean {
        return this.conformances.lookup(type.position, trait) !== null;
    }
}
