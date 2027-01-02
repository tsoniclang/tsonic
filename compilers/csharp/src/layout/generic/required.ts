// The functions of an interface that a written body calls through its bound: rule.score() for a value of R. Each is one
// member of the policies, if all types that answer it agree on everything but their own type.
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { InterfaceType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { identity } from "../class.js";
import { AnswerSite, AppliedPolicies } from "./applied.js";
import { Composed, openArguments, OpenCall, writable } from "./contracts.js";
import { optionalPayload } from "@program/types/type-contents";

// A written body whose calls and types are read with the parameters in its scope.
export class Caller {
    readonly id: Id<InstanceKey>;
    readonly subject: Subject;
    readonly body: borrow<SelectedBody, body>;

    constructor(id: Id<InstanceKey>, subject: Subject, body: SelectedBody) {
        this.id = id;
        this.subject = subject;
        this.body = body;
    }
}

// Two types that are compared, or the two answers that declare them.
class Pair implements ImplicitlyCopyable {
    readonly left: TypeId;
    readonly right: TypeId;

    constructor(left: TypeId, right: TypeId) {
        this.left = left;
        this.right = right;
    }

    same(other: Pair): boolean {
        return this.left.same(other.left) && this.right.same(other.right);
    }
}

export class Required {
    // By contract and function: the number of the member.
    private rows: PairIndex;
    // By closed type and member: the function that answers.
    private answers: PairIndex;
    // The first function found for each member. It supplies what is the same for all of them.
    samples: Id<InstanceKey>[];
    // One for a member that the policies cannot have.
    private refused: Set<uint32>;
    // By member: the first call, if the interface has parameters that the caller names.
    private opens: (OpenCall | null)[];
    // The open bounds: the interface, then each argument that is a closed type.
    private patterns: PairIndex;
    private readonly composed: Composed;

    constructor(program: Program, selected: Selection, source: Definitions) {
        this.rows = new PairIndex();
        this.answers = new PairIndex();
        this.samples = [];
        this.refused = new Set<uint32>();
        this.opens = [];
        this.patterns = new PairIndex();
        this.composed = new Composed(program, selected, source);
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const body = selected.body(i, new Host());
            const caller = new Caller(id, routineSubject(program, selected, id), body);
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                this.add(program, selected, source, caller, body.expressionRef(j));
            }
        }
    }

    // Null if the body has to keep its closed types.
    member(program: Program, key: RequirementKey): uint32 | null {
        const contract = this.contract(program, key);
        const number = contract === null ? null : this.rows.lookup(contract, key.member.position);
        return number === null || this.refused.contains(number) ? null : number;
    }

    // The classes with parameters that answer, in the order of their types.
    applied(program: Program, selected: Selection, source: Definitions): AppliedPolicies {
        let result = new AppliedPolicies();
        for (let i: uint32 = 0; i < this.answers.count(); i += 1) {
            const member = this.answers.rightAt(i);
            if (!this.refused.contains(member)) {
                const type = new Id<TypeRow>(this.answers.leftAt(i));
                const site = new AnswerSite(type, member, new Id<InstanceKey>(this.answers.valueAt(i)));
                result.add(program, selected, source, site, this.opens[member]);
            }
        }
        return move(result);
    }

    // The call that names the parameters of this member. Null if it has only the own type.
    open(member: uint32): borrow<OpenCall | null, this> {
        return this.opens[member];
    }

    answer(type: TypeId, member: uint32): uint32 | null {
        return this.answers.lookup(type.position, member);
    }

    // The number of the bound. Rule<K, V> of one function is the same as Rule<A, B> of another one.
    private contract(program: Program, key: RequirementKey): uint32 | null {
        const head = program.types.at(key.contract).shape;
        if (!is<InterfaceType>(head) || !program.types.open(key.contract)) {
            return key.contract.position;
        }
        let at: uint32 = head.declaration.position;
        for (let i: uint32 = 0; i < head.actuals.count; i += 1) {
            const next = this.patterns.lookup(at, part(program, key, program.types.argument(head.actuals, i)));
            if (next === null) {
                return null;
            }
            at = next;
        }
        return at;
    }

    private pattern(this: mut<Required>, program: Program, key: RequirementKey): uint32 {
        const head = program.types.at(key.contract).shape;
        if (!is<InterfaceType>(head) || !program.types.open(key.contract)) {
            return key.contract.position;
        }
        let at: uint32 = head.declaration.position;
        for (let i: uint32 = 0; i < head.actuals.count; i += 1) {
            const next = firstPattern + this.patterns.count();
            at = this.patterns.insert(at, part(program, key, program.types.argument(head.actuals, i)), next) ?? next;
        }
        return at;
    }

    private add(
        this: mut<Required>,
        program: Program,
        selected: Selection,
        source: Definitions,
        caller: Caller,
        ref: ExpressionRef,
    ): void {
        const row = caller.body.expression(ref);
        const key = row.reachable ? source.requirement(caller.id, ref) : null;
        if (key === null) {
            return;
        }
        const target = instanceTarget(row.kind);
        const next = this.samples.len();
        const contract = this.pattern(program, key);
        const known = this.rows.insert(contract, key.member.position, next);
        const member = known ?? next;
        const position = caller.subject.position(program, key.owner);
        if (known === null) {
            let variables = openArguments(program, key);
            this.opens.push(variables.len() === 0 ? null : new OpenCall(caller.id, key, move(variables)));
        }
        if (
            target === null ||
            position === null ||
            key.actuals.count !== 0 ||
            !named(program, caller, key, this.composed)
        ) {
            if (known === null) {
                this.samples.push(caller.id);
            }
            this.refused.insert(member);
            return;
        }
        if (known === null) {
            this.samples.push(target);
        }
        const owner = caller.subject.actual(program, position);
        const prior = this.answers.insert(owner.position, member, target.position);
        const same = prior === null || prior === target.position;
        const open = this.opens[member] === null ? null : key.owner;
        const answers = new Answers(this.samples[member], target, key.signature, open);
        if (!same || !alike(program, selected, source, answers)) {
            this.refused.insert(member);
        }
    }
}

// Every open argument of the bound is one parameter of the caller, and the signature can be written with them.
function named(program: Program, caller: Caller, key: RequirementKey, composed: Composed): boolean {
    let seen = new Set<uint32>();
    for (const type of openArguments(program, key)) {
        const position = caller.subject.position(program, type);
        if (position === null || !seen.insert(position) || composed.has(program, caller.subject, type)) {
            return false;
        }
        if (optionalPayload(program, caller.subject.actual(program, position)) !== null) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < program.types.parameterCount(key.signature); i += 1) {
        if (!writable(program, program.types.parameterType(key.signature, i))) {
            return false;
        }
    }
    return writable(program, program.types.resultType(key.signature));
}

// An argument of an open bound: a closed type, the own type or another parameter.
function part(program: Program, key: RequirementKey, type: TypeId): uint32 {
    if (type.same(key.owner)) {
        return 1;
    }
    return program.types.open(type) ? 0 : type.position + 2;
}

const firstPattern: uint32 = 0x8000_0000;

// Two functions that answer, and the signature that the call names.
class Answers implements ImplicitlyCopyable {
    readonly first: Id<InstanceKey>;
    readonly second: Id<InstanceKey>;
    readonly signature: TypeId;
    // The own type in that signature. Null if the interface has no parameters.
    readonly owner: TypeId | null;

    constructor(first: Id<InstanceKey>, second: Id<InstanceKey>, signature: TypeId, owner: TypeId | null) {
        this.first = first;
        this.second = second;
        this.signature = signature;
        this.owner = owner;
    }

    // Whether the parameters of the interface decide this type.
    varies(program: Program, type: TypeId): boolean {
        const owner = this.owner;
        return owner !== null && program.types.open(type) && !type.same(owner);
    }
}

// Two answers have the same inputs and the same result, where each can name its own type and the parameters.
function alike(program: Program, selected: Selection, source: Definitions, answers: Answers): boolean {
    const first = answers.first;
    const second = answers.second;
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
    const own = new Pair(left.binding(mine).type, right.binding(other).type);
    if (identity(program, own.right) || !left.binding(mine).mode.same(right.binding(other).mode)) {
        return false;
    }
    const result = right.signature.result;
    const open = answers.varies(program, program.types.resultType(answers.signature));
    const kept = left.signature.result;
    if (
        !kept.mode.same(result.mode) ||
        ((kept.type.same(own.left) || open) && !kept.mode.owned()) ||
        (!open && !paired(program, source.result(second), new Pair(kept.type, result.type), own))
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const a = left.binding(rowAt(left.signature.parameters, i));
        const b = right.binding(rowAt(right.signature.parameters, i));
        const other = answers.varies(program, program.types.parameterType(answers.signature, i));
        if (!a.mode.same(b.mode) || (!other && !paired(program, b.declared, new Pair(a.type, b.type), own))) {
            return false;
        }
    }
    return true;
}

function paired(program: Program, declared: TypeId | null, types: Pair, own: Pair): boolean {
    if (types.same(own)) {
        return true;
    }
    return types.left.same(types.right) && (declared === null || !program.types.open(declared));
}
