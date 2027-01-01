// The functions of an interface that a written body calls through its bound: rule.score() for a value of R. Each is one
// member of the policies, if all types that answer it agree on everything but their own type.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { identity } from "../class.js";

export class Required {
    // By contract and function: the number of the member.
    private rows: PairIndex;
    // By closed type and member: the function that answers.
    private answers: PairIndex;
    // The first function found for each member. It supplies what is the same for all of them.
    samples: Id<InstanceKey>[];
    // One for a member that the policies cannot have.
    private refused: Set<uint32>;
    private readonly types: uint32;

    constructor(program: Program, selected: Selection, source: Definitions) {
        this.rows = new PairIndex();
        this.answers = new PairIndex();
        this.samples = [];
        this.refused = new Set<uint32>();
        this.types = program.types.count();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const body = selected.body(i, new Host());
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                const ref = body.expressionRef(j);
                const row = body.expression(ref);
                const key = row.reachable ? source.requirement(id, ref) : null;
                if (key !== null) {
                    this.add(program, selected, source, id, key, instanceTarget(row.kind));
                }
            }
        }
    }

    // Null if the body has to keep its closed types.
    member(program: Program, key: RequirementKey): uint32 | null {
        const number = this.rows.lookup(this.contract(program, key), key.member.position);
        return number === null || this.refused.contains(number) ? null : number;
    }

    answer(type: TypeId, member: uint32): uint32 | null {
        return this.answers.lookup(type.position, member);
    }

    // The contract of one function can name the parameter of another one: Equal<K>.
    private contract(program: Program, key: RequirementKey): uint32 {
        return program.types.open(key.contract) ? this.types : key.contract.position;
    }

    private add(
        this: mut<Required>,
        program: Program,
        selected: Selection,
        source: Definitions,
        caller: Id<InstanceKey>,
        key: RequirementKey,
        target: Id<InstanceKey> | null,
    ): void {
        const next = this.samples.len();
        const contract = this.contract(program, key);
        const known = this.rows.insert(contract, key.member.position, next);
        const member = known ?? next;
        const position = routineSubject(program, selected, caller).position(program, key.owner);
        if (target === null || position === null || key.actuals.count !== 0) {
            if (known === null) {
                this.samples.push(caller);
            }
            this.refused.insert(member);
            return;
        }
        if (known === null) {
            this.samples.push(target);
        }
        const owner = routineSubject(program, selected, caller).actual(program, position);
        const prior = this.answers.insert(owner.position, member, target.position);
        const same = prior === null || prior === target.position;
        if (!same || !alike(program, selected, source, this.samples[member], target)) {
            this.refused.insert(member);
        }
    }
}

// Two answers have the same inputs and the same result, where each can name its own type.
function alike(
    program: Program,
    selected: Selection,
    source: Definitions,
    first: Id<InstanceKey>,
    second: Id<InstanceKey>,
): boolean {
    if (selected.facts.needsExecutor(second.position) || !selected.facts.index.body(second.position)) {
        return false;
    }
    const left = selected.body(first.position, new Host());
    const right = selected.body(second.position, new Host());
    const mine = left.signature.receiver;
    const other = right.signature.receiver;
    const count = rowCount(right.signature.parameters);
    if (mine === null || other === null || rowCount(left.signature.parameters) !== count) {
        return false;
    }
    const own = left.binding(mine).type;
    const its = right.binding(other).type;
    if (identity(program, its) || !left.binding(mine).mode.same(right.binding(other).mode)) {
        return false;
    }
    const result = right.signature.result;
    const kept = left.signature.result;
    if (
        !kept.mode.same(result.mode) ||
        (kept.type.same(own) && !kept.mode.owned()) ||
        !paired(program, source.result(second), kept.type, result.type, own, its)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const a = left.binding(rowAt(left.signature.parameters, i));
        const b = right.binding(rowAt(right.signature.parameters, i));
        if (!a.mode.same(b.mode) || !paired(program, b.declared, a.type, b.type, own, its)) {
            return false;
        }
    }
    return true;
}

function paired(
    program: Program,
    declared: TypeId | null,
    first: TypeId,
    second: TypeId,
    own: TypeId,
    its: TypeId,
): boolean {
    if (first.same(own) && second.same(its)) {
        return true;
    }
    return first.same(second) && (declared === null || !program.types.open(declared));
}
