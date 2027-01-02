import { kindArray, kindList, kindSlice } from "../../../types/domains/domains.js";
import { scalarCount, scalarKind, ScalarSet } from "../../../types/builtins/open-numbers.js";
import type { Needs, Question } from "./sites.js";
import { NumericOperation, StringJoin, type PrimitiveWitness } from "../../../types/domains/operators.js";
import type { TransferCapability } from "../../../names/declarations/standard.js";
import { arithmeticFails } from "../../../types/builtins/faults.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Arena } from "../../../base/identity/arena.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { RequirementKey, OverloadKey } from "../../../core/storage/key.js";
import type { DeclarationId, Declaration } from "../../../names/declarations/declaration.js";
import type { StaticContract, MemberProof, OverloadProof } from "../../rows/program.js";
import type { Program } from "../../rows/program.js";
import { type Fact, Call, Choice, Copy, End, type Need, type NeedId } from "./need.js";
import { IdList } from "../../../base/identity/list.js";
import {
    Error,
    is,
    type borrow,
    type mut,
    type ImplicitlyCopyable,
    move,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { type List, createList, rowAt, rowCount, appendRow, popRow } from "../../../platform/list.js";
import {
    BaseSet,
    Primitive,
    ClassType,
    RecordType,
    UnionType,
    LibraryType,
    Either,
    StaticValue,
    StaticCalculation,
    Capability,
    Variable,
    SelfType,
    Claim,
    Equal,
    InterfaceType,
    Together,
    type TypeId,
    type PassingMode,
    ownedPassing,
    readPassing,
    type TypeRow,
    type TypeRange,
} from "../../../types/rows/type-rows.js";

export const effectNever: uint32 = 0;
export const effectAlways: uint32 = 1;
export const effectDiffers: uint32 = 2;

export class Contract {
    readonly receiver: PassingMode | null;
    readonly inputs: List<PassingMode>;
    readonly lendsReceiver: boolean;
    readonly keepsReceiver: boolean;
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(receiver: PassingMode | null, inputs: owned<List<PassingMode>>, loans: Loans, effects: MemberEffects) {
        this.receiver = receiver;
        this.inputs = move(inputs);
        this.lendsReceiver = loans.lends;
        this.keepsReceiver = loans.keeps;
        this.fails = effects.fails;
        this.waits = effects.waits;
        this.executor = effects.executor;
    }
}

export class Loans implements ImplicitlyCopyable {
    readonly lends: boolean;
    readonly keeps: boolean;
    constructor(lends: boolean, keeps: boolean) {
        this.lends = lends;
        this.keeps = keeps;
    }
}

export class MemberEffects implements ImplicitlyCopyable {
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(fails: uint32, waits: uint32, executor: uint32) {
        this.fails = fails;
        this.waits = waits;
        this.executor = executor;
    }
}

export class CallRange implements ImplicitlyCopyable {
    readonly expands: boolean;
    constructor(expands: boolean) {
        this.expands = expands;
    }
}

export type DeclaredResult = OverloadProof | MemberProof | PrimitiveWitness | boolean | null;

export class Provider implements ImplicitlyCopyable {
    readonly receiver: TypeId;
    readonly contract: TypeId | null;
    readonly method: DeclarationId | null;
    constructor(receiver: TypeId, contract: TypeId | null, method: DeclarationId | null) {
        this.receiver = receiver;
        this.contract = contract;
        this.method = method;
    }
}

export class DeclaredAnswer implements ImplicitlyCopyable {
    readonly term: TypeId;
    readonly result: DeclaredResult;
    constructor(term: TypeId, result: DeclaredResult) {
        this.term = term;
        this.result = result;
    }
}

export class Range {
    readonly bounds: IdList<TypeRow>;
    readonly answers: List<DeclaredAnswer>;
    readonly types: IdList<TypeRow>;
    readonly every: boolean;
    readonly uniform: boolean;
    readonly memberProved: boolean;
    readonly contract: Contract | null;
    readonly expands: boolean;
    constructor(
        bounds: owned<IdList<TypeRow>>,
        answers: owned<List<DeclaredAnswer>>,
        types: owned<IdList<TypeRow>>,
        every: boolean,
        uniform: boolean,
        memberProved: boolean,
        contract: owned<Contract | null>,
        call: CallRange,
    ) {
        this.bounds = move(bounds);
        this.answers = move(answers);
        this.types = move(types);
        this.every = every;
        this.uniform = uniform;
        this.memberProved = memberProved;
        this.contract = move(contract);
        this.expands = call.expands;
    }
}

export function interfaceOf(program: Program, bound: TypeId): InterfaceType | null {
    const condition = program.types.at(bound).shape;
    if (is<InterfaceType>(condition)) {
        return condition;
    }
    if (!is<Claim>(condition)) {
        return null;
    }
    const shape = program.types.at(condition.contract).shape;
    return is<InterfaceType>(shape) ? shape : null;
}

function conditions(program: Program, subject: TypeId, required: RequirementKey | null): IdList<TypeRow> {
    const facts = program.types.bounds.conditions(subject);
    let bounds = new IdList<TypeRow>();
    let stack = new IdList<TypeRow>();
    let seen = new PairIndex();
    for (let i = rowCount(facts); i > 0; i -= 1) {
        stack.append(rowAt(facts, i - 1).predicate);
    }
    let already = false;
    while (stack.count() !== 0) {
        const bound = stack.pop();
        if (seen.insert(bound.position, 0, 0) !== null) {
            continue;
        }
        const shape = program.types.at(bound).shape;
        if (is<Together>(shape)) {
            for (let i = shape.terms.count; i > 0; i -= 1) {
                stack.append(program.types.argument(shape.terms, i - 1));
            }
        } else {
            if (
                required !== null &&
                (bound.same(required.contract) || (is<Claim>(shape) && shape.contract.same(required.contract)))
            ) {
                already = true;
            }
            bounds.append(bound);
        }
    }
    // A true edge can prove a member for this observed value only. Its
    // RequirementKey carries that contract even without a global assumption.
    if (required !== null && !already) {
        bounds.append(required.contract);
    }
    return move(bounds);
}

// A closed mismatch is impossible. An open mismatch can restrict a
// declaration further, so retain it without claiming uniformity.
function match(program: Program, declared: TypeRange, asked: TypeRange): uint32 {
    if (declared.count !== asked.count) {
        return 0;
    }
    let rank: uint32 = 1;
    for (let i: uint32 = 0; i < asked.count; i += 1) {
        const given = program.types.argument(declared, i);
        const expected = program.types.argument(asked, i);
        if (!given.same(expected)) {
            if (!program.types.open(given) && !program.types.open(expected)) {
                return 0;
            }
            rank = 2;
        }
    }
    return rank;
}

function addEffect(old: uint32 | null, next: boolean | null): uint32 {
    const value = next === null ? effectDiffers : next ? effectAlways : effectNever;
    return old === null || old === value ? value : effectDiffers;
}

class Alternatives {
    private fails: uint32 | null;
    private waits: uint32 | null;
    private executor: uint32 | null;
    private methods: boolean;

    constructor() {
        this.fails = null;
        this.waits = null;
        this.executor = null;
        this.methods = true;
    }

    memberProved(): boolean {
        return this.fails !== null && this.methods;
    }

    primitive(this: mut<Alternatives>, fails: boolean): void {
        this.methods = false;
        this.fails = addEffect(this.fails, fails);
        this.waits = addEffect(this.waits, false);
        this.executor = addEffect(this.executor, false);
    }

    add(this: mut<Alternatives>, program: Program, method: MemberProof | null, member: boolean): void {
        this.methods = this.methods && member && method !== null;
        this.fails = addEffect(this.fails, method === null ? null : program.rows.failure(method.method));
        this.waits = addEffect(this.waits, method === null ? null : method.waits);
        this.executor = addEffect(this.executor, method === null ? null : method.executor);
    }

    contract(program: Program, signature: TypeId, receiver: PassingMode | null): Contract {
        let inputs = createList<PassingMode>();
        for (let i: uint32 = 0; i < program.types.parameterCount(signature); i += 1) {
            appendRow(inputs, program.types.parameterAccess(signature, i));
        }
        const result = program.types.resultBinding(signature);
        let lends = false;
        let keeps = false;
        if (receiver !== null) {
            for (let i: uint32 = 0; i < result.count(); i += 1) {
                const origin = result.at(i);
                if (origin.parameter === null) {
                    lends = true;
                    keeps = keeps || origin.carried || origin.stored !== null;
                }
            }
        }
        const effects = new MemberEffects(
            this.fails ?? effectDiffers,
            this.waits ?? effectDiffers,
            this.executor ?? effectDiffers,
        );
        return new Contract(receiver, move(inputs), new Loans(lends, keeps), effects);
    }
}

// Index the claims once. Source order is retained within each contract.
// Distinct applications of a function never enter this index.
class Implementations {
    private readonly byContract: PairIndex;
    private readonly counts: Uint32Vector;

    constructor(program: Program) {
        let counts = new Uint32Vector(0xffff_ffff);
        let byContract = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(program.rows.implementations); i += 1) {
            const item = rowAt(program.rows.implementations, i);
            const owner = item.contract.position;
            if (owner >= counts.count()) {
                counts.extend(owner + 1);
            }
            const number = counts.at(owner);
            byContract.insert(owner, number, i);
            counts.replace(owner, number + 1);
        }
        this.byContract = move(byContract);
        this.counts = move(counts);
    }

    count(id: DeclarationId): uint32 {
        return id.position >= this.counts.count() ? 0 : this.counts.at(id.position);
    }

    at(id: DeclarationId, index: uint32): uint32 {
        const result = this.byContract.lookup(id.position, index);
        if (result === null) {
            throw new Error("Missing declared implementation");
        }
        return result;
    }
}

export function memberPosition(program: Program, required: RequirementKey): uint32 {
    const role = interfaceOf(program, required.contract);
    if (role === null) {
        throw new Error("A member needs an interface contract");
    }
    const contract: borrow<StaticContract | null> = program.rows.contract(role.declaration);
    if (contract !== null) {
        for (let i: uint32 = 0; i < rowCount(contract.members); i += 1) {
            if (rowAt(contract.members, i).declaration.same(required.member)) {
                return i;
            }
        }
    }
    throw new Error("Member missing from its declared contract");
}

// Open alternatives can coincide after substitution. A failed comparison
// with such a term proves nothing about a closed candidate.
function testResult(program: Program, type: TypeId, question: Question): boolean | null {
    const predicate = question.predicate;
    if (predicate !== null) {
        const shape = program.types.at(predicate).shape;
        if (is<Capability>(shape) && !program.types.open(type)) {
            const grant = shape.declaration.transferRequirement();
            return grant === null ? null : permits(program, type, grant);
        }
        return null;
    }
    let unknown = program.types.open(type);
    for (let i: uint32 = 0; i < question.alternatives.count(); i += 1) {
        const other = question.alternatives.at(i);
        if (type.same(other)) {
            return true;
        }
        unknown = unknown || program.types.open(other);
    }
    return unknown || question.alternatives.count() === 0 ? null : false;
}

class Admitted {
    private seen: PairIndex;
    private recorded: PairIndex;
    branches: List<DeclaredAnswer>;
    private answers: PairIndex;
    private uniform: boolean;
    types: IdList<TypeRow>;

    constructor() {
        this.seen = new PairIndex();
        this.recorded = new PairIndex();
        this.branches = createList<DeclaredAnswer>();
        this.answers = new PairIndex();
        this.uniform = true;
        this.types = new IdList<TypeRow>();
    }

    name(this: mut<Admitted>, type: TypeId): void {
        if (this.seen.insert(type.position, 0, 0) === null) {
            this.types.append(type);
        }
    }

    record(this: mut<Admitted>, term: TypeId, result: DeclaredResult): void {
        this.name(term);
        this.recorded.insert(term.position, 0, 1);
        appendRow(this.branches, new DeclaredAnswer(term, result));
    }

    finish(this: mut<Admitted>, program: Program, test: Question | null): void {
        if (test !== null) {
            for (let i: uint32 = 0; i < test.alternatives.count(); i += 1) {
                this.name(test.alternatives.at(i));
            }
        }
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const type = this.types.at(i);
            if (this.recorded.lookup(type.position, 0) === null) {
                const answer = test === null ? null : testResult(program, type, test);
                appendRow(this.branches, new DeclaredAnswer(type, answer));
            }
        }
    }

    include(this: mut<Admitted>, type: TypeId, bound: uint32, exact: boolean): void {
        this.name(type);
        if (this.answers.insert(type.position, bound, 0) !== null || !exact) {
            this.uniform = false;
        }
    }

    complete(count: uint32): boolean {
        if (!this.uniform || count === 0 || this.types.count() === 0) {
            return false;
        }
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            for (let j: uint32 = 0; j < count; j += 1) {
                if (this.answers.lookup(this.types.at(i).position, j) === null) {
                    return false;
                }
            }
        }
        return true;
    }
}

// Match one declared operator slot. Self may occur as the default
// argument of the interface as well as directly in its signature.
function operandRank(program: Program, owner: InterfaceType, term: TypeId, receiver: TypeId, offered: TypeId): uint32 {
    let expected = term;
    const shape = program.types.at(term).shape;
    if (is<Variable>(shape) && shape.declaration.same(owner.declaration) && shape.position < owner.actuals.count) {
        expected = program.types.argument(owner.actuals, shape.position);
    }
    if (is<SelfType>(program.types.at(expected).shape)) {
        expected = receiver;
    }
    if (expected.same(offered)) {
        return 1;
    }
    return program.types.open(expected) || program.types.open(offered) ? 2 : 0;
}

function operatorRank(
    program: Program,
    owner: InterfaceType,
    signature: TypeId,
    left: TypeId,
    right: TypeId,
    result: TypeId,
): uint32 {
    const a = operandRank(program, owner, program.types.parameterType(signature, 0), left, left);
    const b = operandRank(program, owner, program.types.parameterType(signature, 1), left, right);
    const c = operandRank(program, owner, program.types.resultType(signature), left, result);
    if (a === 0 || b === 0 || c === 0) {
        return 0;
    }
    return a === 1 && b === 1 && c === 1 ? 1 : 2;
}

function permits(program: Program, type: TypeId, grant: TransferCapability): boolean {
    return grant.implicit() ? program.implicit(type) : program.copies(type);
}

function operators(
    program: Program,
    owner: InterfaceType,
    bound: uint32,
    bounds: IdList<TypeRow>,
    admitted: mut<Admitted>,
    effects: mut<Alternatives>,
    asked: boolean,
): void {
    const declared = program.rows.contract(owner.declaration);
    if (declared === null || rowCount(declared.members) !== 1) {
        return;
    }
    const member = rowAt(declared.members, 0);
    const op = member.operator;
    if (op === null || program.types.parameterCount(member.signature) !== 2) {
        return;
    }
    for (let i: uint32 = 0; i < scalarCount; i += 1) {
        const kind = scalarKind(i);
        const set = ScalarSet.member(kind);
        if (set === null || !set.supplies(op)) {
            continue;
        }
        const type = program.types.existingPrimitive(kind);
        const rank = operatorRank(program, owner, member.signature, type, type, type);
        if (rank === 0) {
            continue;
        }
        let accepted = true;
        for (let k: uint32 = 0; k < bounds.count(); k += 1) {
            const condition = program.types.at(bounds.at(k)).shape;
            if (is<Capability>(condition)) {
                const grant = condition.declaration.transferRequirement();
                if (grant !== null) {
                    accepted = accepted && permits(program, type, grant);
                }
            }
        }
        if (!accepted) {
            continue;
        }
        admitted.include(type, bound, rank === 1);
        if (asked) {
            const domain = kind.domain();
            if (domain === null) {
                effects.primitive(false);
                admitted.record(type, new StringJoin());
            } else {
                const operation = NumericOperation.select(op, domain);
                effects.primitive(arithmeticFails(operation, null));
                admitted.record(type, operation);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(program.rows.operators); i += 1) {
        const candidate = rowAt(program.rows.operators, i);
        if (!candidate.operator.same(op)) {
            continue;
        }
        const signature = program.rows.declaredSignature(candidate.proof.method).type;
        const left = program.types.parameterType(signature, 0);
        const rank = operatorRank(
            program,
            owner,
            member.signature,
            left,
            program.types.parameterType(signature, 1),
            program.types.resultType(signature),
        );
        if (rank !== 0) {
            admitted.include(left, bound, rank === 1 && !program.types.open(signature));
            if (asked) {
                effects.add(program, candidate.proof, false);
                admitted.record(left, candidate.proof);
            }
        }
    }
}

// An effect is ruled out by a proof about the declaration, never by a sample of uses.
class EndRisk implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly executor: boolean;

    constructor(fails: boolean, executor: boolean) {
        this.fails = fails;
        this.executor = executor;
    }

    join(other: EndRisk): EndRisk {
        return new EndRisk(this.fails || other.fails, this.executor || other.executor);
    }

    restrict(other: EndRisk): EndRisk {
        return new EndRisk(this.fails && other.fails, this.executor && other.executor);
    }

    effects(): MemberEffects {
        const failure: uint32 = this.fails ? effectDiffers : effectNever;
        const caller: uint32 = this.executor ? effectDiffers : effectNever;
        return new MemberEffects(failure, effectNever, caller);
    }
}

const plainEnd = new EndRisk(false, false);
const unknownEnd = new EndRisk(true, true);

class EndScope {
    readonly owner: DeclarationId;
    readonly inputs: List<EndRisk>;
    constructor(owner: DeclarationId, inputs: owned<List<EndRisk>>) {
        this.owner = owner;
        this.inputs = move(inputs);
    }

    same(owner: DeclarationId, inputs: List<EndRisk>): boolean {
        if (!owner.same(this.owner) || rowCount(inputs) !== rowCount(this.inputs)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            const a = rowAt(inputs, i);
            const b = rowAt(this.inputs, i);
            if (a.fails !== b.fails || a.executor !== b.executor) {
                return false;
            }
        }
        return true;
    }
}

class EndProof {
    private readonly program: borrow<Program, program>;
    private readonly index: borrow<Implementations, index>;
    private scopes: List<EndScope>;
    private parameters: IdList<TypeRow>;

    constructor(program: Program, index: Implementations) {
        this.program = program;
        this.index = index;
        this.scopes = createList<EndScope>();
        this.parameters = new IdList<TypeRow>();
    }

    private parameter(this: mut<EndProof>, type: TypeId, slot: Variable): EndRisk {
        for (let i = rowCount(this.scopes); i > 0; i -= 1) {
            const scope = rowAt(this.scopes, i - 1);
            if (scope.owner.same(slot.declaration) && slot.position < rowCount(scope.inputs)) {
                return rowAt(scope.inputs, slot.position);
            }
        }
        if (this.program.implicit(type)) {
            return plainEnd;
        }
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (type.same(this.parameters.at(i))) {
                return unknownEnd;
            }
        }
        this.parameters.append(type);
        const bounds = conditions(this.program, type, null);
        let answer = unknownEnd;
        for (let i: uint32 = 0; i < bounds.count(); i += 1) {
            answer = answer.restrict(this.of(bounds.at(i)));
        }
        this.parameters.pop();
        return answer;
    }

    private alternatives(this: mut<EndProof>, terms: TypeRange): EndRisk {
        let answer = plainEnd;
        for (let i: uint32 = 0; i < terms.count; i += 1) {
            const term = this.program.types.argument(terms, i);
            answer = answer.join(this.of(term));
        }
        return terms.count === 0 ? unknownEnd : answer;
    }

    private providers(this: mut<EndProof>, role: InterfaceType): EndRisk {
        let answer = plainEnd;
        let found = false;
        for (let i: uint32 = 0; i < this.index.count(role.declaration); i += 1) {
            const at = this.index.at(role.declaration, i);
            const item = rowAt(this.program.rows.implementations, at);
            if (match(this.program, item.actuals, role.actuals) !== 0) {
                const receiver = item.receiver;
                found = true;
                answer = answer.join(this.of(receiver));
            }
        }
        return found ? answer : unknownEnd;
    }

    private nominal(this: mut<EndProof>, shape: ClassType): EndRisk {
        const owner = shape.declaration;
        const fields = this.program.rows.fieldOwners.lookup(owner.position, 0);
        if (fields === null) {
            return unknownEnd;
        }
        let inputs = createList<EndRisk>();
        for (let i: uint32 = 0; i < shape.actuals.count; i += 1) {
            const type = this.program.types.argument(shape.actuals, i);
            appendRow(inputs, this.of(type));
        }
        for (let i: uint32 = 0; i < rowCount(this.scopes); i += 1) {
            if (rowAt(this.scopes, i).same(owner, inputs)) {
                return plainEnd;
            }
        }
        appendRow(this.scopes, new EndScope(owner, move(inputs)));
        const hook = this.program.rows.hook(owner);
        let answer =
            hook === null
                ? plainEnd
                : new EndRisk(this.program.rows.failure(hook.method) ?? true, hook.executor ?? true);
        const count = rowCount(rowAt(this.program.rows.fieldDeclarations, fields));
        for (let i: uint32 = 0; i < count; i += 1) {
            const field = rowAt(rowAt(this.program.rows.fieldDeclarations, fields), i);
            if (field.content.owned()) {
                const type = field.type;
                answer = answer.join(this.of(type));
            }
        }
        popRow(this.scopes);
        return answer;
    }

    of(this: mut<EndProof>, type: TypeId): EndRisk {
        const shape = this.program.types.at(type).shape;
        if (is<Variable>(shape)) {
            return this.parameter(type, shape);
        }
        if (is<Primitive | StaticValue | StaticCalculation>(shape)) {
            return plainEnd;
        }
        if (is<ClassType>(shape)) {
            return this.nominal(shape);
        }
        if (is<RecordType>(shape)) {
            let answer = plainEnd;
            const count = shape.fields.count;
            for (let i: uint32 = 0; i < count; i += 1) {
                if (this.program.types.fieldAccess(type, i).owned()) {
                    const part = this.program.types.argument(type, i);
                    answer = answer.join(this.of(part));
                }
            }
            return answer;
        }
        if (is<UnionType>(shape)) {
            return this.alternatives(shape.alternatives);
        }
        if (is<BaseSet>(shape)) {
            return this.alternatives(shape.members);
        }
        if (is<Equal>(shape)) {
            return this.of(shape.expected);
        }
        if (is<Either>(shape)) {
            return this.alternatives(shape.terms);
        }
        const role = interfaceOf(this.program, type);
        if (role !== null) {
            return this.providers(role);
        }
        if (!is<LibraryType>(shape)) {
            return unknownEnd;
        }
        const kind = this.program.types.kind(type);
        if (kind.same(kindList) || kind.same(kindArray)) {
            const element = this.program.types.argument(type, 0);
            return this.of(element);
        }
        return kind.same(kindSlice) ? plainEnd : unknownEnd;
    }
}

function declaredRange(
    program: Program,
    index: Implementations,
    bounds: owned<IdList<TypeRow>>,
    required: RequirementKey | null,
    overload: OverloadKey | null,
    release: MemberEffects | null,
    question: Question | null,
    copyEffect: uint32 | null,
    call: CallRange,
): Range {
    let admitted = new Admitted();
    const role = required === null ? null : interfaceOf(program, required.contract);
    const member = required === null ? null : memberPosition(program, required);
    let effects = new Alternatives();
    for (let i: uint32 = 0; i < bounds.count(); i += 1) {
        const condition = bounds.at(i);
        const shape = program.types.at(condition).shape;
        if (is<Equal>(shape)) {
            admitted.include(shape.expected, i, true);
        } else if (is<BaseSet>(shape)) {
            for (let j: uint32 = 0; j < shape.members.count; j += 1) {
                admitted.include(program.types.argument(shape.members, j), i, true);
            }
        }
        const owner = interfaceOf(program, condition);
        if (owner === null) {
            continue;
        }
        // The required contract is present even when another bound asks the
        // same interface with different arguments. Only its own slot counts.
        const asked =
            role !== null &&
            owner.declaration.same(role.declaration) &&
            match(program, owner.actuals, role.actuals) === 1;
        operators(program, owner, i, bounds, admitted, effects, asked);
        for (let j: uint32 = 0; j < index.count(owner.declaration); j += 1) {
            const item = rowAt(program.rows.implementations, index.at(owner.declaration, j));
            const rank = match(program, item.actuals, owner.actuals);
            if (rank === 0) {
                continue;
            }
            let exact = rank === 1;
            for (let k: uint32 = 0; k < rowCount(item.methods); k += 1) {
                exact = exact && rowAt(item.methods, k) !== null;
            }
            admitted.include(item.receiver, i, exact);
            if (member !== null && asked) {
                const witness = rowAt(item.methods, member);
                effects.add(program, witness, true);
                admitted.record(item.receiver, witness);
            }
        }
    }
    let contract: Contract | null = null;
    if (role !== null && member !== null) {
        const declared = program.rows.contract(role.declaration);
        if (declared === null) {
            throw new Error("No contract for a bound call");
        }
        const method = rowAt(declared.members, member);
        contract = effects.contract(program, method.signature, method.receiver);
    } else if (copyEffect !== null) {
        let inputs = createList<PassingMode>();
        appendRow(inputs, readPassing);
        contract = new Contract(
            null,
            move(inputs),
            new Loans(false, false),
            new MemberEffects(copyEffect, effectNever, copyEffect),
        );
    } else if (release !== null) {
        let inputs = createList<PassingMode>();
        appendRow(inputs, ownedPassing);
        contract = new Contract(null, move(inputs), new Loans(false, false), release);
    } else if (overload !== null) {
        const proof = program.rows.overloadSites.lookup(overload.site.position, overload.signature.position);
        if (proof === null) {
            throw new Error("Missing declared scalar alternatives");
        }
        const alternatives = rowAt(program.rows.overloads, proof);
        for (let i: uint32 = 0; i < rowCount(alternatives); i += 1) {
            const winner = rowAt(alternatives, i);
            effects.add(program, winner.proof, false);
            admitted.record(program.types.argument(winner.members, 0), winner);
        }
        contract = effects.contract(
            program,
            overload.signature,
            program.rows.declaredSignature(overload.member).receiver,
        );
    }
    for (let i: uint32 = 0; i < bounds.count(); i += 1) {
        const condition = program.types.at(bounds.at(i)).shape;
        if (is<Capability>(condition)) {
            const grant = condition.declaration.transferRequirement();
            if (grant === null) {
                continue;
            }
            for (let j: uint32 = 0; j < admitted.types.count(); j += 1) {
                const type = admitted.types.at(j);
                if (ScalarSet.member(program.types.kind(type)) !== null && permits(program, type, grant)) {
                    admitted.include(type, i, true);
                }
            }
        }
    }
    admitted.finish(program, question);
    const uniform = admitted.complete(bounds.count());
    const every = bounds.count() === 0;
    const empty = new IdList<TypeRow>();
    const blank = createList<DeclaredAnswer>();
    const answers = move(admitted.branches);
    admitted.branches = move(blank);
    const types = move(admitted.types);
    admitted.types = move(empty);
    return new Range(
        move(bounds),
        move(answers),
        move(types),
        every,
        uniform,
        effects.memberProved(),
        move(contract),
        call,
    );
}

export class Ranges {
    private readonly index: Implementations;
    private paths: PairIndex;
    private members: PairIndex;
    private ordinary: PairIndex;
    private ends: PairIndex;
    private byNeed: PairIndex;
    private rows: Arena<Range>;

    constructor(program: Program) {
        this.index = new Implementations(program);
        this.paths = new PairIndex();
        this.members = new PairIndex();
        this.ordinary = new PairIndex();
        this.ends = new PairIndex();
        this.byNeed = new PairIndex();
        this.rows = new Arena<Range>();
    }

    follow(program: Program, required: RequirementKey, pending: mut<IdList<Declaration>>): void {
        const role = interfaceOf(program, required.contract);
        if (role === null) {
            throw new Error("A member needs an interface contract");
        }
        const member = memberPosition(program, required);
        for (let i: uint32 = 0; i < this.index.count(role.declaration); i += 1) {
            const item = rowAt(program.rows.implementations, this.index.at(role.declaration, i));
            if (match(program, item.actuals, role.actuals) !== 0) {
                const proof = rowAt(item.methods, member);
                if (proof !== null) {
                    pending.append(proof.method);
                }
            }
        }
    }

    providers(program: Program, contract: DeclarationId, position: uint32): List<Provider> {
        let rows = createList<Provider>();
        const declared = program.contract(contract);
        if (declared === null || position >= rowCount(declared.members)) {
            throw new Error("Missing declared interface member");
        }
        for (let i: uint32 = 0; i < this.index.count(contract); i += 1) {
            const item = rowAt(program.rows.implementations, this.index.at(contract, i));
            const applied = program.types.declaredInterface(contract, item.actuals);
            const proof = rowAt(item.methods, position);
            appendRow(rows, new Provider(item.receiver, applied, proof === null ? null : proof.method));
        }
        return move(rows);
    }

    get(id: NeedId): borrow<Range, this> {
        const index = this.byNeed.lookup(id.position, 0);
        if (index === null) {
            throw new Error("No declared range for an unasked need");
        }
        return this.rows.at(new Id<Range>(index));
    }

    at(
        this: mut<Ranges>,
        program: Program,
        needs: Needs,
        id: NeedId,
        need: Need,
        call: CallRange,
    ): borrow<Range, this> {
        const fact: borrow<Fact> = need.fact;
        const key = is<Call>(fact) ? fact.open : null;
        const required = is<RequirementKey>(key) ? key : null;
        const bounds = conditions(program, need.subject, required);
        const disposal = is<Choice>(fact) && fact.disposal;
        const copyEffect =
            is<Copy>(fact) && fact.explicit ? (program.implicit(need.subject) ? effectNever : effectDiffers) : null;
        let path: uint32 =
            copyEffect !== null ? (copyEffect === effectNever ? 3 : 4) : disposal ? 2 : call.expands ? 1 : 0;
        for (let i: uint32 = 0; i < bounds.count(); i += 1) {
            const next = this.paths.count() + 5;
            path = this.paths.insert(path, bounds.at(i).position, next) ?? next;
        }
        const overload = is<OverloadKey>(key) ? key : null;
        let member: uint32 = 0;
        if (required !== null) {
            const next = this.members.count() + 1;
            member = this.members.insert(required.contract.position, required.member.position, next) ?? next;
        }
        const number = this.rows.count();
        // The bounds alone do not describe the winners of a lexical overload.
        const prior = is<End>(fact)
            ? this.ends.insert(need.own.position, need.subject.position, number)
            : overload === null && !is<Choice>(fact)
              ? this.ordinary.insert(path, member, number)
              : this.byNeed.lookup(id.position, 0);
        if (prior === null) {
            if (is<Choice>(fact) && !fact.disposal) {
                this.rows.add(
                    declaredRange(
                        program,
                        this.index,
                        move(bounds),
                        null,
                        null,
                        null,
                        needs.test(fact.test),
                        null,
                        call,
                    ),
                );
            } else {
                let release: MemberEffects | null = null;
                if (is<End>(fact)) {
                    let proof = new EndProof(program, this.index);
                    release = proof.of(need.subject).effects();
                } else if (disposal) {
                    release = unknownEnd.effects();
                }
                this.rows.add(
                    declaredRange(
                        program,
                        this.index,
                        move(bounds),
                        required,
                        overload,
                        release,
                        null,
                        copyEffect,
                        call,
                    ),
                );
            }
        }
        const chosen = prior ?? number;
        const first = this.byNeed.insert(id.position, 0, chosen);
        if (first !== null && first !== chosen) {
            throw new Error("Range changed after the language answered");
        }
        return this.rows.at(new Id<Range>(chosen));
    }
}
