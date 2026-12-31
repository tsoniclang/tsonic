import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import { type InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount, type List } from "../../platform/list.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Demand } from "../rows/demand.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import type { Program } from "../rows/program.js";
import { Host } from "./control/bodies.js";
import type { Selection } from "./control/select.js";
import { arm, unions } from "./unions.js";
import { releasePaths } from "./releasing.js";
import { Comparison } from "./comparison.js";

// Unselected rows and rows without a correspondence represent themselves.
// Positions are visited in increasing order, so the first member is stable.
class Partition {
    members: Uint32Vector;
    groups: Uint32Vector;

    constructor(size: uint32) {
        this.members = new Uint32Vector(size);
        let groups = new Uint32Vector(size);
        for (let i: uint32 = 0; i < size; i += 1) {
            groups.append(i);
        }
        this.groups = move(groups);
    }

    include(this: mut<Partition>, origins: mut<PairIndex>, position: uint32, key: uint32, split: uint32): void {
        const first = origins.insert(key, split, position);
        this.members.append(position);
        if (first !== null) {
            this.groups.replace(position, first);
        }
    }
}

class Refinement {
    changed: boolean;

    constructor() {
        this.changed = false;
    }

    split(this: mut<Refinement>, prior: Partition, compare: Comparison, layout: boolean): Uint32Vector {
        const size = prior.groups.count();
        let groups = new Uint32Vector(size);
        let next = zeros(size);
        for (let i: uint32 = 0; i < size; i += 1) {
            groups.append(i);
        }
        for (let i: uint32 = 0; i < prior.members.count(); i += 1) {
            const position = prior.members.at(i);
            let candidate = prior.groups.at(position);
            if (candidate === position) {
                continue;
            }
            while (true) {
                const equal = layout
                    ? compare.layout(new Id<TypeRow>(candidate), new Id<TypeRow>(position))
                    : compare.routine(new Id<InstanceKey>(candidate), new Id<InstanceKey>(position));
                if (equal) {
                    groups.replace(position, candidate);
                    break;
                }
                const following = next.at(candidate);
                if (following === 0) {
                    next.replace(candidate, position + 1);
                    this.changed = true;
                    break;
                }
                candidate = following - 1;
            }
        }
        return move(groups);
    }
}

function candidates(program: Program, selected: Selection): Partition {
    let result = new Partition(program.instances());
    let origins = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!selected.facts.index.body(i) || selected.facts.index.entry(id)) {
            continue;
        }
        const instance = program.instance(id);
        const source: borrow<TemplateTypes | null> = instance.code.body.rows.template;
        const key = instance.application;
        if (source !== null && (key.owner !== null || key.actuals.count !== 0)) {
            result.include(origins, i, source.owner.serial, 0);
        }
    }
    return move(result);
}

function layouts(program: Program, selected: Selection, sources: Uint32Vector): Partition {
    let wanted = zeros(program.types.count());
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (is<Id<TypeRow>>(subject)) {
            wanted.replace(subject.position, 1);
        }
    }
    let result = new Partition(program.types.count());
    let origins = new PairIndex();
    for (let i: uint32 = 0; i < wanted.count(); i += 1) {
        const source = sources.at(i);
        if (source !== 0) {
            result.include(origins, i, source - 1, 1);
            continue;
        }
        const type = new Id<TypeRow>(i);
        if (
            wanted.at(i) !== 0 &&
            program.types.kind(type).same(kindNominal) &&
            program.types.argumentCount(type) !== 0 &&
            program.classLayout(type) !== null
        ) {
            result.include(origins, i, program.types.nominalOwner(type).position, 0);
        }
    }
    return move(result);
}

export type { Representatives };

class Representatives {
    private readonly types: Uint32Vector;
    private readonly bodies: Uint32Vector;

    constructor(types: owned<Uint32Vector>, bodies: owned<Uint32Vector>) {
        this.types = move(types);
        this.bodies = move(bodies);
    }

    routine(id: InstanceId): InstanceId {
        return new Id<InstanceKey>(this.bodies.at(id.position));
    }

    layout(type: TypeId): TypeId {
        return new Id<TypeRow>(this.types.at(type.position));
    }
}

function solve(
    program: Program,
    selected: Selection,
    sources: Uint32Vector,
    types: owned<Partition>,
    bodies: owned<Partition>,
): Representatives {
    while (true) {
        const compare = new Comparison(program, selected, types.groups, bodies.groups, sources);
        let pass = new Refinement();
        const fields = pass.split(types, compare, true);
        const calls = pass.split(bodies, compare, false);
        if (!pass.changed) {
            return new Representatives(move(fields), move(calls));
        }
        types.groups = move(fields);
        bodies.groups = move(calls);
    }
}

export class Definitions {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    private readonly sources: Uint32Vector;
    readonly groups: Representatives;

    constructor(program: Program, selected: Selection) {
        this.program = program;
        this.selected = selected;
        const sources = unions(program, selected);
        this.groups = solve(
            program,
            selected,
            sources,
            layouts(program, selected, sources),
            candidates(program, selected),
        );
        this.sources = move(sources);
    }

    result(id: InstanceId): TypeId | null {
        const open: borrow<TemplateTypes | null> = this.program.instance(id).code.body.rows.template;
        return open === null ? null : open.result;
    }

    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        return this.selected.body(id.position, new Host()).binding(ref).declared;
    }

    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        this.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.program.instance(id).code.body.rows.template;
        return open === null ? null : open.expressions.at(ref.position);
    }

    private target(id: InstanceId, ref: ExpressionRef): InstanceKey | RequirementKey | null {
        this.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.program.instance(id).code.body.rows.template;
        return open === null ? null : rowAt(open.calls, ref.position);
    }

    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        const key = this.target(id, ref);
        return is<InstanceKey>(key) ? key : null;
    }

    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        const key = this.target(id, ref);
        return is<RequirementKey>(key) ? key : null;
    }

    union(type: TypeId): TypeId | null {
        const source = this.sources.at(type.position);
        return source === 0 ? null : new Id<TypeRow>(source - 1);
    }

    arm(union: TypeId, member: TypeId): TypeId | null {
        return arm(this.program.types, union, member);
    }

    releasePaths(planned: Uint32Vector): Uint32Vector {
        return releasePaths(this.program, this.selected.facts, this.sources, planned);
    }

    refine(layoutKeys: Uint32Vector, routineKeys: Uint32Vector): Representatives {
        if (layoutKeys.count() !== this.program.types.count() || routineKeys.count() !== this.program.instances()) {
            throw new Error("Expected one refinement key per type and routine");
        }
        let types = new Partition(layoutKeys.count());
        let bodies = new Partition(routineKeys.count());
        let fields = new PairIndex();
        let calls = new PairIndex();
        for (let i: uint32 = 0; i < layoutKeys.count(); i += 1) {
            types.include(fields, i, this.groups.layout(new Id<TypeRow>(i)).position, layoutKeys.at(i));
        }
        for (let i: uint32 = 0; i < routineKeys.count(); i += 1) {
            bodies.include(calls, i, this.groups.routine(new Id<InstanceKey>(i)).position, routineKeys.at(i));
        }
        return solve(this.program, this.selected, this.sources, move(types), move(bodies));
    }
}
