import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueKIND01, issueCALL06, issueIMPL02 } from "../../diagnostics/codes.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { defaultOf } from "../../names/bindings/arguments.js";
import { headOf, typeParameters } from "../../names/bindings/inputs.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type borrow, type mut, type uint32, is, Error } from "../../platform/core.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindAbsence, kindVoid, kindInterface } from "../../types/domains/domains.js";
import {
    ConstructorInput,
    Assumption,
    Scope,
    type Subject,
    subjectOf,
    subjectType,
    subjectScope,
    type ScopeId,
} from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { match, Pattern, Apart, Blocked } from "../../types/relations/matching.js";
import { supportsCopy, supportsPlain, CopyRequirement } from "../../types/relations/relations.js";
import { RecordFields } from "../../types/rows/records.js";
import {
    Application,
    Variable,
    Capability,
    Claim,
    Equal,
    Fields,
    Together,
    Either,
    conditionTerms,
    noArguments,
    TypeRange,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { tuple, type Filled } from "../contracts/applications.js";
import type { MethodPair } from "../contracts/interfaces.js";
import { Premises } from "../types/annotations.js";
import { ThreadClaim } from "../types/threads.js";
import { fieldOn, meetsFields } from "./shape-bounds.js";
import { slotsOnly } from "../contracts/interfaces.js";
import type { OperatorEvidence } from "../contracts/contracts.js";
import { accessSupplier, AccessSlot, binarySlot, BinarySlot, independentResult } from "./operator-bounds.js";
import { prepareShape } from "./shapes.js";

export function appliedPromise(headers: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
    const application = headers.types().at(type).shape;
    if (!is<Application>(application)) {
        return null;
    }
    const formal = headers.types().at(application.head).shape;
    if (!is<Variable>(formal)) {
        return null;
    }
    const input = headers.types().bounds.domain(formal.declaration, formal.position);
    if (!is<ConstructorInput>(input) || input.promise === null) {
        return null;
    }
    const promise = input.promise;
    const entries = input.entries;
    let actuals = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        actuals.append(headers.types().argument(type, i));
    }
    const scope = tuple(headers.editTypes(), entries, actuals, null);
    return headers.project(scope, promise, reports, site);
}

export class Question implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly site: NodeId;

    constructor(subject: Subject, predicate: TypeId, captures: TypeRange, site: NodeId) {
        this.subject = subject;
        this.predicate = predicate;
        this.captures = captures;
        this.site = site;
    }
}

export class Proven implements ImplicitlyCopyable {
    readonly bindings: TypeRange;
    readonly supplier: NodeId | null;
    readonly specialization: TypeRange;

    constructor(bindings: TypeRange, supplier: NodeId | null, specialization: TypeRange) {
        this.bindings = bindings;
        this.supplier = supplier;
        this.specialization = specialization;
    }
}

export class Impossible implements ImplicitlyCopyable {}

export class Undecided implements ImplicitlyCopyable {
    readonly dependency: TypeId;

    constructor(dependency: TypeId) {
        this.dependency = dependency;
    }
}

export class Invalid implements ImplicitlyCopyable {}

export type Answer = Proven | Impossible | Undecided | Invalid;

const yes = new Proven(noArguments, null, noArguments);
const no = new Impossible();
const invalid = new Invalid();

// A proof attempt has one scope, capture tuple, requested member and use site.
// Within it the key is the subject, goal and the local branch of a premise.
class Goal implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly test: TypeId;
    readonly branch: uint32;
    constructor(type: TypeId, test: TypeId, branch: uint32) {
        this.type = type;
        this.test = test;
        this.branch = branch;
    }
}

class Fold implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly every: boolean;
    readonly choice: boolean;
    readonly save: uint32 | null;
    constructor(first: uint32, every: boolean, choice: boolean, save: uint32 | null) {
        this.first = first;
        this.every = every;
        this.choice = choice;
        this.save = save;
    }
}

// Keep thread obligations on the selected derivation. Checking an unsuccessful
// arm or an unused alternative must never publish an obligation for a worker.
class Obligations implements ImplicitlyCopyable {
    readonly left: uint32;
    readonly right: uint32;
    readonly claim: ThreadClaim | null;
    constructor(left: uint32, right: uint32, claim: ThreadClaim | null) {
        this.left = left;
        this.right = right;
        this.claim = claim;
    }
}

class Result implements ImplicitlyCopyable {
    readonly answer: Answer;
    readonly obligations: uint32;
    constructor(answer: Answer, obligations: uint32) {
        this.answer = answer;
        this.obligations = obligations;
    }
}

// A null slot needs another visit. An active slot remembers when it
// opened so a provisional result cannot outlive a circular dependency.
class Active implements ImplicitlyCopyable {
    readonly cycles: uint32;
    constructor(cycles: uint32) {
        this.cycles = cycles;
    }
}

type Entry = Active | Result | null;

class Select implements ImplicitlyCopyable {
    readonly slot: BinarySlot;
    readonly first: uint32;
    readonly count: uint32;
    constructor(slot: BinarySlot, first: uint32, count: uint32) {
        this.slot = slot;
        this.first = first;
        this.count = count;
    }
}

type Work = Goal | Fold | Select | Result;

function compatible(first: Proven, second: Proven): boolean {
    if (first.bindings.count !== 0 && second.bindings.count !== 0 && first.bindings.domain !== second.bindings.domain) {
        return false;
    }
    const a = first.supplier;
    const b = second.supplier;
    return a === null || b === null || (a.same(b) && first.specialization.domain === second.specialization.domain);
}

function combine(first: Proven, second: Proven): Proven {
    const bindings = first.bindings.count === 0 ? second.bindings : first.bindings;
    return first.supplier === null
        ? new Proven(bindings, second.supplier, second.specialization)
        : new Proven(bindings, first.supplier, first.specialization);
}

class Proof {
    private readonly bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private reports: mut<Reports, reports>;
    private readonly site: Span;
    private readonly origin: NodeId;
    private candidates: List<OperatorEvidence>;
    private readonly scope: ScopeId | null;
    private readonly member: NodeId | null;
    private readonly captures: TypeRange;
    private work: List<Work>;
    private results: List<Result>;
    private obligations: List<Obligations>;
    private branches: List<Goal>;
    private keys: PairIndex;
    private cache: PairIndex;
    private answers: List<Entry>;
    private cycles: uint32;

    constructor(
        bindings: Bindings,
        headers: mut<Headers>,
        request: Question | BinarySlot,
        member: NodeId | null,
        reports: mut<Reports>,
    ) {
        this.bindings = bindings;
        const site = is<BinarySlot>(request) ? request.use.site : request.site;
        const subject: Subject = is<BinarySlot>(request) ? request.use.left : request.subject;
        this.site = bindings.syntax().span(site);
        this.origin = site;
        this.candidates = createList<OperatorEvidence>();
        this.reports = reports;
        this.scope = subjectScope(headers.subjectAt(bindings, site, subject));
        this.headers = headers;
        this.member = member;
        this.captures = is<BinarySlot>(request) ? noArguments : request.captures;
        this.work = createList<Work>();
        this.results = createList<Result>();
        this.obligations = createList<Obligations>();
        this.branches = createList<Goal>();
        this.keys = new PairIndex();
        this.cache = new PairIndex();
        this.answers = createList<Entry>();
        this.cycles = 0;
    }

    private demand(): boolean {
        return this.member !== null || this.captures.count !== 0;
    }

    private conflict(this: mut<Proof>): Result {
        const code = this.member === null ? issueKIND01 : issueCALL06;
        this.reports.report(Finding.plain(code, this.site, null));
        return new Result(invalid, 0);
    }

    private link(this: mut<Proof>, left: uint32, right: uint32): uint32 {
        if (left === 0 || right === 0 || left === right) {
            return left === 0 ? right : left;
        }
        appendRow(this.obligations, new Obligations(left, right, null));
        return rowCount(this.obligations);
    }

    private publish(this: mut<Proof>, id: uint32): void {
        if (id === 0) {
            return;
        }
        let stack = createList<uint32>();
        let seen = new PairIndex();
        appendRow(stack, id);
        while (rowCount(stack) !== 0) {
            const index = popRow(stack);
            if (seen.insert(index, 0, 0) !== null) {
                continue;
            }
            const entry: Obligations = rowAt(this.obligations, index - 1);
            const claim = entry.claim;
            if (claim === null) {
                appendRow(stack, entry.right);
                appendRow(stack, entry.left);
            } else {
                appendRow(this.headers.claims, claim);
            }
        }
    }

    // A disjunction in the goal needs one proof. A disjunction in the
    // premises instead needs a proof under each of its possible cases.
    private fold(this: mut<Proof>, group: Fold): Result {
        let failed = false;
        let bad = false;
        let waiting: Undecided | null = null;
        let proof: Proven | null = null;
        let pending: uint32 = 0;
        let conflict = false;
        const base = group.save === null ? rowCount(this.results) - group.first : group.first;
        while (rowCount(this.results) > base) {
            const item = popRow(this.results);
            const next = item.answer;
            if (is<Invalid>(next)) {
                bad = true;
            } else if (is<Impossible>(next)) {
                failed = true;
            } else if (is<Undecided>(next)) {
                waiting = next;
            } else if (proof === null) {
                proof = next;
                pending = item.obligations;
            } else if (!compatible(proof, next)) {
                conflict = true;
            } else if (group.every) {
                proof = combine(proof, next);
                pending = this.link(item.obligations, pending);
            } else {
                proof = next;
                pending = item.obligations;
            }
        }
        if (bad) {
            return new Result(invalid, 0);
        }
        if (group.every && failed) {
            return new Result(no, 0);
        }
        if (conflict) {
            return this.conflict();
        }
        if (waiting !== null && (group.every || proof === null || (group.choice && this.demand()))) {
            return new Result(waiting, 0);
        }
        if (proof !== null) {
            return new Result(proof, pending);
        }
        return new Result(group.every ? yes : no, 0);
    }

    private submit(this: mut<Proof>, answer: Answer): void {
        appendRow<Work>(this.work, new Result(answer, 0));
    }

    private compare(this: mut<Proof>, actual: TypeId, expected: TypeId): Answer {
        const result = match(
            this.headers.editTypes(),
            new Pattern(actual, expected, this.captures),
            this.site,
            this.reports,
        );
        if (result === null) {
            return invalid;
        }
        if (is<Apart>(result)) {
            return no;
        }
        if (is<Blocked>(result)) {
            return new Undecided(result.term);
        }
        return new Proven(result, null, noArguments);
    }

    private unknown(goal: Goal): Answer {
        const types: borrow<Types> = this.headers.types();
        if (types.open(goal.type)) {
            return new Undecided(goal.type);
        }
        return types.open(goal.test) ? new Undecided(goal.test) : no;
    }

    private fields(this: mut<Proof>, goal: Goal, record: TypeId): Answer {
        const actual = subjectOf(this.scope, goal.type);
        if (!prepareShape(this.bindings, this.headers, goal.type, this.site, this.reports)) {
            return invalid;
        }
        if (this.captures.count === 0 && !this.headers.types().open(record)) {
            return meetsFields(this.bindings, this.headers, actual, record) ? yes : this.unknown(goal);
        }
        const count = this.headers.types().recordNames(record).count;
        if (!this.reports.admitWork(chargeRelation, count, this.site)) {
            return invalid;
        }
        let found = new RecordFields();
        for (let i: uint32 = 0; i < count; i += 1) {
            const name = this.headers.types().fieldName(record, i);
            const field = fieldOn(this.bindings, this.headers, actual, name);
            if (field === null) {
                return this.unknown(goal);
            }
            found.part(name, field.type, this.headers.types().fieldAccess(record, i));
        }
        const shape = this.headers.editTypes().record(found, this.reports, this.site);
        return shape === null ? invalid : this.compare(shape, record);
    }

    private capability(this: mut<Proof>, goal: Goal, grant: Capability): void {
        const actual = subjectOf(this.scope, goal.type);
        const role = grant.declaration;
        const copy = role.transferRequirement();
        const thread = role.threadRequirement();
        let met = false;
        if (thread !== null) {
            if (thread.send && this.headers.types().kind(goal.type).same(kindVoid)) {
                this.submit(yes);
                return;
            }
            const mark = this.headers.claimMark();
            const claim = new ThreadClaim(this.site, actual, thread);
            met = this.headers.requireThread(this.bindings.syntax(), claim, this.reports);
            this.headers.rewindClaims(mark);
            if (met) {
                appendRow(this.obligations, new Obligations(0, 0, claim));
                appendRow<Work>(this.work, new Result(yes, rowCount(this.obligations)));
                return;
            }
        } else if (copy !== null) {
            met = supportsCopy(this.headers.types(), actual, new CopyRequirement(copy), this.reports, this.site);
        } else if (role.isPlain()) {
            met = supportsPlain(this.headers.types(), actual, this.reports, this.site);
        } else if (role.isNonNull()) {
            const types: borrow<Types> = this.headers.types();
            const count = types.memberCount(goal.type);
            if (count > 1) {
                appendRow<Work>(this.work, new Fold(count, true, false, null));
                for (let n = count; n > 0; n -= 1) {
                    appendRow<Work>(this.work, new Goal(types.member(goal.type, n - 1), goal.test, goal.branch));
                }
                return;
            }
            const kind = types.kind(goal.type);
            met = !kind.same(kindAbsence) && !kind.same(kindVoid) && !kind.open();
        }
        const result = met ? yes : this.unknown(goal);
        this.submit(result);
    }

    private supplied(this: mut<Proof>, goal: Goal, contract: TypeId, offered: TypeId, site: NodeId | null): Answer {
        const answer = this.compare(offered, contract);
        const member = this.member;
        if (!is<Proven>(answer) || member === null) {
            return answer;
        }
        const required = this.bindings.ownerOf(member);
        if (required === null) {
            return no;
        }
        const parent = this.bindings.parent(required);
        if (parent === null || !parent.same(this.headers.types().nominalOwner(offered))) {
            // This is a prerequisite of the supplier, not the demanded member.
            return answer;
        }
        if (site === null) {
            return new Proven(
                answer.bindings,
                this.bindings.definition(required),
                this.headers.types().actuals(offered),
            );
        }
        const head = headOf(this.bindings.syntax(), site);
        const method = this.headers.implementation(head, required);
        if (method === null) {
            return this.unknown(goal);
        }
        return new Proven(answer.bindings, this.bindings.definition(method), this.headers.types().actuals(goal.type));
    }

    // The obligations of a candidate are children of the current goal.
    // Requiring the same operation again therefore meets the active key.
    private candidate(this: mut<Proof>, evidence: OperatorEvidence, branch: uint32): void {
        const scope = evidence.scope;
        if (scope === null) {
            this.submit(yes);
            return;
        }
        let goals = createList<Goal>();
        for (let i: uint32 = 0; i < scope.count; i += 1) {
            const formal = this.headers.types().parameterAt(scope.owner, i);
            if (formal === null) {
                continue;
            }
            const actual = this.headers.types().argument(scope.actuals, i);
            const count = rowCount(this.headers.types().bounds.conditions(formal));
            for (let j: uint32 = 0; j < count; j += 1) {
                const test: TypeId = rowAt(this.headers.types().bounds.conditions(formal), j).predicate;
                const applied = this.headers.project(scope, test, this.reports, this.site);
                if (applied === null) {
                    this.submit(invalid);
                    return;
                }
                appendRow(goals, new Goal(actual, applied, branch));
            }
        }
        appendRow<Work>(this.work, new Fold(rowCount(goals), true, false, null));
        while (rowCount(goals) !== 0) {
            appendRow<Work>(this.work, popRow(goals));
        }
    }

    private selected(this: mut<Proof>, step: Select): Result {
        let chosen: OperatorEvidence | null = null;
        let obligations: uint32 = 0;
        let blocked: Undecided | null = null;
        let bad = false;
        let ambiguous = false;
        for (let i: uint32 = 0; i < step.count; i += 1) {
            const result = popRow(this.results);
            const answer = result.answer;
            if (is<Invalid>(answer)) {
                bad = true;
            } else if (is<Undecided>(answer)) {
                blocked = answer;
            } else if (is<Proven>(answer)) {
                if (chosen !== null) {
                    ambiguous = true;
                }
                chosen = rowAt(this.candidates, step.first + i);
                obligations = result.obligations;
            }
        }
        if (bad || ambiguous) {
            return new Result(bad ? invalid : no, 0);
        }
        if (blocked !== null || chosen === null) {
            return new Result(blocked ?? no, 0);
        }
        const slot = step.slot;
        if (!independentResult(this.headers, chosen.result, this.origin, this.bindings, this.reports)) {
            return new Result(no, 0);
        }
        const answer = this.compare(chosen.result, slot.result);
        if (!is<Proven>(answer)) {
            return new Result(answer, 0);
        }
        const member = this.member;
        if (member === null || !member.same(this.bindings.definition(slot.method))) {
            return new Result(answer, obligations);
        }
        const source = this.bindings.definition(chosen.method ?? slot.method);
        const scope = chosen.scope;
        return new Result(
            new Proven(answer.bindings, source, scope === null ? noArguments : scope.actuals),
            obligations,
        );
    }

    private structural(this: mut<Proof>, goal: Goal, contract: TypeId): void {
        const owner = this.headers.types().nominalOwner(contract);
        const syntax = this.bindings.syntax();
        let args = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.headers.types().argumentCount(contract); i += 1) {
            args.append(this.headers.types().argument(contract, i));
        }
        const scope = this.headers.editTypes().environment(owner, args, goal.type);
        let end = owner.position + 1;
        while (end < this.bindings.count() && syntax.belongsTo(end, owner.position)) {
            end += 1;
        }
        appendRow<Work>(this.work, new Fold(end - owner.position - 1, true, false, null));
        for (let i = owner.position + 1; i < end; i += 1) {
            const method = this.bindings.declarationAt(i);
            const written = this.headers.typeAt(this.bindings.definition(method));
            const signature = written === null ? null : this.headers.project(scope, written, this.reports, this.site);
            if (signature === null) {
                this.submit(invalid);
                continue;
            }
            const slot = binarySlot(this.bindings, this.headers, method, signature, this.origin);
            if (slot === null) {
                const access = new AccessSlot(method, signature, this.origin);
                const selected = accessSupplier(this.bindings, this.headers, goal.type, access, this.reports);
                const member = this.member;
                if (selected === null) {
                    const answer = this.unknown(goal);
                    this.submit(answer);
                } else if (member !== null && member.same(this.bindings.definition(method))) {
                    const methodSite = this.bindings.definition(selected);
                    const specialization = this.headers.types().actuals(goal.type);
                    this.submit(new Proven(noArguments, methodSite, specialization));
                } else {
                    this.submit(yes);
                }
                continue;
            }
            if (!this.binary(slot, goal.branch)) {
                const answer = this.unknown(goal);
                this.submit(answer);
            }
        }
    }

    private binary(this: mut<Proof>, slot: BinarySlot, branch: uint32): boolean {
        const choices = this.headers.operatorCandidates(this.bindings, slot.use, this.reports);
        const count = rowCount(choices);
        if (count === 0) {
            return false;
        }
        const first = rowCount(this.candidates);
        appendRow<Work>(this.work, new Select(slot, first, count));
        for (let k: uint32 = 0; k < count; k += 1) {
            const candidate: OperatorEvidence = rowAt(choices, k);
            appendRow(this.candidates, candidate);
            this.candidate(candidate, branch);
        }
        return true;
    }

    private claims(this: mut<Proof>, goal: Goal, contract: TypeId): void {
        const owner = this.headers.types().nominalOwner(contract);
        if (this.headers.types().kind(goal.type).same(kindInterface)) {
            const answer = this.supplied(goal, contract, goal.type, null);
            this.submit(answer);
            return;
        }
        if (slotsOnly(this.bindings, owner)) {
            this.structural(goal, contract);
            return;
        }
        const offered = this.headers.offered(goal.type, owner, this.site, this.reports);
        if (offered.types.count() === 0) {
            const answer = this.unknown(goal);
            this.submit(answer);
            return;
        }
        appendRow<Work>(this.work, new Fold(offered.types.count(), false, true, null));
        for (let end = offered.types.count(); end > 0; end -= 1) {
            const answer = this.supplied(goal, contract, offered.types.at(end - 1), offered.sites.at(end - 1));
            this.submit(answer);
        }
    }

    private direct(this: mut<Proof>, goal: Goal): void {
        const shape = this.headers.types().at(goal.test).shape;
        if (is<Together | Either>(shape)) {
            const terms = conditionTerms(shape);
            const all = is<Together>(shape);
            if (!this.reports.admitWork(chargeRelation, terms.count, this.site)) {
                return;
            }
            appendRow<Work>(this.work, new Fold(terms.count, all, true, null));
            for (let end = terms.count; end > 0; end -= 1) {
                appendRow<Work>(
                    this.work,
                    new Goal(goal.type, this.headers.types().argument(terms, end - 1), goal.branch),
                );
            }
        } else if (is<Equal>(shape)) {
            const answer = this.compare(goal.type, shape.expected);
            this.submit(answer);
        } else if (is<Capability>(shape)) {
            this.capability(goal, shape);
        } else if (is<Fields>(shape)) {
            const answer = this.fields(goal, shape.record);
            this.submit(answer);
        } else if (is<Claim>(shape)) {
            this.claims(goal, shape.contract);
        } else {
            const answer = this.unknown(goal);
            this.submit(answer);
        }
    }

    // A case can expose another choice inside its own statement. Do not
    // distribute unrelated premises through the case.
    private facts(this: mut<Proof>, goal: Goal, given: TypeId, split: boolean): void {
        let remaining = new IdList<TypeRow>();
        remaining.append(given);
        while (remaining.count() !== 0) {
            if (!this.reports.admitWork(chargeRelation, 1, this.site)) {
                return;
            }
            const term = remaining.pop();
            const fact = this.headers.types().at(term).shape;
            if (term.same(goal.test) && !this.demand()) {
                this.submit(yes);
                continue;
            }
            if (is<Together>(fact)) {
                for (let n = fact.terms.count; n > 0; n -= 1) {
                    remaining.append(this.headers.types().argument(fact.terms, n - 1));
                }
            } else if (is<Either>(fact) && split && fact.terms.count !== 0) {
                const count = fact.terms.count;
                if (!this.reports.admitWork(chargeRelation, count, this.site)) {
                    return;
                }
                appendRow<Work>(this.work, new Fold(count, true, true, null));
                for (let end = count; end > 0; end -= 1) {
                    const arm = this.headers.types().argument(fact.terms, end - 1);
                    appendRow(this.branches, new Goal(goal.type, arm, goal.branch));
                    appendRow<Work>(this.work, new Goal(goal.type, goal.test, rowCount(this.branches)));
                }
            } else if (is<Equal>(fact) && !fact.expected.same(goal.type)) {
                appendRow<Work>(this.work, new Goal(fact.expected, goal.test, goal.branch));
            } else if (is<Claim>(fact)) {
                const wanted = this.headers.types().at(goal.test).shape;
                if (
                    is<Claim>(wanted) &&
                    this.headers
                        .types()
                        .nominalOwner(fact.contract)
                        .same(this.headers.types().nominalOwner(wanted.contract))
                ) {
                    const answer = this.supplied(goal, wanted.contract, fact.contract, null);
                    this.submit(answer);
                }
            } else if (is<Fields>(fact)) {
                const wanted = this.headers.types().at(goal.test).shape;
                if (is<Fields>(wanted)) {
                    appendRow<Work>(this.work, new Goal(fact.record, goal.test, goal.branch));
                }
            }
        }
    }

    private expand(this: mut<Proof>, goal: Goal): void {
        const next = this.keys.count();
        const key = this.keys.insert(goal.type.position, goal.test.position, next) ?? next;
        const free = rowCount(this.answers);
        const known = this.cache.insert(key, goal.branch, free);
        const index = known ?? free;
        if (known === null) {
            appendRow<Entry>(this.answers, new Active(this.cycles));
        } else {
            const prior: Entry = rowAt(this.answers, index);
            if (is<Active>(prior)) {
                this.cycles += 1;
                appendRow(this.results, new Result(new Undecided(goal.type), 0));
                return;
            }
            if (prior !== null) {
                appendRow(this.results, prior);
                return;
            }
            replaceRow<Entry>(this.answers, index, new Active(this.cycles));
        }
        appendRow<Work>(this.work, new Fold(rowCount(this.results), false, false, index));
        const subject = subjectOf(this.scope, goal.type);
        const count = rowCount(this.headers.types().bounds.conditions(subject));
        if (!this.reports.admitWork(chargeRelation, count, this.site)) {
            return;
        }
        for (let i = count; i > 0; i -= 1) {
            const predicate: TypeId = rowAt(this.headers.types().bounds.conditions(subject), i - 1).predicate;
            this.facts(goal, predicate, goal.branch === 0);
        }
        const promise = appliedPromise(this.headers, goal.type, this.site, this.reports);
        if (promise !== null) {
            this.facts(goal, promise, goal.branch === 0);
        }
        let path = goal.branch;
        while (path !== 0) {
            const branch: Goal = rowAt(this.branches, path - 1);
            if (branch.type.same(goal.type)) {
                this.facts(goal, branch.test, path === goal.branch);
            }
            path = branch.branch;
        }
        this.direct(goal);
    }

    run(this: mut<Proof>, request: Question | BinarySlot): Answer {
        const before = this.reports.findingCount();
        if (is<BinarySlot>(request)) {
            if (!this.binary(request, 0)) {
                this.submit(no);
            }
        } else {
            appendRow<Work>(this.work, new Goal(subjectType(request.subject), request.predicate, 0));
        }
        while (rowCount(this.work) !== 0) {
            if (this.reports.stopped() || !this.reports.admitWork(chargeRelation, 1, this.site)) {
                return invalid;
            }
            const work = popRow(this.work);
            if (is<Goal>(work)) {
                this.expand(work);
            } else if (is<Select>(work)) {
                const selected = this.selected(work);
                appendRow(this.results, selected);
            } else if (is<Fold>(work)) {
                const answer = this.fold(work);
                const save = work.save;
                if (save !== null) {
                    const started: Entry = rowAt(this.answers, save);
                    if (!is<Active>(started)) {
                        throw new Error("Missing active proof");
                    }
                    // NonNull on X | Y with X = Y, Y = X and X NonNull can
                    // revisit Y once X is established. Only an independent
                    // proof of existence can ignore a blocked alternative.
                    const stable = started.cycles === this.cycles || (is<Proven>(answer.answer) && !this.demand());
                    replaceRow<Entry>(this.answers, save, stable ? answer : null);
                }
                appendRow(this.results, answer);
            } else {
                appendRow(this.results, work);
            }
        }
        if (this.reports.findingCount() !== before || this.reports.stopped()) {
            return invalid;
        }
        if (rowCount(this.results) !== 1) {
            throw new Error("Incomplete condition proof");
        }
        const result = popRow(this.results);
        const answer = result.answer;
        if (is<Proven>(answer)) {
            if (answer.bindings.count !== this.captures.count) {
                this.reports.report(Finding.plain(issueKIND01, this.site, null));
                return invalid;
            }
            if (this.member !== null && answer.supplier === null) {
                return is<BinarySlot>(request)
                    ? no
                    : this.unknown(new Goal(subjectType(request.subject), request.predicate, 0));
            }
            this.publish(result.obligations);
        }
        return answer;
    }
}

// Use this at a demand for a specific member. The same proof also
// checks all cases for a common usable signature. No tie break by output.
export function supplier(
    bindings: Bindings,
    headers: mut<Headers>,
    request: Question | BinarySlot,
    member: NodeId,
    reports: mut<Reports>,
): Answer {
    let proof = new Proof(bindings, headers, request, member, reports);
    return proof.run(request);
}

// Invalid has a finding at this use. Undecided is legal only with a free input
// or pending prerequisite. An unproved universal promise fails at its declaration.
export function prove(bindings: Bindings, headers: mut<Headers>, request: Question, reports: mut<Reports>): Answer {
    let proof = new Proof(bindings, headers, request, null, reports);
    return proof.run(request);
}

function boundOrigin(bindings: Bindings, headers: Headers, filled: Filled, predicate: TypeId, site: NodeId): NodeId {
    const formal = filled.parameter;
    const syntax = bindings.syntax();
    const list = typeParameters(syntax, bindings.definition(formal.declaration));
    if (list === null || formal.position >= syntax.childCount(list)) {
        return site;
    }
    const binder = syntax.child(list, formal.position);
    if (defaultOf(syntax, binder) !== null || is<Claim>(headers.types().at(predicate).shape)) {
        return site;
    }
    const type = headers.types().parameterAt(formal.declaration, formal.position);
    return type !== null && rowCount(headers.types().bounds.conditions(type)) === 1 ? binder : site;
}

// Project the enclosing and local substitutions before asking for each
// declared predicate. The same entry serves written applications and calls.
// Return the first unproved declaration site. Invalid work already has a finding.
export function missingBound(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): NodeId | null {
    const formal = headers.types().parameterAt(filled.parameter.declaration, filled.parameter.position);
    if (formal === null) {
        return null;
    }
    const count = rowCount(headers.types().bounds.conditions(formal));
    const at = bindings.syntax().span(site);
    const enclosing = filled.enclosing;
    const scope = filled.scope;
    const mark = headers.claimMark();
    for (let i: uint32 = 0; i < count; i += 1) {
        const pred: TypeId = rowAt(headers.types().bounds.conditions(formal), i).predicate;
        const related: NodeId = rowAt(headers.types().bounds.conditions(formal), i).site;
        const outer = enclosing === null ? pred : headers.project(enclosing, pred, reports, at);
        const test = outer === null || scope === null ? outer : headers.project(scope, outer, reports, at);
        if (test === null) {
            headers.rewindClaims(mark);
            return boundOrigin(bindings, headers, filled, pred, related);
        }
        const request = new Question(filled.actual, test, noArguments, site);
        const answer = prove(bindings, headers, request, reports);
        if (!is<Proven>(answer)) {
            headers.rewindClaims(mark);
            return boundOrigin(bindings, headers, filled, pred, related);
        }
    }
    return null;
}

// Entail the implementation's domain from the interface's promises.
// Keep the class substitution and the method renaming distinct.
// Compare both methods at one arbitrary tuple distinct from either
// declaration's written formals. Project the requirement through the claim
// before renaming its method parameters. Assume those premises in a child of
// the implementing class. Never import the candidate's assumptions, including
// its reverse equalities. Entail each candidate demand in that sealed child.
export function admitsMethod(
    bindings: Bindings,
    headers: mut<Headers>,
    pair: MethodPair,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const site = bindings.definition(pair.candidate);
    const at = syntax.span(site);
    const claim = headers.bound(pair.head);
    const enclosing = claim.environment;
    const parent = subjectScope(headers.subjectAt(bindings, pair.head, claim.receiver));
    const count = bindings.typeCount(pair.required);
    if (!reports.admitWork(chargeRelation, count, at)) {
        return false;
    }
    let parameters = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        parameters.append(headers.editTypes().asked(pair.required, i));
    }
    // These variables cannot see either set of written obligations.
    const required = headers.editTypes().environment(pair.required, parameters, null);
    const candidate = headers.editTypes().environment(pair.candidate, parameters, null);
    let premises = new Premises(new Scope(pair.required, parent), true);
    for (let i: uint32 = 0; i < count; i += 1) {
        const parameter = headers.editTypes().parameter(pair.required, i);
        const n = rowCount(headers.types().bounds.conditions(parameter));
        for (let j: uint32 = 0; j < n; j += 1) {
            const fact: Assumption = rowAt(headers.types().bounds.conditions(parameter), j);
            const outer = headers.project(enclosing, fact.predicate, reports, at);
            const promised = outer === null ? null : headers.project(required, outer, reports, at);
            if (
                promised === null ||
                !premises.add(
                    headers.editTypes(),
                    parameters.at(i),
                    new Assumption(promised, fact.site),
                    syntax,
                    reports,
                )
            ) {
                return false;
            }
        }
    }
    const local = premises.finish(headers.editTypes());
    const mark = headers.claimMark();
    for (let i: uint32 = 0; i < count; i += 1) {
        const parameter = headers.editTypes().parameter(pair.candidate, i);
        const subject = subjectOf(local === null ? parent : local, parameters.at(i));
        const n = rowCount(headers.types().bounds.conditions(parameter));
        for (let j: uint32 = 0; j < n; j += 1) {
            const condition: TypeId = rowAt(headers.types().bounds.conditions(parameter), j).predicate;
            const demand = headers.project(candidate, condition, reports, at);
            if (demand === null) {
                headers.rewindClaims(mark);
                return false;
            }
            const result = prove(bindings, headers, new Question(subject, demand, noArguments, pair.head), reports);
            if (!is<Proven>(result)) {
                headers.rewindClaims(mark);
                if (is<Invalid>(result)) {
                    return false;
                }
                const source = syntax.span(bindings.nameNode(pair.required));
                return reports.report(Finding.plain(issueIMPL02, at, source));
            }
        }
    }
    return true;
}
