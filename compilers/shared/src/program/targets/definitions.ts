import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import { type InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import { Error, is, move, type borrow, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindNominal, kindRecord, kindUnion, type Kind } from "../../types/domains/domains.js";
import { ClassType, Claim, InterfaceType, SelfType, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Demand } from "../rows/demand.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import type { Program, StaticContract } from "../rows/program.js";
import { Call, Compare } from "../../core/bodies/expressions.js";
import type { End } from "./control/cleanup.js";
import type { Use } from "./control/events.js";
import { Host, type Invocation, Result, type SelectedBody, type Storage } from "./control/bodies.js";
import { familyLoans, RequirementFailures } from "./family-loans.js";
import type { Selection } from "./publication/select.js";
import { arm, SharedShape } from "./families.js";
import { UnionNames } from "./unions.js";
import { Comparison, DefinitionScope } from "./comparison.js";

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

    private readonly raised: PairIndex;
    private readonly failures: RequirementFailures;

    constructor(
        types: owned<Uint32Vector>,
        bodies: owned<Uint32Vector>,
        raised: owned<PairIndex>,
        failures: owned<RequirementFailures>,
    ) {
        this.raised = move(raised);
        this.failures = move(failures);
        this.types = move(types);
        this.bodies = move(bodies);
    }

    private additional(node: uint32 | null, bit: uint32): boolean {
        return node !== null && this.raised.lookup(node, bit) !== null;
    }

    storedLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.storedLoan || this.additional(place.loanNode, 0);
        }
        return place.storedLoan || this.additional(place.loanNode, 0);
    }

    interfaceLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.interfaceLoan || this.additional(place.loanNode, 1);
        }
        return place.interfaceLoan || this.additional(place.loanNode, 1);
    }

    requirementFails(key: RequirementKey): boolean {
        return this.failures.member(key);
    }

    requirementCallFails(body: SelectedBody, ref: ExpressionRef): boolean {
        body.expression(ref);
        const key = body.id;
        return (
            is<Id<InstanceKey>>(key) &&
            is<Host>(body.domain) &&
            this.failures.call(this.bodies.at(key.position), ref.position)
        );
    }

    routine(id: InstanceId): InstanceId {
        return new Id<InstanceKey>(this.bodies.at(id.position));
    }

    layout(type: TypeId): TypeId {
        return new Id<TypeRow>(this.types.at(type.position));
    }
}

function solve(scope: DefinitionScope, types: owned<Partition>, bodies: owned<Partition>): Representatives {
    while (true) {
        const compare = new Comparison(scope, types.groups, bodies.groups);
        let pass = new Refinement();
        const fields = pass.split(types, compare, true);
        const calls = pass.split(bodies, compare, false);
        if (!pass.changed) {
            let failures = new RequirementFailures();
            const raised = familyLoans(scope.program, scope.selected, calls, scope.joinLoans, failures);
            return new Representatives(move(fields), move(calls), move(raised), move(failures));
        }
        types.groups = move(fields);
        bodies.groups = move(calls);
    }
}

export class Formal {
    readonly type: TypeId;
    readonly name: string | null;
    readonly contracts: IdList<TypeRow>;
    readonly complete: boolean;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.name = program.rows.parameterName(type);
        const facts = program.types.bounds.conditions(type);
        let contracts = new IdList<TypeRow>();
        let complete = true;
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            const shape = program.types.at(rowAt(facts, i).predicate).shape;
            if (is<Claim>(shape)) {
                contracts.append(shape.contract);
            } else {
                complete = false;
            }
        }
        this.contracts = move(contracts);
        this.complete = complete;
    }
}

function ownerOf(program: Program, subject: InstanceId | TypeId | DeclarationId): DeclarationId | null {
    if (is<Id<InstanceKey>>(subject)) {
        return program.rows.generic(subject);
    }
    if (is<Id<TypeRow>>(subject)) {
        const shape = program.types.at(subject).shape;
        if (is<SelfType>(shape)) {
            return shape.owner;
        }
        if (is<ClassType>(shape)) {
            return shape.declaration;
        }
        return is<InterfaceType>(shape) ? shape.declaration : null;
    }
    return subject;
}

// Preserve the selected sites. Definitions supplies the open expressions
// and calls, and the selected body supplies their closed witnesses.
export class OperationSites {
    readonly ends: List<End>;
    readonly copies: List<ExpressionRef>;
    readonly comparisons: List<ExpressionRef>;
    readonly calls: List<ExpressionRef>;

    constructor(body: SelectedBody) {
        let copies = createList<ExpressionRef>();
        let comparisons = createList<ExpressionRef>();
        let calls = createList<ExpressionRef>();
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            if (!row.reachable) {
                continue;
            }
            if (row.copied) {
                appendRow(copies, ref);
            }
            if (is<Compare<Use>>(row.kind)) {
                appendRow(comparisons, ref);
            } else if (is<Call<Use, Invocation>>(row.kind)) {
                appendRow(calls, ref);
            }
        }
        this.ends = body.endingUses();
        this.copies = move(copies);
        this.comparisons = move(comparisons);
        this.calls = move(calls);
    }
}

export class Definitions {
    private readonly scope: origins<DefinitionScope, program | selected>;
    readonly groups: Representatives;
    private readonly names: UnionNames;

    constructor(program: Program, selected: Selection, joinLoans: boolean) {
        const scope = new DefinitionScope(program, selected, joinLoans);
        this.groups = solve(scope, layouts(program, selected, scope.sources), candidates(program, selected));
        this.names = new UnionNames(program, selected);
        this.scope = move(scope);
    }

    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        let result = createList<Formal>();
        const owner = ownerOf(this.scope.program, subject);
        if (owner !== null) {
            for (let i: uint32 = 0; ; i += 1) {
                const type = this.scope.program.types.parameterAt(owner, i);
                if (type === null) {
                    break;
                }
                appendRow(result, new Formal(this.scope.program, type));
            }
        }
        return move(result);
    }

    contract(type: TypeId): borrow<StaticContract | null, this> {
        const owner = ownerOf(this.scope.program, type);
        return this.scope.program.rows.contract(owner);
    }

    result(id: InstanceId): TypeId | null {
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : open.result;
    }

    operations(id: InstanceId): OperationSites {
        return new OperationSites(this.scope.selected.body(id.position, new Host()));
    }

    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        return this.scope.selected.body(id.position, new Host()).binding(ref).declared;
    }

    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : open.expressions.at(ref.position);
    }

    private target(id: InstanceId, ref: ExpressionRef): InstanceKey | RequirementKey | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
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

    private shape(type: TypeId, kind: Kind): origins<SharedShape | null, this> {
        const source = this.scope.sources.at(type.position);
        return source === 0 || !this.scope.program.types.kind(type).same(kind)
            ? null
            : new SharedShape(this.scope.program, new Id<TypeRow>(source - 1));
    }

    union(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindUnion);
    }

    // The open record that this record comes from: Row<K, V> for { key: string, value: uint32 }.
    record(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindRecord);
    }

    unionName(type: TypeId): string {
        return this.names.name(this.scope.program, this.scope.selected, this.scope.sources, type);
    }

    arm(union: TypeId, member: TypeId): TypeId | null {
        return arm(this.scope.program.types, union, member);
    }

    // The keys separate, they never join. The member with the lowest rank represents its group.
    refine(
        layoutKeys: Uint32Vector,
        routineKeys: Uint32Vector,
        layoutRanks: Uint32Vector,
        routineRanks: Uint32Vector,
    ): Representatives {
        const types = this.scope.program.types.count();
        const bodies = this.scope.program.instances();
        if (
            layoutKeys.count() !== types ||
            layoutRanks.count() !== types ||
            routineKeys.count() !== bodies ||
            routineRanks.count() !== bodies
        ) {
            throw new Error("Expected one refinement key and rank per type and routine");
        }
        let layouts = new Partition(types);
        let routines = new Partition(bodies);
        let fields = new PairIndex();
        let calls = new PairIndex();
        for (let rank: uint32 = 0; layouts.members.count() < types; rank += 1) {
            for (let i: uint32 = 0; i < types; i += 1) {
                if (layoutRanks.at(i) === rank) {
                    layouts.include(fields, i, this.groups.layout(new Id<TypeRow>(i)).position, layoutKeys.at(i));
                }
            }
        }
        for (let rank: uint32 = 0; routines.members.count() < bodies; rank += 1) {
            for (let i: uint32 = 0; i < bodies; i += 1) {
                if (routineRanks.at(i) === rank) {
                    routines.include(calls, i, this.groups.routine(new Id<InstanceKey>(i)).position, routineKeys.at(i));
                }
            }
        }
        return solve(this.scope, move(layouts), move(routines));
    }
}
