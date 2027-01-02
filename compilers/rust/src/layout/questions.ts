import type { Provider } from "@program/targets/needs/range";
import type { TestAnswer } from "@program/targets/needs/answers";
import { PairIndex } from "@base/identity/pair-index";
import { type List, rowAt, rowCount } from "@platform/list";
import type { InstanceKey } from "@core/storage/key";
import type { EndPlan } from "./ends.js";
import type { Requirements } from "@program/targets/needs/carry";
import type { InstanceId } from "@core/storage/key";
import type { OverloadKey } from "@core/storage/key";
import { overloadSelector } from "@program/targets/needs/need";
import { Id } from "@base/identity/id";
import { is, move, type ImplicitlyCopyable, type borrow, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Choice, type Fact, type Need } from "@program/targets/needs/need";
import type { Needs } from "@program/targets/needs/sites";
import { ClassType, InterfaceType, Fields, Variable, type TypeId } from "@types/rows/type-rows";

export function question(program: Program, declared: Needs, index: uint32): TypeId | null {
    const need = declared.at(new Id<Need>(index));
    const fact: borrow<Fact> = need.fact;
    if (!is<Choice>(fact) || fact.disposal || !is<Variable>(program.types.at(need.subject).shape)) {
        return null;
    }
    const predicate = declared.test(fact.test).predicate;
    if (predicate === null || program.types.open(predicate)) {
        return null;
    }
    const condition = program.types.at(predicate).shape;
    return is<Fields>(condition) ? condition.record : null;
}

// An overload may dispatch on a borrowed scalar only if the selector
// never supplies an owned input, a writable place or the result.
export function readSelector(program: Program, key: OverloadKey): boolean {
    if ((overloadSelector(program, key, null) ?? 1) === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.parameterCount(key.signature); i += 1) {
        if ((overloadSelector(program, key, i) ?? 1) === 0 && !program.types.parameterAccess(key.signature, i).read()) {
            return false;
        }
    }
    return true;
}

// One verified operation per disposal site. A task's own close effect
// never contributes to an ordinary end, since the driver takes the task.
export class Disposals {
    private readonly tasks: PairIndex;
    private readonly failing: PairIndex;
    private readonly contexts: PairIndex;
    constructor(program: Program, requirements: Requirements, ends: EndPlan) {
        let tasks = new PairIndex();
        let failing = new PairIndex();
        let contexts = new PairIndex();
        const rows = requirements.supplied();
        const needs = requirements.declared();
        for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
            const row = rowAt(rows, i);
            const answer: borrow<TestAnswer | null> = row.test;
            const index = row.need.position;
            if (answer === null || index >= needs.count() || row.excluded !== null || program.types.open(row.term)) {
                continue;
            }
            const fact: borrow<Fact> = needs.at(row.need).fact;
            if (!is<Choice>(fact) || !fact.disposal) {
                continue;
            }
            const detach = answer.constant;
            if (detach !== null && detach) {
                tasks.insert(index, 0, 1);
            } else if (detach !== null && !detach && ends.releasing.throws(row.term)) {
                failing.insert(index, 0, 1);
            }
        }
        if (ends.selection.facts.driver.executor !== null) {
            const groups = requirements.groups();
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (ends.selection.facts.index.body(i)) {
                    const group = groups.instance(new Id<InstanceKey>(i));
                    contexts.insert(group.position, ends.selection.facts.needsExecutor(i) ? 1 : 0, 1);
                }
            }
        }
        this.tasks = move(tasks);
        this.failing = move(failing);
        this.contexts = move(contexts);
    }

    any(): boolean {
        return this.tasks.count() !== 0;
    }

    transfers(index: uint32): boolean {
        return this.tasks.lookup(index, 0) !== null;
    }

    fails(index: uint32): boolean {
        return this.failing.lookup(index, 0) !== null;
    }

    driven(group: InstanceId): boolean {
        return this.contexts.lookup(group.position, 1) !== null;
    }
    conditional(group: InstanceId): boolean {
        return this.contexts.lookup(group.position, 0) !== null && this.contexts.lookup(group.position, 1) !== null;
    }
}

export class WitnessReceiver implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly family: uint32 | null;
    constructor(type: TypeId, family: uint32 | null) {
        this.type = type;
        this.family = family;
    }
}

export function receiverFamily(
    program: Program,
    receiver: TypeId,
    target: InstanceId,
    role: TypeId,
    declared: List<Provider>,
): uint32 | null {
    const application = program.instance(target).application;
    const owner = application.owner;
    const head = program.types.at(receiver).shape;
    if (owner === null || application.actuals.count !== 0 || !is<ClassType>(head) || head.actuals.count === 0) {
        return null;
    }
    const selected = program.types.at(owner).shape;
    const contract = program.types.at(role).shape;
    if (
        !is<ClassType>(selected) ||
        !head.declaration.same(selected.declaration) ||
        program.classLayout(receiver) === null ||
        !is<InterfaceType>(contract)
    ) {
        return null;
    }
    if (contract.actuals.count === 0) {
        return head.declaration.position;
    }
    for (let i: uint32 = 0; i < rowCount(declared); i += 1) {
        const provider = rowAt(declared, i);
        const offered = provider.contract;
        const source = program.types.at(provider.receiver).shape;
        if (
            provider.method !== null &&
            offered !== null &&
            !program.types.open(offered) &&
            offered.same(role) &&
            is<ClassType>(source) &&
            source.declaration.same(head.declaration) &&
            program.types.open(provider.receiver)
        ) {
            return head.declaration.position;
        }
    }
    return null;
}
