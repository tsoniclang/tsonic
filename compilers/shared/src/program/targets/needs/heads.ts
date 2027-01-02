import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { argumentsOf } from "../../rows/patterns.js";
import { Arguments, variables, argument, sameSubject, owner } from "./substitution.js";
import { IdList } from "../../../base/identity/list.js";
import type { DeclarationId, Declaration } from "../../../names/declarations/declaration.js";
import {
    type InstanceId,
    type ExternalKey,
    InstanceKey,
    OverloadKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import { NumericOperation, StringJoin } from "../../../types/domains/operators.js";
import type { Program } from "../../rows/program.js";
import { type Needs, sameFact } from "./sites.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount, replaceRow, editRow } from "../../../platform/list.js";
import { type TypeId, type TypeRow, ClassType, InterfaceType, Variable, Claim } from "../../../types/rows/type-rows.js";
import {
    type Fact,
    type Answer,
    Requirement,
    type Site,
    FieldSite,
    Copy,
    Operate,
    Choice,
    End,
    Need,
    Parameter,
    Shape,
    Call,
    type NeedId,
    type RequirementId,
    type Subject,
} from "./need.js";
import { Ranges, CallRange, Provider } from "./range.js";
import { type Language, Terms, type Supplied, type TestAnswer } from "./answers.js";

// A declaration wakes exactly the uses that read its requirements. Record
// these dependencies during substitution including a member below a wrapper.
export class Work {
    private waiting: Uint32Vector;
    private pending: IdList<Need>;
    private edges: PairIndex;
    private readers: PairIndex;
    private counts: Uint32Vector;
    private next: uint32;

    constructor(count: uint32) {
        this.waiting = zeros(count);
        this.pending = new IdList<Need>();
        this.edges = new PairIndex();
        this.readers = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.next = 0;
    }

    ask(this: mut<Work>, use: NeedId): void {
        if (this.waiting.at(use.position) === 0) {
            this.pending.append(use);
            this.waiting.replace(use.position, 1);
        }
    }

    take(this: mut<Work>): NeedId | null {
        if (this.next === this.pending.count()) {
            return null;
        }
        const use = this.pending.at(this.next);
        this.next += 1;
        this.waiting.replace(use.position, 0);
        return use;
    }

    watch(this: mut<Work>, use: NeedId, source: DeclarationId): void {
        const slot = source.position;
        if (this.edges.insert(slot, use.position, 0) !== null) {
            return;
        }
        if (slot >= this.counts.count()) {
            this.counts.extend(slot + 1);
        }
        const n = this.counts.at(slot);
        this.readers.insert(slot, n, use.position);
        this.counts.replace(slot, n + 1);
    }

    changed(this: mut<Work>, source: DeclarationId): void {
        const slot = source.position;
        if (slot >= this.counts.count()) {
            return;
        }
        for (let i: uint32 = 0; i < this.counts.at(slot); i += 1) {
            const reader = this.readers.lookup(slot, i);
            if (reader === null) {
                throw new Error("Missing reader of a requirement");
            }
            this.ask(new Id<Need>(reader));
        }
    }
}

export class Heads {
    private rows: List<Requirement>;
    revision: uint32;
    private counts: Uint32Vector;
    private index: PairIndex;
    private byType: PairIndex;
    private byMap: PairIndex;
    private first: Uint32Vector;
    private previous: Uint32Vector;

    constructor() {
        this.rows = createList<Requirement>();
        this.revision = 0;
        this.counts = new Uint32Vector(0xffff_ffff);
        this.index = new PairIndex();
        this.byType = new PairIndex();
        this.byMap = new PairIndex();
        this.first = new Uint32Vector(0xffff_ffff);
        this.previous = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    at(id: RequirementId): borrow<Requirement, this> {
        return rowAt(this.rows, id.position);
    }

    of(place: DeclarationId): IdList<Requirement> {
        let result = new IdList<Requirement>();
        const slot = place.position;
        if (slot < this.counts.count()) {
            for (let i: uint32 = 0; i < this.counts.at(slot); i += 1) {
                const row = this.index.lookup(slot, i);
                if (row === null) {
                    throw new Error("Missing entry in a definition head");
                }
                result.append(new Id<Requirement>(row));
            }
        }
        return move(result);
    }

    include(this: mut<Heads>, program: Program, facts: Questions, row: owned<Requirement>): RequirementId {
        const slot = row.place.position;
        const subject = row.subject;
        const key = this.first.count();
        const prior = is<Id<TypeRow>>(subject)
            ? this.byType.insert(slot, subject.position, key)
            : this.byMap.insert(slot, subject.position, key);
        const bucket = prior ?? key;
        if (prior === null) {
            this.first.append(0);
        }
        let cursor = this.first.at(bucket);
        while (cursor !== 0) {
            const id = new Id<Requirement>(cursor - 1);
            const other = rowAt(this.rows, id.position);
            if (
                sameContract(row.contract, other.contract) &&
                (other.need.same(row.need) || sameFact(program, facts.need(other.need).fact, facts.need(row.need).fact))
            ) {
                if (!is<Parameter>(other.answer) && is<Parameter>(row.answer)) {
                    row.fieldOnly = row.fieldOnly && other.fieldOnly;
                    replaceRow(this.rows, id.position, move(row));
                    this.revision += 1;
                } else if (other.fieldOnly && !row.fieldOnly) {
                    let retained = editRow(this.rows, id.position);
                    retained.fieldOnly = false;
                    this.revision += 1;
                }
                return id;
            }
            cursor = this.previous.at(id.position);
        }
        const result = new Id<Requirement>(rowCount(this.rows));
        appendRow(this.rows, move(row));
        this.revision += 1;
        this.previous.append(this.first.at(bucket));
        this.first.replace(bucket, result.position + 1);
        if (slot >= this.counts.count()) {
            this.counts.extend(slot + 1);
        }
        const entry = this.counts.at(slot);
        this.index.insert(slot, entry, result.position);
        this.counts.replace(slot, entry + 1);
        return result;
    }
}

export function callee(program: Program, needs: Needs, need: Need): DeclarationId | null {
    const fact: borrow<Fact> = need.fact;
    if (is<Call>(fact)) {
        const open = fact.open;
        if (is<RequirementKey>(open)) {
            return open.member;
        }
        if (is<InstanceKey>(open) && !open.made()) {
            return open.declaration();
        }
    } else if (is<Shape>(fact)) {
        const key = owner(program, need.subject);
        if (key !== null) {
            return key;
        }
        const alias = needs.alias(program, need.subject);
        return alias === null ? null : alias.declaration;
    }
    return null;
}

function follow(program: Program, ranges: Ranges, call: Call, stack: mut<IdList<Declaration>>): void {
    const key = call.open;
    if (is<RequirementKey>(key)) {
        ranges.follow(program, key, stack);
    } else if (is<InstanceKey>(key) && !key.made()) {
        stack.append(key.declaration());
    }
}

// Growth is a question about the written declarations, including mutual
// recursion. Never infer it from the depth of a selected call tree.
function expands(program: Program, needs: Needs, id: NeedId, ranges: Ranges): boolean {
    const need = needs.at(id);
    const fact: borrow<Fact> = need.fact;
    if (!is<Call>(fact)) {
        return false;
    }
    const key = fact.open;
    if (key === null || is<OverloadKey>(key) || (is<InstanceKey>(key) && key.made())) {
        return false;
    }
    const actuals = is<RequirementKey>(key) ? key.actuals : key.actuals;
    let nested = false;
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const arg = program.types.argument(actuals, i);
        if (program.types.open(arg) && !is<Variable>(program.types.at(arg).shape)) {
            nested = true;
        }
    }
    if (!nested) {
        return false;
    }
    let seen = new PairIndex();
    let stack = new IdList<Declaration>();
    follow(program, ranges, fact, stack);
    while (stack.count() !== 0) {
        const target = stack.pop();
        if (target.same(need.own)) {
            return true;
        }
        if (seen.insert(target.position, 0, 0) !== null) {
            continue;
        }
        const calls = needs.of(target);
        for (let i: uint32 = 0; i < calls.count(); i += 1) {
            const called = needs.at(calls.at(i));
            const operation: borrow<Fact> = called.fact;
            if (is<Call>(operation)) {
                follow(program, ranges, operation, stack);
            }
        }
    }
    return false;
}

export class Questions {
    readonly needs: borrow<Needs, needs>;
    private extra: List<Need>;
    private copies: PairIndex;
    private explicit: PairIndex;
    private ends: PairIndex;
    private answers: List<Answer>;
    ranges: Ranges;

    constructor(program: Program, needs: Needs, language: Language) {
        this.needs = needs;
        this.extra = createList<Need>();
        this.copies = new PairIndex();
        this.explicit = new PairIndex();
        this.ends = new PairIndex();
        let answers = createList<Answer>();
        let ranges = new Ranges(program);
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const id = new Id<Need>(i);
            const need = needs.at(id);
            const call = new CallRange(expands(program, needs, id, ranges));
            const range = ranges.at(program, needs, id, need, call);
            const answer = language.answer(need, range);
            if (is<Parameter>(answer)) {
                language.rules().at(answer.rule);
            }
            appendRow<Answer>(answers, answer);
        }
        this.ranges = move(ranges);
        this.answers = move(answers);
    }

    need(id: NeedId): borrow<Need, this> {
        const extent = this.needs.count();
        return id.position < extent ? this.needs.at(id) : rowAt(this.extra, id.position - extent);
    }

    answer(id: NeedId): Answer {
        return rowAt(this.answers, id.position);
    }

    part(
        this: mut<Questions>,
        program: Program,
        language: Language,
        use: NeedId,
        own: DeclarationId,
        fact: NeedId | End | Copy,
        term: TypeId,
    ): NeedId {
        if (is<Id<Need>>(fact)) {
            this.need(fact);
            return fact;
        }
        const origin = this.needs.at(use);
        const next = rowCount(this.answers);
        const prior = is<End>(fact)
            ? this.ends.insert(own.position, term.position, next)
            : fact.explicit
              ? this.explicit.insert(own.position, term.position, next)
              : this.copies.insert(own.position, term.position, next);
        if (prior !== null) {
            return new Id<Need>(prior);
        }
        const found = this.needs.of(own);
        for (let i: uint32 = 0; i < found.count(); i += 1) {
            const other = this.needs.at(found.at(i));
            if (other.subject.same(term) && sameFact(program, other.fact, fact)) {
                if (is<End>(fact)) {
                    const last = this.ends.count() - 1;
                    this.ends.replaceAt(last, found.at(i).position);
                } else if (fact.explicit) {
                    const last = this.explicit.count() - 1;
                    this.explicit.replaceAt(last, found.at(i).position);
                } else {
                    const last = this.copies.count() - 1;
                    this.copies.replaceAt(last, found.at(i).position);
                }
                return found.at(i);
            }
        }
        const id = new Id<Need>(next);
        let sites = createList<Site>();
        for (let i: uint32 = 0; i < rowCount(origin.sites); i += 1) {
            appendRow(sites, rowAt(origin.sites, i));
        }
        const operation: Fact = is<End>(fact) ? new End() : new Copy(fact.explicit);
        const need = new Need(own, move(operation), term, move(sites));
        const range = this.ranges.at(program, this.needs, id, need, new CallRange(false));
        const answer = language.answer(need, range);
        if (is<Parameter>(answer)) {
            language.rules().at(answer.rule);
        }
        appendRow<Answer>(this.answers, answer);
        appendRow(this.extra, move(need));
        return id;
    }
}

export function fits(program: Program, terms: Terms, subject: Subject, place: DeclarationId): boolean {
    if (!is<Id<TypeRow>>(subject)) {
        const args: borrow<List<Subject>> = terms.at(subject).arguments;
        for (let i: uint32 = 0; i < rowCount(args); i += 1) {
            if (!fits(program, terms, rowAt(args, i), place)) {
                return false;
            }
        }
        return true;
    }
    const parameters = variables(program, subject);
    for (let i: uint32 = 0; i < parameters.count(); i += 1) {
        const variable = program.types.at(parameters.at(i)).shape;
        if (!is<Variable>(variable) || !variable.declaration.same(place)) {
            return false;
        }
    }
    return true;
}

// The witness names the template. Only its projection into this
// occurrence supplies arguments, including occurrences from substitution.
function projected(program: Program, template: TypeId, type: TypeId): PairIndex {
    let matching = new PairIndex();
    if (!argumentsOf(program.types, template, type, matching)) {
        throw new Error("A family member does not project to its declaration");
    }
    return move(matching);
}

function projectedArgument(matching: PairIndex, variable: TypeId): TypeId {
    const term = matching.lookup(variable.position, 0);
    if (term === null) {
        throw new Error("The family projection lost a declared variable");
    }
    return new Id<TypeRow>(term);
}

export function applicationArguments(
    program: Program,
    needs: Needs,
    root: InstanceId,
    declaration: DeclarationId,
): Arguments {
    let bindings = new Arguments();
    const call = program.instance(root).application;
    if (call.owner !== null) {
        application(program, needs, call.owner, bindings);
    }
    for (let j: uint32 = 0; j < call.actuals.count; j += 1) {
        const parameter = program.types.parameterAt(declaration, j);
        if (parameter !== null) {
            bindings.bind(parameter, program.at(call.actuals, j));
        }
    }
    return move(bindings);
}

export function application(
    program: Program,
    needs: Needs,
    type: TypeId,
    values: mut<Arguments>,
): DeclarationId | null {
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        values.apply(program, shape.declaration, shape.actuals);
        return shape.declaration;
    }
    if (is<InterfaceType>(shape)) {
        values.apply(program, shape.declaration, shape.actuals);
        return shape.declaration;
    }
    const alias = needs.alias(program, type);
    if (alias === null) {
        return null;
    }
    const matching = projected(program, alias.template, type);
    for (let i: uint32 = 0; i < alias.actuals.count; i += 1) {
        const variable = program.types.parameterAt(alias.declaration, i);
        if (variable !== null) {
            values.bind(variable, projectedArgument(matching, variable));
        }
    }
    return alias.declaration;
}

export function mapped(
    program: Program,
    needs: Needs,
    terms: mut<Terms>,
    subject: Subject,
    declaration: DeclarationId,
): Arguments {
    let map = new Arguments();
    const outer = terms.term(subject);
    const shape = program.types.at(outer).shape;
    const use = is<ClassType | InterfaceType>(shape) ? null : needs.alias(program, outer);
    const matching = use === null ? null : projected(program, use.template, outer);
    const count: uint32 = is<ClassType>(shape)
        ? shape.actuals.count
        : is<InterfaceType>(shape)
          ? shape.actuals.count
          : use === null
            ? 0
            : use.actuals.count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const variable = program.types.parameterAt(declaration, i);
        if (variable !== null) {
            if (matching === null) {
                const value = terms.part(program, subject, i);
                map.bind(variable, value);
            } else {
                const bindings = terms.mapping(program, subject);
                const actual = projectedArgument(matching, variable);
                const value = terms.substitute(program, actual, bindings);
                map.bind(variable, value);
            }
        }
    }
    return move(map);
}

export function implementation(program: Program, term: TypeId, need: Need): Provider | null {
    const name = owner(program, term);
    if (name === null) {
        return null;
    }
    const fact: borrow<Fact> = need.fact;
    if (is<End>(fact)) {
        const proof = program.rows.hook(name);
        return proof === null ? null : new Provider(term, null, proof.method);
    }
    if (!is<Call>(fact)) {
        return null;
    }
    const asked = fact.open;
    if (!is<RequirementKey>(asked)) {
        return null;
    }
    const condition = program.types.at(asked.contract).shape;
    const role = is<Claim>(condition) ? condition.contract : asked.contract;
    const contract = owner(program, role);
    const body = program.rows.contract(contract);
    if (contract === null || body === null) {
        throw new Error("Missing interface in supplier");
    }
    let found: Provider | null = null;
    for (let i: uint32 = 0; i < rowCount(program.rows.implementations); i += 1) {
        const candidate = rowAt(program.rows.implementations, i);
        if (!candidate.contract.same(contract)) {
            continue;
        }
        const actual = owner(program, candidate.receiver);
        if (actual === null || !actual.same(name)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(body.members); j += 1) {
            if (!rowAt(body.members, j).declaration.same(asked.member)) {
                continue;
            }
            const evidence = rowAt(candidate.methods, j);
            if (evidence !== null) {
                const claim = program.types.declaredInterface(candidate.contract, candidate.actuals);
                if (
                    found !== null &&
                    (found.method === null ||
                        !found.method.same(evidence.method) ||
                        found.contract === null ||
                        !found.contract.same(claim))
                ) {
                    throw new Error("Unresolved implementation of a composed requirement");
                }
                found = new Provider(candidate.receiver, claim, evidence.method);
            }
        }
    }
    return found;
}

export function bound(need: Need): Subject | null {
    const fact: borrow<Fact> = need.fact;
    if (is<Choice>(fact)) {
        return fact.pattern;
    }
    if (is<Operate>(fact)) {
        return fact.second;
    }
    if (!is<Call>(fact)) {
        return null;
    }
    const key = fact.open;
    if (is<OverloadKey>(key)) {
        return key.signature;
    }
    if (!is<RequirementKey>(key)) {
        return null;
    }
    return key.contract;
}

export function sameContract(a: Subject | null, b: Subject | null): boolean {
    return a === null ? b === null : b !== null && sameSubject(a, b);
}

export function carries(program: Program, terms: mut<Terms>, contract: Subject | null, map: Arguments): Subject | null {
    return contract === null ? null : terms.substitute(program, contract, map);
}

export function receiverNames(program: Program, method: DeclarationId): Arguments {
    let result = new Arguments();
    for (let i: uint32 = 0; i < 0xffff_ffff; i += 1) {
        const parameter = program.types.parameterAt(method, i);
        if (parameter === null) {
            break;
        }
        const outer = program.rows.receiverParameter(method, parameter);
        if (outer !== null) {
            result.bind(parameter, outer);
        }
    }
    return move(result);
}

export function fieldOperation(need: Need): boolean {
    if (!is<Copy | End>(need.fact)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
        if (!is<FieldSite>(rowAt(need.sites, i).at)) {
            return false;
        }
    }
    return rowCount(need.sites) !== 0;
}

export function conditional(facts: Questions, row: Requirement, operation: Request | null): boolean {
    if (operation === null || operation.fieldOnly === row.fieldOnly) {
        return row.fieldOnly;
    }
    const parent: borrow<Fact> = facts.need(operation.id).fact;
    const child: borrow<Fact> = facts.need(row.need).fact;
    // A hook runs only when the operation that supplies it runs.
    if ((is<Copy>(parent) && is<Copy>(child)) || (is<End>(parent) && is<End>(child))) {
        return operation.fieldOnly;
    }
    return row.fieldOnly;
}

export class Request implements ImplicitlyCopyable {
    readonly id: NeedId;
    readonly subject: Subject;
    readonly onClass: boolean;
    readonly contract: Subject | null;

    readonly fieldOnly: boolean;
    constructor(id: NeedId, subject: Subject, contract: Subject | null, onClass: boolean, fieldOnly: boolean) {
        this.contract = contract;
        this.id = id;
        this.subject = subject;
        this.onClass = onClass;
        this.fieldOnly = fieldOnly;
    }
}

export function include(requests: mut<List<Request>>, program: Program, questions: Questions, request: Request): void {
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const item = rowAt(requests, i);
        if (
            sameSubject(item.subject, request.subject) &&
            sameContract(item.contract, request.contract) &&
            sameFact(program, questions.need(item.id).fact, questions.need(request.id).fact)
        ) {
            const stronger = !is<Parameter>(questions.answer(item.id)) && is<Parameter>(questions.answer(request.id));
            if (stronger || (item.fieldOnly && !request.fieldOnly)) {
                const chosen = stronger ? request : item;
                const both = item.fieldOnly && request.fieldOnly;
                const combined = new Request(chosen.id, chosen.subject, chosen.contract, chosen.onClass, both);
                replaceRow(requests, i, combined);
            }
            return;
        }
    }
    appendRow(requests, request);
}

function sameTest(a: TestAnswer, b: TestAnswer): boolean {
    const x = a.constant;
    const y = b.constant;
    if ((x === null ? y !== null : y === null || x !== y) || a.yes.count() !== b.yes.count()) {
        return false;
    }
    for (let i: uint32 = 0; i < a.yes.count(); i += 1) {
        if (!a.yes.at(i).same(b.yes.at(i))) {
            return false;
        }
    }
    return true;
}

export class Suppliers {
    private readonly absent: null;
    private positions: PairIndex;
    private previous: Uint32Vector;
    private heads: Uint32Vector;
    rows: List<Supplied>;

    constructor() {
        this.positions = new PairIndex();
        this.previous = new Uint32Vector(0xffff_ffff);
        this.heads = new Uint32Vector(0xffff_ffff);
        this.absent = null;
        this.rows = createList<Supplied>();
    }

    at(term: TypeId, id: NeedId, contract: Subject | null): borrow<Supplied | null, this> {
        const bucket = this.positions.lookup(term.position, id.position);
        if (bucket === null) {
            return this.absent;
        }
        let cursor = this.heads.at(bucket);
        while (cursor !== 0) {
            const value = rowAt(this.rows, cursor - 1);
            if (sameContract(value.contract, contract)) {
                return value;
            }
            cursor = this.previous.at(cursor - 1);
        }
        return this.absent;
    }

    record(this: mut<Suppliers>, row: owned<Supplied>): void {
        const next = rowCount(this.rows);
        const bucket = this.heads.count();
        const priorBucket = this.positions.insert(row.term.position, row.need.position, bucket);
        if (priorBucket === null) {
            this.heads.append(0);
        }
        const index = priorBucket ?? bucket;
        // Buckets have their own numbers. A second contract on the same pair
        // can occupy a later supplier row than the next bucket.
        let cursor = this.heads.at(index);
        while (cursor !== 0 && !sameContract(rowAt(this.rows, cursor - 1).contract, row.contract)) {
            cursor = this.previous.at(cursor - 1);
        }
        if (cursor === 0) {
            this.previous.append(this.heads.at(index));
            this.heads.replace(index, next + 1);
            appendRow(this.rows, move(row));
            return;
        }
        const prior = cursor - 1;
        const old = rowAt(this.rows, prior);
        const a = old.answer;
        const b = row.answer;
        const x = old.primitive;
        const y = row.primitive;
        const firstBody = old.cloneBody;
        const nextBody = row.cloneBody;
        if (firstBody !== null && nextBody !== null && !firstBody.same(nextBody)) {
            throw new Error("Two structural implementations of the same copy");
        }
        const structural = firstBody ?? nextBody;
        if (
            (structural !== null && (a !== null || b !== null || x !== null || y !== null)) ||
            (a !== null && y !== null) ||
            (b !== null && x !== null)
        ) {
            throw new Error("Two implementation kinds for one term");
        }
        if (
            x !== null &&
            y !== null &&
            !(is<StringJoin>(x)
                ? is<StringJoin>(y)
                : is<NumericOperation>(y) &&
                  x.operator.same(y.operator) &&
                  x.policy.same(y.policy) &&
                  x.domain.same(y.domain))
        ) {
            throw new Error("Two primitive operations for one term");
        }
        if (a !== null && b !== null) {
            if (
                is<Id<InstanceKey>>(a) ? !is<Id<InstanceKey>>(b) || !a.same(b) : !is<Id<ExternalKey>>(b) || !a.same(b)
            ) {
                throw new Error("Two methods supply the same operation on a term");
            }
        }
        if (old.form !== null && row.form !== null && old.form !== row.form) {
            throw new Error("Two constructions supply the same operation on a term");
        }
        if (old.excluded === null && row.excluded !== null) {
            return;
        }
        const left: borrow<TestAnswer | null> = old.test;
        const right: borrow<TestAnswer | null> = row.test;
        if (left !== null && right !== null && !sameTest(left, right)) {
            throw new Error("Two partitions for one closed type question");
        }
        const form = old.form ?? row.form;
        const method = a ?? b;
        if ((left === null && right !== null) || (old.excluded !== null && row.excluded === null)) {
            row.form = form;
            row.cloneBody = structural;
            row.answer = method;
            row.primitive = x ?? y;
            replaceRow(this.rows, prior, move(row));
            return;
        }
        let retained = editRow(this.rows, prior);
        retained.form = form;
        retained.cloneBody = structural;
        retained.answer = method;
        retained.primitive = x ?? y;
    }
}

// A member's own type parameters are independent of the type writing
// the receiver. Project just those requirements onto the contract member.
export class MethodInputs {
    private contracts: PairIndex;
    private members: PairIndex;
    private counts: Uint32Vector;

    constructor(program: Program) {
        this.contracts = new PairIndex();
        this.members = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < rowCount(program.rows.implementations); i += 1) {
            const item = rowAt(program.rows.implementations, i);
            const contract = program.rows.contract(item.contract);
            if (contract === null) {
                throw new Error("Missing member contract");
            }
            for (let j: uint32 = 0; j < rowCount(item.methods); j += 1) {
                const proof = rowAt(item.methods, j);
                if (proof === null) {
                    continue;
                }
                const method = proof.method.position;
                const member = rowAt(contract.members, j).declaration.position;
                if (this.contracts.insert(method, member, 0) !== null) {
                    continue;
                }
                if (method >= this.counts.count()) {
                    this.counts.extend(method + 1);
                }
                const n = this.counts.at(method);
                this.members.insert(method, n, member);
                this.counts.replace(method, n + 1);
            }
        }
    }

    count(method: DeclarationId): uint32 {
        return method.position < this.counts.count() ? this.counts.at(method.position) : 0;
    }

    at(method: DeclarationId, position: uint32): DeclarationId {
        const member = this.members.lookup(method.position, position);
        if (member === null) {
            throw new Error("Missing interface for a method input");
        }
        return new Id<Declaration>(member);
    }
}

export function methodArguments(program: Program, method: DeclarationId, contract: DeclarationId): Arguments {
    let result = new Arguments();
    for (let i: uint32 = 0; i < 0xffff_ffff; i += 1) {
        const from = program.types.parameterAt(method, i);
        const to = program.types.parameterAt(contract, i);
        if (from === null || to === null) {
            break;
        }
        result.bind(from, to);
    }
    return move(result);
}
