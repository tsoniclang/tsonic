import { familyLoans } from "../family-loans.js";
import { Point } from "../../../core/bodies/structure.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { declared } from "../families.js";
import { Uses } from "./uses.js";
import { Arguments, variables, argument, sameSubject, owner } from "./substitution.js";
import { IdList } from "../../../base/identity/list.js";
import type { DeclarationId, Declaration } from "../../../names/declarations/declaration.js";
import {
    type BodyId,
    type ExternalId,
    type InstanceId,
    type ExternalKey,
    InstanceKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import { SiteCheck, AlwaysCheck, TestOnly } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import { Groups } from "./groups.js";
import { type Needs, sameFact } from "./sites.js";
import { Arena } from "../../../base/identity/arena.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    type origins,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount, popRow, replaceRow } from "../../../platform/list.js";
import {
    type TypeId,
    type TypeRow,
    children,
    singleChild,
    ClassType,
    InterfaceType,
    Variable,
    Claim,
} from "../../../types/rows/type-rows.js";
import {
    type Answer,
    Requirement,
    type Site,
    Choice,
    FieldSite,
    Copy,
    End,
    Need,
    Parameter,
    Shape,
    Call,
    type NeedId,
    Remapped,
    type RequirementId,
    type Rules,
    type Subject,
} from "./need.js";
import { type Range, Ranges, CallRange } from "./range.js";

export class Part implements ImplicitlyCopyable {
    readonly fact: NeedId | End | Copy;
    readonly at: uint32 | null;
    readonly onClass: boolean;
    constructor(fact: NeedId | End | Copy, at: uint32 | null, onClass: boolean) {
        this.fact = fact;
        this.at = at;
        this.onClass = onClass;
    }
}

export class Supply {
    readonly form: uint32;
    readonly parts: List<Part>;
    constructor(form: uint32, parts: owned<List<Part>>) {
        this.form = form;
        this.parts = move(parts);
    }
}

export interface Language {
    rules(): borrow<Rules, this>;
    answer(need: Need, range: Range): Answer;
    onClass(need: Need): boolean;
    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply;
}

// Each edge records an argument in order. Distinguish the two id spaces
// before indexing a position. A prefix may itself be a complete substitution.
export class Terms {
    private rows: Arena<Remapped>;
    private paths: PairIndex;
    private ends: PairIndex;

    constructor() {
        this.rows = new Arena<Remapped>();
        this.paths = new PairIndex();
        this.ends = new PairIndex();
    }

    private step(this: mut<Terms>, path: uint32, value: uint32): uint32 {
        const next = this.paths.count() + 1;
        return this.paths.insert(path, value, next) ?? next;
    }

    intern(this: mut<Terms>, term: TypeId, arguments_: owned<List<Subject>>): Id<Remapped> {
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(arguments_); i += 1) {
            const argument = rowAt(arguments_, i);
            if (is<Id<TypeRow>>(argument)) {
                path = this.step(path, 0);
                path = this.step(path, argument.position);
            } else {
                this.rows.at(argument);
                path = this.step(path, 1);
                path = this.step(path, argument.position);
            }
        }
        const prior = this.ends.insert(term.position, path, this.rows.count());
        if (prior !== null) {
            return new Id<Remapped>(prior);
        }
        return this.rows.add(new Remapped(term, move(arguments_)));
    }

    prepare(this: mut<Terms>, program: Program): void {
        // New rows are proper subterms. Their arguments have already been
        // composed, so every new row is smaller than the one that added it.
        for (let i: uint32 = 0; i < this.rows.count(); i += 1) {
            const id = new Id<Remapped>(i);
            const map = this.mapping(program, id);
            const term = this.at(id).term;
            const shape = program.types.at(term).shape;
            const child = singleChild(shape);
            if (child !== null) {
                this.substitute(program, child, map);
            }
            const parts = children(shape);
            if (parts !== null) {
                for (let j: uint32 = 0; j < parts.count; j += 1) {
                    this.substitute(program, program.types.argument(parts, j), map);
                }
            }
        }
    }

    find(program: Program, term: TypeId, map: Id<Remapped>): Subject {
        const bindings = this.mapping(program, map);
        if (!program.types.open(term)) {
            return term;
        }
        if (is<Variable>(program.types.at(term).shape)) {
            return bindings.at(term);
        }
        const parameters = variables(program, term);
        let identity = true;
        let path: uint32 | null = 0;
        for (let i: uint32 = 0; i < parameters.count(); i += 1) {
            const formal = parameters.at(i);
            const part = bindings.at(formal);
            identity = identity && sameSubject(part, formal);
            if (path !== null) {
                const direct = is<Id<TypeRow>>(part);
                const prefix = this.paths.lookup(path, direct ? 0 : 1);
                const at = is<Id<TypeRow>>(part) ? part.position : part.position;
                path = prefix === null ? null : this.paths.lookup(prefix, at);
            }
        }
        if (identity) {
            return term;
        }
        const found = path === null ? null : this.ends.lookup(term.position, path);
        if (found === null) {
            throw new Error("Part missing from the sealed remapping table");
        }
        return new Id<Remapped>(found);
    }

    term(subject: Subject): TypeId {
        return is<Id<TypeRow>>(subject) ? subject : this.at(subject).term;
    }

    mapping(program: Program, subject: Subject): Arguments {
        let result = new Arguments();
        if (!is<Id<TypeRow>>(subject)) {
            const mapped = this.at(subject);
            const formals = variables(program, mapped.term);
            if (formals.count() !== rowCount(mapped.arguments)) {
                throw new Error("Substitution arity disagrees with its term");
            }
            for (let i: uint32 = 0; i < formals.count(); i += 1) {
                result.bind(formals.at(i), rowAt(mapped.arguments, i));
            }
        }
        return move(result);
    }

    part(this: mut<Terms>, program: Program, subject: Subject, at: uint32): Subject {
        const child = argument(program, this.term(subject), at);
        if (is<Id<TypeRow>>(subject)) {
            return child;
        }
        const map = this.mapping(program, subject);
        return this.substitute(program, child, map);
    }

    substitute(this: mut<Terms>, program: Program, subject: Subject, bindings: Arguments): Subject {
        const type = this.term(subject);
        if (!program.types.open(type)) {
            return type;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            return bindings.at(type);
        }
        const formals = variables(program, type);
        let values = createList<Subject>();
        let identity = true;
        for (let i: uint32 = 0; i < formals.count(); i += 1) {
            const formal = formals.at(i);
            let value: Subject = bindings.at(formal);
            if (!is<Id<TypeRow>>(subject)) {
                const old = rowAt(this.at(subject).arguments, i);
                value = this.substitute(program, old, bindings);
            }
            identity = identity && sameSubject(formal, value);
            appendRow<Subject>(values, value);
        }
        return identity ? type : this.intern(type, move(values));
    }

    at(id: Id<Remapped>): borrow<Remapped, this> {
        return this.rows.at(id);
    }
}

export class FromCaller implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        this.requirement = requirement;
    }
}
export class FromTerm implements ImplicitlyCopyable {
    readonly contract: Subject | null;
    readonly term: TypeId;
    constructor(term: TypeId, contract: Subject | null) {
        this.contract = contract;
        this.term = term;
    }
}
export class Built {
    readonly contract: Subject | null;
    readonly subject: Subject;
    readonly form: uint32;
    readonly parts: List<Supplier>;
    constructor(subject: Subject, contract: Subject | null, form: uint32, parts: owned<List<Supplier>>) {
        this.contract = contract;
        this.subject = subject;
        this.form = form;
        this.parts = move(parts);
    }
}
export class Supplied implements ImplicitlyCopyable {
    readonly contract: Subject | null;
    readonly term: TypeId;
    readonly need: NeedId;
    readonly form: uint32 | null;
    readonly excluded: Site | null;
    readonly answer: InstanceId | ExternalId | null;
    constructor(
        term: TypeId,
        need: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        excluded: Site | null,
        answer: InstanceId | ExternalId | null,
    ) {
        this.contract = contract;
        this.term = term;
        this.need = need;
        this.excluded = excluded;
        this.answer = answer;
        this.form = form;
    }
}

export class Unreachable implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly site: Site;
    readonly subject: Subject;
    readonly contract: Subject | null;
    constructor(need: NeedId, site: Site, subject: Subject, contract: Subject | null) {
        this.need = need;
        this.site = site;
        this.subject = subject;
        this.contract = contract;
    }
}

export class TestAnswer {
    readonly constant: boolean | null;
    readonly yes: IdList<TypeRow>;
    constructor(constant: boolean | null, yes: owned<IdList<TypeRow>>) {
        this.constant = constant;
        this.yes = move(yes);
    }
}

export type Supplier = FromCaller | FromTerm | Built | Unreachable;

// A declaration wakes exactly the uses that read its requirements. Record
// these dependencies during substitution including a member below a wrapper.
class Work {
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

class Heads {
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
                    replaceRow(this.rows, id.position, move(row));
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

function callee(program: Program, need: Need): DeclarationId | null {
    const fact = need.fact;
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
        const alias = declared(program.types, need.subject);
        return alias === null ? null : alias.declaration;
    }
    return null;
}

// Growth is a question about the written declarations, including mutual
// recursion. Never infer it from the depth of a selected call tree.
function expands(program: Program, needs: Needs, id: NeedId): boolean {
    const need = needs.at(id);
    const fact = need.fact;
    if (!is<Call>(fact)) {
        return false;
    }
    const key = fact.open;
    if (!is<InstanceKey>(key) || key.made()) {
        return false;
    }
    let nested = false;
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
        const arg = program.types.argument(key.actuals, i);
        if (program.types.open(arg) && !is<Variable>(program.types.at(arg).shape)) {
            nested = true;
        }
    }
    if (!nested) {
        return false;
    }
    let seen = new PairIndex();
    let stack = new IdList<Declaration>();
    stack.append(key.declaration());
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
            if (is<Call>(called.fact)) {
                const current = callee(program, called);
                if (current !== null) {
                    stack.append(current);
                }
            }
        }
    }
    return false;
}

class Questions {
    readonly needs: borrow<Needs, needs>;
    private extra: List<Need>;
    private copies: PairIndex;
    private ends: PairIndex;
    private answers: List<Answer>;
    ranges: Ranges;

    constructor(program: Program, needs: Needs, language: Language) {
        this.needs = needs;
        this.extra = createList<Need>();
        this.copies = new PairIndex();
        this.ends = new PairIndex();
        let answers = createList<Answer>();
        let ranges = new Ranges(program);
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const id = new Id<Need>(i);
            const need = needs.at(id);
            const range = ranges.at(program, id, need, new CallRange(expands(program, needs, id)));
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
        fact: NeedId | End | Copy,
        term: TypeId,
    ): NeedId {
        if (is<Id<Need>>(fact)) {
            this.need(fact);
            return fact;
        }
        const origin = this.needs.at(use);
        const own = origin.own;
        const next = rowCount(this.answers);
        const prior = is<End>(fact)
            ? this.ends.insert(own.position, term.position, next)
            : this.copies.insert(own.position, term.position, next);
        if (prior !== null) {
            return new Id<Need>(prior);
        }
        const found = this.needs.of(own);
        for (let i: uint32 = 0; i < found.count(); i += 1) {
            const other = this.needs.at(found.at(i));
            if (other.subject.same(term) && sameFact(program, other.fact, fact)) {
                if (is<End>(fact)) {
                    this.ends.replaceAt(this.ends.count() - 1, found.at(i).position);
                } else {
                    this.copies.replaceAt(this.copies.count() - 1, found.at(i).position);
                }
                return found.at(i);
            }
        }
        const id = new Id<Need>(next);
        let sites = createList<Site>();
        for (let i: uint32 = 0; i < rowCount(origin.sites); i += 1) {
            appendRow(sites, rowAt(origin.sites, i));
        }
        const operation = is<End>(fact) ? new End() : new Copy();
        const need = new Need(own, move(operation), term, move(sites));
        const range = this.ranges.at(program, id, need, new CallRange(false));
        const answer = language.answer(need, range);
        if (is<Parameter>(answer)) {
            language.rules().at(answer.rule);
        }
        appendRow<Answer>(this.answers, answer);
        appendRow(this.extra, move(need));
        return id;
    }
}

function fits(program: Program, terms: Terms, subject: Subject, place: DeclarationId): boolean {
    if (!is<Id<TypeRow>>(subject)) {
        const args = terms.at(subject).arguments;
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

function application(program: Program, type: TypeId, values: mut<Arguments>): DeclarationId | null {
    const shape = program.types.at(type).shape;
    if (is<ClassType | InterfaceType>(shape)) {
        values.apply(program, shape.declaration, shape.actuals);
        return shape.declaration;
    }
    const alias = declared(program.types, type);
    if (alias === null) {
        return null;
    }
    values.apply(program, alias.declaration, alias.actuals);
    return alias.declaration;
}

function mapped(program: Program, terms: mut<Terms>, subject: Subject, declaration: DeclarationId): Arguments {
    let map = new Arguments();
    const outer = terms.term(subject);
    const shape = program.types.at(outer).shape;
    const use = is<ClassType | InterfaceType>(shape) ? null : declared(program.types, outer);
    const count = is<ClassType | InterfaceType>(shape) ? shape.actuals.count : use === null ? 0 : use.actuals.count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const variable = program.types.parameterAt(declaration, i);
        if (variable !== null) {
            const value = use === null ? terms.part(program, subject, i) : program.types.argument(use.actuals, i);
            map.bind(variable, value);
        }
    }
    return move(map);
}

function implementation(program: Program, term: TypeId, need: Need): DeclarationId | null {
    const name = owner(program, term);
    if (name === null) {
        return null;
    }
    const fact = need.fact;
    if (is<End>(fact)) {
        const method = program.rows.hooks.lookup(name.position, 0);
        return method === null ? null : new Id<Declaration>(method);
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
    let found: DeclarationId | null = null;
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
                if (found !== null && !found.same(evidence.method)) {
                    throw new Error("Unresolved implementation of a composed requirement");
                }
                found = evidence.method;
            }
        }
    }
    return found;
}

function bound(need: Need): Subject | null {
    const fact = need.fact;
    if (!is<Call>(fact)) {
        return null;
    }
    const key = fact.open;
    if (!is<RequirementKey>(key)) {
        return null;
    }
    return key.contract;
}

function sameContract(a: Subject | null, b: Subject | null): boolean {
    return a === null ? b === null : b !== null && sameSubject(a, b);
}

function carries(program: Program, terms: mut<Terms>, contract: Subject | null, map: Arguments): Subject | null {
    return contract === null ? null : terms.substitute(program, contract, map);
}

function receiverNames(program: Program, method: DeclarationId): Arguments {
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

class Request implements ImplicitlyCopyable {
    readonly id: NeedId;
    readonly subject: Subject;
    readonly onClass: boolean;
    readonly contract: Subject | null;

    constructor(id: NeedId, subject: Subject, contract: Subject | null, onClass: boolean) {
        this.contract = contract;
        this.id = id;
        this.subject = subject;
        this.onClass = onClass;
    }
}

function include(requests: mut<List<Request>>, program: Program, questions: Questions, request: Request): void {
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const item = rowAt(requests, i);
        if (
            sameSubject(item.subject, request.subject) &&
            sameContract(item.contract, request.contract) &&
            sameFact(program, questions.need(item.id).fact, questions.need(request.id).fact)
        ) {
            if (!is<Parameter>(questions.answer(item.id)) && is<Parameter>(questions.answer(request.id))) {
                replaceRow(requests, i, request);
            }
            return;
        }
    }
    appendRow(requests, request);
}

class Suppliers {
    private positions: PairIndex;
    private previous: Uint32Vector;
    private heads: Uint32Vector;
    rows: List<Supplied>;

    constructor() {
        this.positions = new PairIndex();
        this.previous = new Uint32Vector(0xffff_ffff);
        this.heads = new Uint32Vector(0xffff_ffff);
        this.rows = createList<Supplied>();
    }

    at(term: TypeId, id: NeedId, contract: Subject | null): Supplied | null {
        const bucket = this.positions.lookup(term.position, id.position);
        if (bucket === null) {
            return null;
        }
        let cursor = this.heads.at(bucket);
        while (cursor !== 0) {
            const value = rowAt(this.rows, cursor - 1);
            if (sameContract(value.contract, contract)) {
                return value;
            }
            cursor = this.previous.at(cursor - 1);
        }
        return null;
    }

    record(this: mut<Suppliers>, row: Supplied): void {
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
            appendRow(this.rows, row);
            return;
        }
        const prior = cursor - 1;
        const old = rowAt(this.rows, prior);
        const a = old.answer;
        const b = row.answer;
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
        const merged = new Supplied(row.term, row.need, row.contract, old.form ?? row.form, row.excluded, a ?? b);
        replaceRow(this.rows, prior, merged);
    }
}

// A member's own type parameters are independent of the type writing
// the receiver. Project just those requirements onto the contract member.
class MethodInputs {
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

function methodArguments(program: Program, method: DeclarationId, contract: DeclarationId): Arguments {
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

class Solver {
    private readonly program: borrow<Program, program>;
    readonly needs: borrow<Needs, needs>;
    private readonly methods: MethodInputs;
    private work: Work;
    private roots: PairIndex;
    private source: PairIndex;
    private shapes: PairIndex;
    private stack: List<Request>;
    private publishing: boolean;
    heads: Heads;
    facts: origins<Questions, needs>;
    terms: Terms;
    supplied: Suppliers;
    private named: PairIndex;
    private closed: PairIndex;
    private mappedShapes: PairIndex;
    private directShapes: PairIndex;
    private typeValues: List<List<Supplier>>;
    private empty: List<Supplier>;
    values: List<List<Supplier>>;

    constructor(program: Program, selected: Selection, needs: Needs, language: Language) {
        this.program = program;
        this.needs = needs;
        this.methods = new MethodInputs(program);
        this.work = new Work(needs.count());
        this.roots = new PairIndex();
        this.source = new PairIndex();
        this.shapes = new PairIndex();
        this.stack = createList<Request>();
        this.publishing = false;
        this.heads = new Heads();
        this.facts = new Questions(program, needs, language);
        this.terms = new Terms();
        this.supplied = new Suppliers();
        this.named = new PairIndex();
        this.closed = new PairIndex();
        this.mappedShapes = new PairIndex();
        this.directShapes = new PairIndex();
        this.typeValues = createList<List<Supplier>>();
        this.empty = createList<Supplier>();
        this.values = createList<List<Supplier>>();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (selected.facts.index.body(i)) {
                const owner = program.rows.sourceOwner(id);
                if (owner !== null) {
                    this.source.insert(owner.position, 0, i);
                    const key = program.instance(id).application;
                    if (key.owner !== null) {
                        this.shapes.insert(owner.position, key.owner.position, i);
                    }
                }
            }
        }
    }

    direct(id: NeedId): RequirementId | null {
        const stored = this.roots.lookup(id.position, 0);
        return stored === null ? null : new Id<Requirement>(stored);
    }

    private insert(this: mut<Solver>, own: DeclarationId, request: Request): RequirementId {
        const id = request.id;
        let place = own;
        const names = receiverNames(this.program, own);
        const normalized = this.terms.substitute(this.program, request.subject, names);
        const contract = carries(this.program, this.terms, request.contract, names);
        if (request.onClass) {
            const enclosing = this.program.rows.enclosing.lookup(own.position, 0);
            if (enclosing !== null) {
                const parent = new Id<Declaration>(enclosing);
                if (
                    fits(this.program, this.terms, normalized, parent) &&
                    (contract === null || fits(this.program, this.terms, contract, parent))
                ) {
                    place = parent;
                }
            }
        }
        const answer = this.facts.answer(id);
        const before = this.heads.revision;
        const result = this.heads.include(
            this.program,
            this.facts,
            new Requirement(own, place, id, normalized, contract, answer),
        );
        if (before === this.heads.revision) {
            return result;
        }
        if (this.publishing) {
            throw new Error("Unsettled requirement during supplier publication");
        }
        this.work.changed(place);
        if (
            this.methods.count(place) !== 0 &&
            (!fits(this.program, this.terms, normalized, place) ||
                (contract !== null && !fits(this.program, this.terms, contract, place)))
        ) {
            return result;
        }
        for (let i: uint32 = 0; i < this.methods.count(place); i += 1) {
            const member = this.methods.at(place, i);
            const map = methodArguments(this.program, place, member);
            const subject = this.terms.substitute(this.program, normalized, map);
            const onMember = carries(this.program, this.terms, contract, map);
            const size = this.heads.revision;
            this.heads.include(
                this.program,
                this.facts,
                new Requirement(member, member, id, subject, onMember, answer),
            );
            if (this.heads.revision !== size) {
                this.work.changed(member);
            }
        }
        return result;
    }

    private read(
        this: mut<Solver>,
        language: Language,
        use: NeedId,
        target: DeclarationId,
        map: Arguments,
        out: mut<List<Request>>,
        unique: boolean,
    ): void {
        if (!this.publishing) {
            this.work.watch(use, target);
        }
        const head = this.heads.of(target);
        for (let i: uint32 = 0; i < head.count(); i += 1) {
            const row = this.heads.at(head.at(i));
            const id = row.need;
            const subject = this.terms.substitute(this.program, row.subject, map);
            const onClass = language.onClass(this.facts.need(id));
            const next = new Request(id, subject, carries(this.program, this.terms, row.contract, map), onClass);
            if (unique) {
                include(out, this.program, this.facts, next);
            } else {
                appendRow(out, next);
            }
        }
    }
    private target(term: TypeId, method: DeclarationId | null): InstanceId | null {
        if (method === null) {
            return null;
        }
        const resolved = this.program.types.open(term)
            ? this.source.lookup(method.position, 0)
            : this.shapes.lookup(method.position, term.position);
        return resolved === null ? null : new Id<InstanceKey>(resolved);
    }

    private inputs(this: mut<Solver>, language: Language, use: NeedId, destination: mut<List<Request>>): void {
        const current = this.needs.at(use);
        const fact = current.fact;
        const to = callee(this.program, current);
        if (to === null) {
            return;
        }
        let map = new Arguments();
        if (is<Call>(fact)) {
            const key = fact.open;
            if (key === null) {
                throw new Error("No arguments for a declared call");
            }
            const receiver = key.owner;
            if (receiver !== null) {
                const base = application(this.program, receiver, map);
                if (base !== null && !base.same(to)) {
                    this.read(language, use, base, map, destination, false);
                }
            }
            if (is<RequirementKey>(key)) {
                application(this.program, key.contract, map);
            }
            map.apply(this.program, to, key.actuals);
        } else {
            application(this.program, current.subject, map);
        }
        this.read(language, use, to, map, destination, false);
    }

    private parts(
        this: mut<Solver>,
        language: Language,
        use: NeedId,
        request: Request,
        method: DeclarationId | null,
        supply: Supply,
    ): List<Request> {
        const subject = request.subject;
        const term = this.terms.term(subject);
        let parts = createList<Request>();
        const receiver = owner(this.program, term);
        if (receiver !== null) {
            const map = mapped(this.program, this.terms, subject, receiver);
            this.read(language, use, receiver, map, parts, true);
            if (method !== null) {
                this.read(language, use, method, map, parts, true);
            }
        }
        for (let i: uint32 = 0; i < rowCount(supply.parts); i += 1) {
            const part = rowAt(supply.parts, i);
            const at = part.at;
            const child = at === null ? subject : this.terms.part(this.program, subject, at);
            const id = this.facts.part(this.program, language, use, part.fact, this.terms.term(child));
            const contract = id.same(request.id) ? request.contract : bound(this.facts.need(id));
            const item = new Request(id, child, contract, part.onClass);
            include(parts, this.program, this.facts, item);
        }
        return move(parts);
    }

    private record(
        this: mut<Solver>,
        term: TypeId,
        id: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        method: DeclarationId | null,
    ): void {
        if (this.publishing) {
            const target = this.target(term, method);
            this.supplied.record(new Supplied(term, id, contract, form, null, target));
        }
    }

    // A nested type can be needed only by a supplier. Its open term is
    // relative to the caller, even when its outer constructor came from a callee.
    private writeType(this: mut<Solver>, language: Language, use: NeedId, subject: Subject): void {
        const term = this.terms.term(subject);
        if (!this.program.types.open(term) || is<Variable>(this.program.types.at(term).shape)) {
            return;
        }
        const scope = this.needs.at(use).own.position;
        const index = rowCount(this.typeValues);
        if (this.publishing) {
            const known = is<Id<TypeRow>>(subject)
                ? this.directShapes.insert(scope, subject.position, index)
                : this.mappedShapes.insert(scope, subject.position, index);
            if (known !== null) {
                return;
            }
            appendRow(this.typeValues, createList<Supplier>());
        }
        const shape = this.program.types.at(term).shape;
        const child = singleChild(shape);
        const parts = children(shape);
        if (child !== null) {
            const map = this.terms.mapping(this.program, subject);
            const nested = this.terms.substitute(this.program, child, map);
            this.writeType(language, use, nested);
        }
        if (parts !== null) {
            const map = this.terms.mapping(this.program, subject);
            for (let i: uint32 = 0; i < parts.count; i += 1) {
                const next = this.program.types.argument(parts, i);
                const nested = this.terms.substitute(this.program, next, map);
                this.writeType(language, use, nested);
            }
        }
        const name = owner(this.program, term);
        const alias = name === null ? declared(this.program.types, term) : null;
        const declaration = name ?? (alias === null ? null : alias.declaration);
        if (declaration === null) {
            return;
        }
        const map = mapped(this.program, this.terms, subject, declaration);
        let requests = createList<Request>();
        this.read(language, use, declaration, map, requests, false);
        let values = createList<Supplier>();
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const request = rowAt(requests, i);
            if (sameSubject(subject, request.subject)) {
                const root = this.insert(this.needs.at(use).own, request);
                appendRow<Supplier>(values, new FromCaller(root));
            } else {
                const value = this.provide(language, use, request);
                appendRow<Supplier>(values, move(value));
            }
        }
        if (this.publishing) {
            replaceRow(this.typeValues, index, move(values));
        }
    }

    private concrete(this: mut<Solver>, term: TypeId, id: NeedId, contract: Subject | null): Supplier {
        const checked = this.supplied.at(term, id, contract);
        if (checked !== null) {
            const excluded = checked.excluded;
            if (excluded !== null) {
                return new Unreachable(id, excluded, term, contract);
            }
            if (checked.answer !== null) {
                return new FromTerm(term, contract);
            }
        }
        if (this.publishing) {
            const method = implementation(this.program, term, this.facts.need(id));
            this.record(term, id, contract, null, method);
        }
        return new FromTerm(term, contract);
    }

    private provide(this: mut<Solver>, language: Language, use: NeedId, request: Request): Supplier {
        const subject = request.subject;
        const term = this.terms.term(subject);
        const own = this.needs.at(use).own;
        if (!this.program.types.open(term)) {
            return this.concrete(term, request.id, request.contract);
        }
        if (is<Variable>(this.program.types.at(term).shape)) {
            return new FromCaller(this.insert(own, request));
        }
        const expanding = this.facts.ranges.get(use).expands;
        let grows = expanding && !is<Id<TypeRow>>(subject);
        for (let i: uint32 = 0; i < rowCount(this.stack); i += 1) {
            const frame = rowAt(this.stack, i);
            if (frame.id.same(request.id) && this.terms.term(frame.subject).same(term)) {
                if (sameSubject(frame.subject, subject) && sameContract(frame.contract, request.contract)) {
                    throw new Error("Circular construction of the same supplier");
                }
                grows = true;
            }
        }
        const supply = language.supply(request.id, this.facts.need(request.id), term, grows);
        if (grows) {
            for (let i: uint32 = 0; i < rowCount(supply.parts); i += 1) {
                if (rowAt(supply.parts, i).at === null) {
                    throw new Error("An expanding supplier requires a proper part");
                }
            }
        }
        const method = implementation(this.program, term, this.facts.need(request.id));
        this.record(term, request.id, request.contract, supply.form, method);
        const requests = this.parts(language, use, request, method, supply);
        appendRow(this.stack, request);
        this.writeType(language, use, subject);
        let parts = createList<Supplier>();
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const next = rowAt(requests, i);
            if (sameSubject(subject, next.subject)) {
                const caller = this.insert(own, next);
                appendRow<Supplier>(parts, new FromCaller(caller));
            } else {
                const supplier = this.provide(language, use, next);
                appendRow<Supplier>(parts, move(supplier));
            }
        }
        popRow(this.stack);
        return new Built(subject, request.contract, supply.form, move(parts));
    }

    private evaluate(this: mut<Solver>, language: Language, use: NeedId): List<Supplier> {
        let values = createList<Supplier>();
        const current = this.needs.at(use);
        if (is<Shape>(current.fact) && is<Parameter>(this.facts.answer(use))) {
            const request = new Request(use, current.subject, bound(current), language.onClass(current));
            const supplier = this.provide(language, use, request);
            appendRow<Supplier>(values, move(supplier));
        } else {
            let inputs = createList<Request>();
            this.inputs(language, use, inputs);
            for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
                const supplier = this.provide(language, use, rowAt(inputs, i));
                appendRow<Supplier>(values, move(supplier));
            }
        }
        return move(values);
    }

    solve(this: mut<Solver>, language: Language): void {
        const count = this.needs.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<Need>(i);
            const row = this.needs.at(id);
            const fact = row.fact;
            const shape = is<Shape>(fact);
            const direct = is<Call>(fact) && is<InstanceKey>(fact.open);
            const extra = is<Parameter>(this.facts.answer(id));
            if (!shape && (!direct || extra)) {
                const request = new Request(id, row.subject, bound(row), language.onClass(row));
                const head = this.insert(row.own, request);
                this.roots.insert(i, 0, head.position);
            }
            if (shape || is<Call>(fact)) {
                this.work.ask(id);
            }
        }
        while (true) {
            const use = this.work.take();
            if (use === null) {
                break;
            }
            this.evaluate(language, use);
        }
        this.publishing = true;
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<Need>(i);
            const need = this.needs.at(id);
            if (is<Shape>(need.fact)) {
                this.named.insert(need.own.position, need.subject.position, i);
            }
            const values = this.evaluate(language, id);
            appendRow(this.values, move(values));
        }
    }

    closeTypes(this: mut<Solver>, selected: Selection, language: Language): void {
        const demands = selected.facts.demand;
        for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
            const subject = rowAt(demands, i).subject;
            if (!is<Id<TypeRow>>(subject) || this.program.types.open(subject)) {
                continue;
            }
            let map = new Arguments();
            const declaration = application(this.program, subject, map);
            if (declaration === null || this.closed.lookup(subject.position, 0) !== null) {
                continue;
            }
            const rows = this.heads.of(declaration);
            if (rows.count() === 0) {
                continue;
            }
            let parts = createList<Supplier>();
            for (let j: uint32 = 0; j < rows.count(); j += 1) {
                const row = this.heads.at(rows.at(j));
                const id = row.need;
                const term = this.terms.substitute(this.program, row.subject, map);
                const contract = carries(this.program, this.terms, row.contract, map);
                if (is<Id<TypeRow>>(term) && !this.program.types.open(term)) {
                    const supplier = this.concrete(term, id, contract);
                    appendRow<Supplier>(parts, move(supplier));
                } else {
                    // The outer term may not occur as a closed type anywhere.
                    // Construct it from the closed arguments of this type use.
                    const request = new Request(id, term, contract, false);
                    const supplier = this.provide(language, id, request);
                    appendRow<Supplier>(parts, move(supplier));
                }
            }
            this.closed.insert(subject.position, 0, rowCount(this.values));
            appendRow(this.values, move(parts));
        }
    }

    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        if (!is<Id<TypeRow>>(term)) {
            const at = own === null ? null : this.mappedShapes.lookup(own.position, term.position);
            if (at === null) {
                throw new Error("Missing remapped type in this definition");
            }
            return rowAt(this.typeValues, at);
        }
        if (!this.program.types.open(term)) {
            const index = this.closed.lookup(term.position, 0);
            return index === null ? this.empty : rowAt(this.values, index);
        }
        if (own === null) {
            throw new Error("Open type without its enclosing declaration");
        }
        const mapped = this.directShapes.lookup(own.position, term.position);
        if (mapped !== null) {
            return rowAt(this.typeValues, mapped);
        }
        const index = this.named.lookup(own.position, term.position);
        if (index === null) {
            throw new Error("No written type in this declaration");
        }
        const rows = rowAt(this.values, index);
        if (rowCount(rows) === 1 && is<Parameter>(this.facts.answer(new Id<Need>(index)))) {
            const first = rowAt(rows, 0);
            if (is<Built>(first)) {
                return first.parts;
            }
        }
        return rows;
    }
}
function contains(need: Need, site: Site): boolean {
    for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
        if (rowAt(need.sites, i).same(site)) {
            return true;
        }
    }
    return false;
}

function rank(check: SiteCheck): uint32 {
    const policy = check.policy;
    return is<AlwaysCheck>(policy) ? 2 : is<TestOnly>(policy) ? 1 : 0;
}

function join(first: SiteCheck | null, next: SiteCheck | null): SiteCheck | null {
    if (first === null || next === null) {
        return first ?? next;
    }
    const left = first.fault;
    const right = next.fault;
    if (left !== null && right !== null && (left.label !== right.label || left.text !== right.text)) {
        throw new Error("Different failure continuations at a joined check");
    }
    const policy = rank(next) > rank(first) || first.policy === null ? next.policy : first.policy;
    return new SiteCheck(policy, left ?? right, first.fails || next.fails);
}

function selectedTarget(groups: Groups, target: InstanceId | ExternalId | null): InstanceId | ExternalId | null {
    if (target === null) {
        return null;
    }
    if (is<Id<ExternalKey>>(target)) {
        return groups.external(target) ?? target;
    }
    const group = groups.body(target);
    if (!is<Id<InstanceKey>>(group)) {
        throw new Error("A method cannot be represented by an arrow");
    }
    return group;
}

function actual(program: Program, root: InstanceId, declaration: DeclarationId, type: TypeId): TypeId | null {
    const shape = program.types.at(type).shape;
    if (!is<Variable>(shape) || shape.asked) {
        return null;
    }
    const key = program.instance(root).application;
    if (shape.declaration.same(declaration)) {
        return shape.position < key.actuals.count ? program.at(key.actuals, shape.position) : null;
    }
    const receiver = key.owner;
    if (receiver !== null) {
        const name = owner(program, receiver);
        if (name !== null && name.same(shape.declaration) && shape.position < program.types.argumentCount(receiver)) {
            return program.types.argument(receiver, shape.position);
        }
    }
    return null;
}

// Add executable answers only from selected uses. In particular an open
// implementation is not the closed routine at the same numeric position.
function closedUses(program: Program, selected: Selection, solver: mut<Solver>, groups: Groups, uses: Uses): void {
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const root = new Id<InstanceKey>(i);
        const declaration = program.rows.sourceOwner(root);
        if (declaration === null) {
            continue;
        }
        let bindings = new Arguments();
        const call = program.instance(root).application;
        if (call.owner !== null) {
            application(program, call.owner, bindings);
        }
        bindings.apply(program, declaration, call.actuals);
        const rows = solver.needs.of(declaration);
        for (let j: uint32 = 0; j < rows.count(); j += 1) {
            const id = rows.at(j);
            const row = solver.needs.at(id);
            const term = actual(program, root, declaration, row.subject);
            if (term === null) {
                continue;
            }
            const fact = row.fact;
            const contract = carries(program, solver.terms, bound(row), bindings);
            if (is<Call>(fact) && !is<RequirementKey>(fact.open)) {
                continue;
            }
            for (let k: uint32 = 0; k < rowCount(row.sites); k += 1) {
                const site = rowAt(row.sites, k);
                const path = uses.path(root, site.path);
                let excluded: Site | null = null;
                let answer: InstanceId | ExternalId | null = null;
                if (path === null) {
                    const proof = program.instance(root).code.body.rows.template;
                    if (proof === null || rowCount(proof.choices) === 0) {
                        throw new Error("Missing arrow without a checked exclusion");
                    }
                    excluded = site;
                } else if (is<Point>(site.at)) {
                    if (is<Choice>(fact)) {
                        if (uses.test(path, site) === null) {
                            excluded = site;
                        }
                    } else if (uses.excluded(path, site)) {
                        excluded = site;
                    } else if (is<Call>(fact)) {
                        answer = selectedTarget(groups, uses.target(path, site));
                    }
                }
                solver.supplied.record(new Supplied(term, id, contract, null, excluded, answer));
            }
        }
    }
}

export class Requirements {
    private readonly program: borrow<Program, program>;
    private readonly solved: origins<Solver, program | needs>;
    private readonly representatives: origins<Groups, needs>;
    private readonly raised: PairIndex;
    private readonly uses: origins<Uses, program | selected | needs>;

    constructor(
        program: Program,
        selected: Selection,
        needs: Needs,
        links: owned<ExternalForms | null>,
        language: Language,
    ) {
        const groups = new Groups(program, selected, needs, move(links));
        const uses = new Uses(program, selected, needs);
        let result = new Solver(program, selected, needs, language);
        closedUses(program, selected, result, groups, uses);
        result.solve(language);
        result.closeTypes(selected, language);
        result.terms.prepare(program);
        this.program = program;
        this.solved = move(result);
        this.representatives = move(groups);
        this.raised = familyLoans(program, selected, needs.written);
        this.uses = move(uses);
    }

    declared(): borrow<Needs, this> {
        return this.solved.needs;
    }

    need(id: NeedId): borrow<Need, this> {
        return this.solved.facts.need(id);
    }

    at(id: RequirementId): borrow<Requirement, this> {
        return this.solved.heads.at(id);
    }

    loans(): borrow<PairIndex, this> {
        return this.raised;
    }

    groups(): borrow<Groups, this> {
        return this.representatives;
    }

    terms(): borrow<Terms, this> {
        return this.solved.terms;
    }

    private requireUse(written: BodyId, need: NeedId, site: Site): void {
        const item = this.declared().at(need);
        if (!contains(item, site)) {
            throw new Error("Need does not occur at this site");
        }
        const root = is<Id<InstanceKey>>(written) ? written : this.program.closure(written).owner;
        const source = this.program.rows.sourceOwner(root);
        if (source === null || !source.same(item.own) || is<FieldSite>(site.at)) {
            throw new Error("Site is outside its declaration");
        }
        if (is<Id<InstanceKey>>(written)) {
            if (site.path !== 0) {
                throw new Error("Arrow use at a function root");
            }
        } else {
            const arrow = this.program.closure(written).code.body.rows.template;
            if (arrow === null || arrow.path !== site.path) {
                throw new Error("Use belongs to another arrow");
            }
        }
    }

    test(application: BodyId, need: NeedId, site: Site): TestAnswer | Unreachable {
        this.requireUse(application, need, site);
        if (!is<Choice>(this.need(need).fact)) {
            throw new Error("The need is not a type test");
        }
        const answer = this.uses.test(application, site);
        if (answer === null) {
            return new Unreachable(need, site, this.need(need).subject, null);
        }
        if (is<IdList<TypeRow>>(answer)) {
            return new TestAnswer(null, move(answer));
        }
        return new TestAnswer(answer, new IdList<TypeRow>());
    }

    direct(need: NeedId): RequirementId | null {
        return this.solved.direct(need);
    }

    exclusion(supplier: Unreachable): boolean {
        const subject = supplier.subject;
        if (!is<Id<TypeRow>>(subject)) {
            return false;
        }
        const row = this.solved.supplied.at(subject, supplier.need, supplier.contract);
        if (row === null) {
            return false;
        }
        const site = row.excluded;
        return site !== null && site.same(supplier.site) && contains(this.need(row.need), site);
    }

    supplied(): borrow<List<Supplied>, this> {
        return this.solved.supplied.rows;
    }

    range(need: NeedId): borrow<Range, this> {
        return this.solved.facts.ranges.get(need);
    }

    answer(need: NeedId): Answer {
        const direct = this.direct(need);
        return direct === null ? this.solved.facts.answer(need) : this.at(direct).answer;
    }

    of(own: DeclarationId): IdList<Requirement> {
        return this.solved.heads.of(own);
    }

    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        return this.solved.type(own, term);
    }

    supply(written: BodyId, need: NeedId, site: Site): borrow<List<Supplier>, this> {
        this.requireUse(written, need, site);
        return rowAt(this.solved.values, need.position);
    }

    events(): borrow<Uses, this> {
        return this.uses;
    }

    check(written: BodyId, need: NeedId, site: Site, application: InstanceId | null): SiteCheck | null {
        this.requireUse(written, need, site);
        if (application !== null) {
            const body = this.uses.path(application, site.path);
            if (body === null) {
                return null;
            }
            this.requireUse(body, need, site);
            return this.uses.check(body, site);
        }
        const members = this.representatives.members(written);
        let answer: SiteCheck | null = null;
        for (let i: uint32 = 0; i < rowCount(members); i += 1) {
            answer = join(answer, this.uses.check(rowAt(members, i), site));
        }
        return answer;
    }
}
