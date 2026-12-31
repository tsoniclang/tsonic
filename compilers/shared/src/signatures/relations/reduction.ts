import type { Node } from "../../syntax/nodes/node.js";
import { ConditionalType, Inferred } from "../../syntax/nodes/type-syntax.js";
import { output } from "./outputs.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { issueBIND03, issueKIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { type ScopeId, type Subject, subjectOf, subjectScope, subjectType } from "../../types/formation/bounds.js";
import type { Equation } from "../../types/formation/equations.js";
import type { Types } from "../../types/formation/formation.js";
import { Images } from "../../types/relations/substitution.js";
import type { Environment } from "../../types/rows/environments.js";
import {
    Application,
    ConstructorType,
    children,
    UnionType,
    Claim,
    Either,
    EquationHead,
    noArguments,
    SelectedCall,
    singleChild,
    StaticCalculation,
    type TypeId,
    type TypeList,
    type TypeRange,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { type Answer, Impossible, Invalid, prove, Proven, Question, Undecided } from "./conditions.js";

class Gather implements ImplicitlyCopyable {
    readonly begin: uint32;
    readonly every: boolean;

    constructor(begin: uint32, every: boolean) {
        this.begin = begin;
        this.every = every;
    }
}

type Search = TypeId | Gather;

// Prove disjointness using the same capability, claim and equality rules as a
// use of the alias. Unknown does not rule a fixed arm out.
function excludes(bindings: Bindings, headers: mut<Headers>, request: Question, reports: mut<Reports>): boolean {
    const mark = headers.claimMark();
    const answer = prove(bindings, headers, request, reports);
    headers.rewindClaims(mark);
    return is<Impossible>(answer);
}

class Positions {
    private readonly bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private reports: mut<Reports, reports>;
    private equation: Equation;
    private capture: TypeId;

    constructor(bindings: Bindings, headers: mut<Headers>, row: Equation, capture: TypeId, reports: mut<Reports>) {
        this.bindings = bindings;
        this.headers = headers;
        this.reports = reports;
        this.equation = row;
        this.capture = capture;
    }

    private residual(this: mut<Positions>, choices: TypeRange): boolean {
        const count = rowCount(this.headers.types().bounds.conditions(this.capture));
        if (count === 0) {
            return false;
        }
        let found = false;
        for (let i: uint32 = 0; i < choices.count; i += 1) {
            const fixed = this.headers.types().argument(choices, i);
            if (fixed.same(this.capture)) {
                found = true;
                continue;
            }
            for (let k: uint32 = 0; k < this.equation.captures.count; k += 1) {
                if (fixed.same(this.headers.types().argument(this.equation.captures, k))) {
                    return false;
                }
            }
            let apart = false;
            for (let j: uint32 = 0; !apart && j < count; j += 1) {
                const test: TypeId = rowAt(this.headers.types().bounds.conditions(this.capture), j).predicate;
                const question = new Question(fixed, test, noArguments, this.equation.site);
                apart = excludes(this.bindings, this.headers, question, this.reports);
            }
            if (!apart) {
                return false;
            }
        }
        return found;
    }

    private descend(term: TypeId, pending: mut<List<Search>>): void {
        const types = this.headers.types();
        const definition: borrow<TypeRow> = types.at(term);
        const shape = definition.shape;
        if (is<Claim>(shape)) {
            const owner = types.nominalOwner(shape.contract);
            for (let i: uint32 = 0; i < types.argumentCount(shape.contract); i += 1) {
                if (output(this.bindings, owner, i)) {
                    appendRow<Search>(pending, types.argument(shape.contract, i));
                }
            }
            return;
        }
        if (is<Application | ConstructorType | StaticCalculation>(shape)) {
            return;
        }
        const extra = singleChild(definition.shape);
        if (extra !== null) {
            appendRow<Search>(pending, extra);
        }
        const parts = children(definition.shape);
        if (parts !== null) {
            for (let i: uint32 = 0; i < parts.count; i += 1) {
                appendRow<Search>(pending, types.argument(parts, i));
            }
        }
    }

    determined(this: mut<Positions>): boolean {
        const site = this.bindings.syntax().span(this.equation.site);
        let pending = createList<Search>();
        let answers = createList<boolean>();
        appendRow<Search>(pending, this.equation.predicate);
        while (rowCount(pending) !== 0) {
            if (!this.reports.admitWork(chargeRelation, 1, site)) {
                return false;
            }
            const step = popRow(pending);
            if (is<Gather>(step)) {
                let result = step.every;
                while (rowCount(answers) > step.begin) {
                    const child = popRow(answers);
                    result = step.every ? result && child : result || child;
                }
                appendRow(answers, result);
                continue;
            }
            if (step.same(this.capture)) {
                appendRow(answers, true);
                continue;
            }
            const shape = this.headers.types().at(step).shape;
            if (is<UnionType>(shape)) {
                const choices: TypeRange = shape.alternatives;
                const known = this.residual(choices);
                appendRow(answers, known);
            } else {
                appendRow<Search>(pending, new Gather(rowCount(answers), is<Either>(shape)));
                this.descend(step, pending);
            }
        }
        return popRow(answers);
    }
}

function occurrence(bindings: Bindings, headers: Headers, row: Equation, capture: TypeId): Span {
    const syntax = bindings.syntax();
    const entry = syntax.production(row.site);
    if (is<ConditionalType>(entry)) {
        const root = entry.condition.of(row.site);
        for (let index = root.position; index < syntax.subtreeEnd(root); index += 1) {
            const site = new Id<Node>(index);
            const form = syntax.production(site);
            if (is<Inferred>(form)) {
                const actual = headers.typeAt(form.name.of(site));
                if (actual !== null && actual.same(capture)) {
                    return syntax.span(site);
                }
            }
        }
    }
    return syntax.span(row.site);
}

// Before a use, require a determining position for each capture in
// every alternative. Follow only injective positions, public fields
// and determined claim outputs. A stored union can determine one
// residual when every fixed arm is excluded by its restrictions.
// Check exclusions through the normal proof entry without committing
// trial obligations. Report KIND01 at the first undetermined capture.
export function checkCaptures(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    const count = headers.types().equations.count();
    for (let i: uint32 = 0; i < count; i += 1) {
        const head = headers.types().equations.head(i);
        let position: uint32 = 0;
        while (!reports.stopped()) {
            const row = headers.types().equations.at(head, position);
            if (row === null) {
                break;
            }
            position += 1;
            for (let j: uint32 = 0; j < row.captures.count; j += 1) {
                const capture = headers.types().argument(row.captures, j);
                let search = new Positions(bindings, headers, row, capture, reports);
                if (search.determined()) {
                    continue;
                }
                if (reports.stopped()) {
                    return false;
                }
                const site = occurrence(bindings, headers, row, capture);
                if (!reports.report(Finding.plain(issueKIND01, site, null))) {
                    return false;
                }
                break;
            }
        }
    }
    return !reports.stopped();
}

class Build implements ImplicitlyCopyable {
    readonly key: TypeId;
    constructor(key: TypeId) {
        this.key = key;
    }
}

class Resume implements ImplicitlyCopyable {
    readonly key: TypeId;
    readonly result: TypeId;
    constructor(key: TypeId, result: TypeId) {
        this.key = key;
        this.result = result;
    }
}

class Select implements ImplicitlyCopyable {
    readonly key: TypeId;
    readonly position: uint32;
    readonly environment: Environment;
    readonly subject: TypeId;
    readonly test: TypeId;

    constructor(key: TypeId, position: uint32, environment: Environment, subject: TypeId, test: TypeId) {
        this.key = key;
        this.position = position;
        this.environment = environment;
        this.subject = subject;
        this.test = test;
    }
}

type Step = TypeId | Build | Resume | Select;

// The positions of captures follow all the declared entries, including
// hidden ones. A nested choice can have gaps for its siblings' positions.
function assign(types: mut<Types>, inputs: TypeRange, actuals: TypeRange, values: mut<TypeList>): void {
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const formal = types.variable(types.argument(inputs, i));
        while (values.count() <= formal.position) {
            const value = types.parameter(formal.declaration, values.count());
            values.append(value);
        }
        values.replace(formal.position, types.argument(actuals, i));
    }
}

class Reduction {
    private bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private reports: mut<Reports, reports>;
    private site: Span;
    private scope: ScopeId | null;
    private pending: List<Step>;
    private answers: PairIndex;
    private active: PairIndex;
    private items: TypeList;

    constructor(bindings: Bindings, headers: mut<Headers>, scope: ScopeId | null, site: Span, reports: mut<Reports>) {
        this.bindings = bindings;
        this.headers = headers;
        this.reports = reports;
        this.scope = scope;
        this.site = site;
        this.pending = createList<Step>();
        this.answers = new PairIndex();
        this.active = new PairIndex();
        this.items = new IdList<TypeRow>();
    }

    private image(key: TypeId): TypeId {
        const result = this.answers.lookup(0, key.position);
        if (result === null) {
            throw new Error("Missing reduction dependency");
        }
        return new Id<TypeRow>(result);
    }

    private complete(this: mut<Reduction>, key: TypeId, result: TypeId): void {
        this.answers.insert(0, key.position, result.position);
    }

    private follow(this: mut<Reduction>, key: TypeId, result: TypeId): void {
        appendRow<Step>(this.pending, new Resume(key, result));
        appendRow<Step>(this.pending, result);
    }

    private descend(this: mut<Reduction>, range: TypeRange): void {
        for (let end = range.count; end > 0; end -= 1) {
            appendRow<Step>(this.pending, this.headers.types().argument(range, end - 1));
        }
    }

    private visit(this: mut<Reduction>, key: TypeId): boolean {
        if (this.answers.lookup(0, key.position) !== null) {
            return true;
        }
        const definition: borrow<TypeRow> = this.headers.types().at(key);
        const shape = definition.shape;
        if (!this.headers.types().open(key) || is<ConstructorType>(shape)) {
            this.complete(key, key);
            return true;
        }
        const parts = children(definition.shape);
        const extra = singleChild(definition.shape);
        if (parts === null && extra === null) {
            this.complete(key, key);
            return true;
        }
        if (this.active.insert(key.position, 0, 0) !== null) {
            const row = is<Application>(shape) ? this.headers.types().equations.at(shape.head, 0) : null;
            const first = row === null ? null : this.bindings.syntax().span(row.site);
            this.reports.report(Finding.plain(issueBIND03, this.site, first));
            return false;
        }
        appendRow<Step>(this.pending, new Build(key));
        if (is<StaticCalculation>(shape) && is<SelectedCall>(shape.operation)) {
            this.descend(shape.operation.actuals);
        }
        if (parts !== null) {
            this.descend(parts);
        }
        if (extra !== null) {
            appendRow<Step>(this.pending, extra);
        }
        return true;
    }

    private build(this: mut<Reduction>, key: TypeId): boolean {
        let images = new Images(this.answers, this.items);
        const result = images.rebuild(this.headers.editTypes(), key, 0, this.reports, this.site);
        if (result === null) {
            return false;
        }
        const shape = this.headers.types().at(result).shape;
        if (!is<Application>(shape)) {
            this.complete(key, result);
            return true;
        }
        if (!result.same(key)) {
            this.follow(key, result);
            return true;
        }
        const head = this.headers.types().at(shape.head).shape;
        if (!is<EquationHead>(head)) {
            this.complete(key, result);
            return true;
        }
        const owner = head.declaration;
        const inputs = head.inputs;
        const actuals = shape.actuals;
        this.items.clear();
        assign(this.headers.editTypes(), inputs, actuals, this.items);
        const env = this.headers.editTypes().environment(owner, this.items, null);
        return this.next(key, 0, env);
    }

    private next(this: mut<Reduction>, key: TypeId, position: uint32, env: Environment): boolean {
        const head = this.headers.types().applicationHead(key);
        const row = this.headers.types().equations.at(head, position);
        if (row === null) {
            if (position === 0) {
                this.complete(key, key);
                return true;
            }
            const fallback = this.headers.types().equations.fallback(head);
            return this.result(key, fallback, env);
        }
        const subject = this.headers.project(env, row.subject, this.reports, this.site);
        const test = this.headers.project(env, row.predicate, this.reports, this.site);
        if (subject === null || test === null) {
            return false;
        }
        appendRow<Step>(this.pending, new Select(key, position, env, subject, test));
        appendRow<Step>(this.pending, test);
        appendRow<Step>(this.pending, subject);
        return true;
    }

    private result(this: mut<Reduction>, key: TypeId, template: TypeId, env: Environment): boolean {
        const result = this.headers.project(env, template, this.reports, this.site);
        if (result === null) {
            return false;
        }
        this.follow(key, result);
        return true;
    }

    private restriction(this: mut<Reduction>, row: Equation, actuals: TypeRange, env: Environment): Answer {
        let answer: Answer = new Proven(noArguments, null, noArguments);
        for (let i: uint32 = 0; i < row.captures.count; i += 1) {
            const capture = this.headers.types().argument(row.captures, i);
            const value = this.headers.types().argument(actuals, i);
            const count = rowCount(this.headers.types().bounds.conditions(capture));
            for (let j: uint32 = 0; j < count; j += 1) {
                const predicate: TypeId = rowAt(this.headers.types().bounds.conditions(capture), j).predicate;
                const test = this.headers.project(env, predicate, this.reports, this.site);
                if (test === null) {
                    return new Invalid();
                }
                const question = new Question(subjectOf(this.scope, value), test, noArguments, row.site);
                const next = prove(this.bindings, this.headers, question, this.reports);
                if (is<Impossible | Invalid>(next)) {
                    return next;
                }
                if (is<Undecided>(next)) {
                    answer = next;
                }
            }
        }
        return answer;
    }

    private select(this: mut<Reduction>, step: Select): boolean {
        const head = this.headers.types().applicationHead(step.key);
        const row = this.headers.types().equations.at(head, step.position);
        if (row === null) {
            throw new Error("Missing selected type equation");
        }
        const mark = this.headers.claimMark();
        const subject = subjectOf(this.scope, this.image(step.subject));
        const request = new Question(subject, this.image(step.test), row.captures, row.site);
        const choice = prove(this.bindings, this.headers, request, this.reports);
        let env = step.environment;
        let answer: Answer = choice;
        if (is<Proven>(choice) && row.captures.count !== 0) {
            if (row.captures.count !== choice.bindings.count) {
                this.headers.rewindClaims(mark);
                this.reports.report(Finding.plain(issueKIND01, this.bindings.syntax().span(row.site), null));
                return false;
            }
            this.items.clear();
            for (let i: uint32 = 0; i < env.count; i += 1) {
                this.items.append(this.headers.types().argument(env.actuals, i));
            }
            assign(this.headers.editTypes(), row.captures, choice.bindings, this.items);
            env = this.headers.editTypes().environment(env.owner, this.items, null);
            answer = this.restriction(row, choice.bindings, env);
        }
        if (is<Proven>(answer)) {
            return this.result(step.key, row.result, env);
        }
        this.headers.rewindClaims(mark);
        if (is<Invalid>(answer)) {
            return false;
        }
        if (is<Impossible>(answer)) {
            return this.next(step.key, step.position + 1, step.environment);
        }
        this.complete(step.key, step.key);
        return true;
    }

    run(this: mut<Reduction>, root: TypeId): TypeId | null {
        appendRow<Step>(this.pending, root);
        while (rowCount(this.pending) !== 0) {
            if (!this.reports.admitWork(chargeRelation, 1, this.site)) {
                return null;
            }
            const step = popRow(this.pending);
            if (is<Build>(step)) {
                if (!this.build(step.key)) {
                    return null;
                }
            } else if (is<Resume>(step)) {
                const result = this.image(step.result);
                this.complete(step.key, result);
            } else if (is<Select>(step)) {
                if (!this.select(step)) {
                    return null;
                }
            } else if (!this.visit(step)) {
                return null;
            }
        }
        return this.image(root);
    }
}

// Return the reduced type or the retained open application. Null has a finding.
export function reduce(
    bindings: Bindings,
    headers: mut<Headers>,
    application: Subject,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    const root = subjectType(application);
    if (!headers.types().open(root) || headers.types().equations.count() === 0) {
        return root;
    }
    let reduction = new Reduction(bindings, headers, subjectScope(application), site, reports);
    return reduction.run(root);
}
