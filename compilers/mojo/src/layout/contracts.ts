import { Id } from "@base/identity/id";

import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey, InstanceId, RequirementKey } from "@core/storage/key";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { createList, rowCount, rowAt, appendRow, editRow, type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Target, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { kindVoid } from "@types/domains/domains";
import { Variable, type TypeId } from "@types/rows/type-rows";

import type { Layout } from "./layout.js";
import { scalar } from "./union.js";

function witness(body: SelectedBody, ref: ExpressionRef): InstanceId | null {
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    if (!is<Call<Use, Invocation>>(call) || call.target.requiresExecutor) {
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
    if (
        contract === null ||
        type === null ||
        program.types.argumentCount(type) !== 0 ||
        program.types.argumentCount(key.contract) !== 0 ||
        key.actuals.count !== 0 ||
        instance.application.actuals.count !== 0 ||
        !signature.content.owned()
    ) {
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

export function available(
    program: Program,
    layout: Layout,
    source: Definitions,
    id: InstanceId,
    witnesses: Uint32Vector,
): boolean {
    const body = layout.selected.body(id.position, new Host());
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        if (!body.expression(ref).reachable) {
            continue;
        }
        const key = source.requirement(id, ref);
        if (key === null) {
            continue;
        }
        const target = witness(body, ref);
        if (
            target === null ||
            witnesses.at(target.position) === 0 ||
            !supplies(source, id, key) ||
            !direct(program, source, key, target)
        ) {
            return false;
        }
        const method = layout.selected.body(target.position, new Host());
        if (
            method.canSuspend ||
            rowCount(method.signature.implicit) !== 0 ||
            (source.groups.requirementFails(key) && !source.groups.requirementCallFails(body, ref))
        ) {
            return false;
        }
    }
    return true;
}

export class Projection {
    readonly contract: TypeId;
    readonly owner: TypeId;
    keys: List<RequirementKey>;
    methods: IdList<InstanceKey>;
    bounds: PairIndex;

    constructor(key: RequirementKey) {
        this.contract = key.contract;
        this.owner = key.owner;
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
    same(other: Projection): boolean {
        if (!this.contract.same(other.contract) || rowCount(this.keys) !== rowCount(other.keys)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(this.keys); i += 1) {
            if (!rowAt(this.keys, i).member.same(rowAt(other.keys, i).member)) {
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

export class Contracts {
    traits: List<Projection>;

    private conformances: PairIndex;
    constructor(program: Program, layout: Layout, source: Definitions, groups: Representatives, positions: PairIndex) {
        this.traits = createList<Projection>();
        this.conformances = new PairIndex();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (!layout.demand.body(i) || program.instance(id).application.actuals.count === 0) {
                continue;
            }
            const body = layout.selected.body(i, new Host());
            const first = groups.routine(id);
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
                const owner = program.instance(id).application.owner;
                const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
                if (!is<Variable>(formal) || positions.lookup(first.position, offset + formal.position) === null) {
                    continue;
                }
                const method = witness(body, ref);
                if (method === null) {
                    throw new Error("Missing native constraint witness");
                }
                const at = demand(demands, key);
                editRow(demands, at).add(key, method);
            }
            for (let j: uint32 = 0; j < rowCount(demands); j += 1) {
                const row = rowAt(demands, j);
                const target = program.instance(row.methods.at(0)).application.owner;
                if (target === null) {
                    throw new Error("Missing native receiver");
                }
                const formal = program.types.at(row.owner).shape;
                if (!is<Variable>(formal)) {
                    throw new Error("Expected a static receiver parameter");
                }
                const trait = this.intern(row);
                editRow(this.traits, trait).bounds.insert(first.position, formal.position, 1);
                this.conformances.insert(target.position, trait, 1);
            }
        }
    }
    private intern(this: mut<Contracts>, row: Projection): uint32 {
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            if (rowAt(this.traits, i).same(row)) {
                return i;
            }
        }
        const index = rowCount(this.traits);
        let copy = new Projection(rowAt(row.keys, 0));
        for (let i: uint32 = 0; i < rowCount(row.keys); i += 1) {
            copy.add(rowAt(row.keys, i), row.methods.at(i));
        }
        appendRow(this.traits, move(copy));
        return index;
    }
    required(routine: InstanceId, position: uint32, trait: uint32): boolean {
        return rowAt(this.traits, trait).bounds.lookup(routine.position, position) !== null;
    }
    implementsTrait(type: TypeId, trait: uint32): boolean {
        return this.conformances.lookup(type.position, trait) !== null;
    }
}
