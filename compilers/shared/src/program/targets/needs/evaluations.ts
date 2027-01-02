import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { BodyList } from "../../rows/body-list.js";
import type { EvaluationInputs, TemplateTypes } from "../../../core/bodies/body.js";
import { Literal, Read } from "../../../core/bodies/expressions.js";
import { ExpressionRef } from "../../../core/bodies/structure.js";
import { type BodyId, InstanceKey, ModuleConstantKey } from "../../../core/storage/key.js";
import {
    type ConstantId,
    type Constant,
    storedType,
    ScalarConstant,
    TextConstant,
    CallableConstant,
    AbsentConstant,
    FilledConstant,
    AggregateConstant,
} from "../../../core/storage/constant.js";
import { type TypeRow } from "../../../types/rows/type-rows.js";
import { type List, appendRow, createList, rowCount, rowAt } from "../../../platform/list.js";
import {
    Error,
    is,
    move,
    type borrow,
    type ImplicitlyCopyable,
    type owned,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { Host, type PublishedExpression } from "../control/bodies.js";
import { SymbolicLiteral, Computed } from "../control/events.js";
import { Site, type Subject } from "./need.js";
import { applicationArguments } from "./heads.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";
import type { Needs } from "./sites.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { Arguments } from "./substitution.js";
import type { Terms } from "./answers.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Uses } from "./uses.js";

export class ExcludedValue implements ImplicitlyCopyable {
    readonly site: Site;
    constructor(site: Site) {
        this.site = site;
    }
}

export class Evaluated {
    readonly application: BodyId;
    readonly actuals: IdList<TypeRow>;
    readonly result: ConstantId | ExcludedValue;

    constructor(application: BodyId, actuals: owned<IdList<TypeRow>>, result: ConstantId | ExcludedValue) {
        this.application = application;
        this.actuals = move(actuals);
        this.result = result;
    }
}

export class Evaluation {
    readonly value: Computed;
    readonly parameters: IdList<TypeRow>;
    readonly rows: List<Evaluated>;

    constructor(value: Computed, parameters: owned<IdList<TypeRow>>, rows: owned<List<Evaluated>>) {
        this.value = value;
        this.parameters = move(parameters);
        this.rows = move(rows);
    }
}

// Compare the values in the closed program, where sharing a constant id is optional.
function equal(program: Program, a: ConstantId, b: ConstantId): boolean {
    let left = new IdList<Constant>();
    let right = new IdList<Constant>();
    let seen = new PairIndex();
    left.append(a);
    right.append(b);
    while (left.count() !== 0) {
        const x = left.pop();
        const y = right.pop();
        if (x.same(y) || seen.insert(x.position, y.position, 0) !== null) {
            continue;
        }
        const first = program.value(x);
        const second = program.value(y);
        if (!storedType(first).same(storedType(second))) {
            return false;
        }
        if (is<ScalarConstant>(first) && is<ScalarConstant>(second)) {
            if (!first.value.kind.same(second.value.kind) || !first.value.bits.same(second.value.bits)) {
                return false;
            }
        } else if (is<TextConstant>(first) && is<TextConstant>(second)) {
            if (first.value !== second.value) {
                return false;
            }
        } else if (is<CallableConstant>(first) && is<CallableConstant>(second)) {
            const f = first.target;
            const g = second.target;
            if (is<Id<InstanceKey>>(f) ? !is<Id<InstanceKey>>(g) || !f.same(g) : is<Id<InstanceKey>>(g) || !f.same(g)) {
                return false;
            }
        } else if (is<AggregateConstant>(first) && is<AggregateConstant>(second)) {
            if (first.components.count !== second.components.count) {
                return false;
            }
            for (let i: uint32 = 0; i < first.components.count; i += 1) {
                left.append(program.at(first.components, i));
                right.append(program.at(second.components, i));
            }
        } else if (is<FilledConstant>(first) && is<FilledConstant>(second)) {
            if (first.changes.count !== second.changes.count) {
                return false;
            }
            for (let i: uint32 = 0; i < first.changes.count; i += 1) {
                const p = program.component(program.at(first.changes, i));
                const q = program.component(program.at(second.changes, i));
                if (p.position !== q.position) {
                    return false;
                }
                left.append(p.value);
                right.append(q.value);
            }
        } else if (!is<AbsentConstant>(first) || !is<AbsentConstant>(second)) {
            return false;
        }
    }
    return true;
}

function result(
    program: Program,
    selected: Selection,
    uses: Uses,
    member: uint32,
    site: Site,
): ConstantId | ExcludedValue {
    const application = selected.facts.bodies.identity(member);
    const occurrence = uses.local(application, site);
    if (occurrence === null) {
        return new ExcludedValue(site);
    }
    if (!is<ExpressionRef>(occurrence)) {
        throw new Error("An evaluation must have an expression");
    }
    const row = selected.body(member, new Host()).expression(occurrence);
    if (!row.reachable) {
        return new ExcludedValue(site);
    }
    const kind: borrow<PublishedExpression> = row.kind;
    if (is<Literal>(kind)) {
        return kind.constant;
    }
    if (is<Read>(kind) && is<Id<ModuleConstantKey>>(kind.root)) {
        return program.constant(kind.root).value;
    }
    throw new Error("A reached evaluation has no checked constant");
}

function evaluation(
    program: Program,
    selected: Selection,
    needs: Needs,
    uses: Uses,
    form: uint32,
    path: uint32,
    input: EvaluationInputs,
): Evaluation {
    const source = needs.written.body(selected, form);
    const kind: borrow<PublishedExpression> = source.expression(source.expressionRef(input.expression)).kind;
    if (!is<SymbolicLiteral>(kind) || !is<Computed>(kind.value) || kind.install === null) {
        throw new Error("Missing evaluation in a written body");
    }
    const site = new Site(path, kind.install);
    let parameters = new IdList<TypeRow>();
    const inputs = needs.inputs(kind.value);
    for (let i: uint32 = 0; i < inputs.count(); i += 1) {
        parameters.append(needs.at(inputs.at(i)).subject);
    }
    let answers = createList<Evaluated>();
    let prefixes = new PairIndex();
    let results = new PairIndex();
    for (let next = form + 1; next !== 0; next = needs.written.after(next - 1)) {
        const member = next - 1;
        const id = selected.facts.bodies.identity(member);
        const root = is<Id<InstanceKey>>(id) ? id : program.closure(id).owner;
        const owner = program.rows.sourceOwner(root);
        if (owner === null) {
            throw new Error("Missing source owner for a computed value");
        }
        const bindings = applicationArguments(program, needs, root, owner);
        let actuals = new IdList<TypeRow>();
        let tuple: uint32 = 0;
        for (let j: uint32 = 0; j < parameters.count(); j += 1) {
            const term = bindings.at(parameters.at(j));
            if (!is<Id<TypeRow>>(term) || program.types.open(term)) {
                throw new Error("Missing argument of a computed value");
            }
            actuals.append(term);
            const fresh = prefixes.count() + 1;
            tuple = prefixes.insert(tuple, term.position, fresh) ?? fresh;
        }
        const value = result(program, selected, uses, member, site);
        if (is<Id<Constant>>(value)) {
            const previous = results.insert(tuple, 0, value.position);
            if (previous !== null && !equal(program, new Id<Constant>(previous), value)) {
                throw new Error("One evaluation has conflicting values for equal arguments");
            }
        }
        appendRow(answers, new Evaluated(id, move(actuals), value));
    }
    return new Evaluation(kind.value, move(parameters), move(answers));
}

export class Evaluations {
    private readonly index: PairIndex;
    private readonly rows: List<Evaluation>;

    constructor(program: Program, selected: Selection, needs: Needs, uses: Uses) {
        const bodies: borrow<BodyList> = selected.facts.bodies;
        let index = new PairIndex();
        let rows = createList<Evaluation>();
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (!selected.facts.index.body(i) || needs.written.form(bodies.identity(i)) !== i) {
                continue;
            }
            const open: borrow<TemplateTypes | null> = bodies.written(program, i).body.rows.template;
            if (open === null) {
                continue;
            }
            for (let j: uint32 = 0; j < rowCount(open.evaluations); j += 1) {
                const item = evaluation(program, selected, needs, uses, i, open.path, rowAt(open.evaluations, j));
                const at = item.value.at;
                if (index.insert(at.owner.serial, at.position, rowCount(rows)) !== null) {
                    throw new Error("Duplicate evaluation identity");
                }
                appendRow(rows, move(item));
            }
        }
        this.index = move(index);
        this.rows = move(rows);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    entry(index: uint32): borrow<Evaluation, this> {
        return rowAt(this.rows, index);
    }

    at(value: Computed): borrow<Evaluation, this> {
        return this.entry(this.position(value));
    }

    position(value: Computed): uint32 {
        const position = this.index.lookup(value.at.owner.serial, value.at.position);
        if (position === null || !rowAt(this.rows, position).value.type.same(value.type)) {
            throw new Error("Unknown computed value");
        }
        return position;
    }
}

export class EvaluationUse {
    readonly site: uint32;
    readonly arguments: List<Subject>;

    constructor(site: uint32, inputs: owned<List<Subject>>) {
        this.site = site;
        this.arguments = move(inputs);
    }
}

export class EvaluationUses {
    private rows: List<EvaluationUse>;
    private counts: Uint32Vector;
    private index: PairIndex;
    private prefixes: PairIndex;
    private ends: PairIndex;

    constructor() {
        this.rows = createList<EvaluationUse>();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.index = new PairIndex();
        this.prefixes = new PairIndex();
        this.ends = new PairIndex();
    }

    seed(this: mut<EvaluationUses>, entries: Evaluations, needs: Needs): void {
        for (let i: uint32 = 0; i < entries.count(); i += 1) {
            const entry = entries.entry(i);
            if (entry.parameters.count() === 0) {
                continue;
            }
            const own = needs.at(needs.inputs(entry.value).at(0)).own;
            let inputs = createList<Subject>();
            for (let j: uint32 = 0; j < entry.parameters.count(); j += 1) {
                appendRow<Subject>(inputs, entry.parameters.at(j));
            }
            this.include(own, i, move(inputs));
        }
    }

    count(own: DeclarationId): uint32 {
        return own.position < this.counts.count() ? this.counts.at(own.position) : 0;
    }

    at(own: DeclarationId, index: uint32): borrow<EvaluationUse, this> {
        const found = this.index.lookup(own.position, index);
        if (found === null) {
            throw new Error("Missing evaluation tuple in a definition");
        }
        return rowAt(this.rows, found);
    }

    private step(this: mut<EvaluationUses>, prefix: uint32, part: uint32): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, part, next) ?? next;
    }

    private include(this: mut<EvaluationUses>, own: DeclarationId, site: uint32, inputs: owned<List<Subject>>): void {
        let prefix = this.step(0, site);
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            const part = rowAt(inputs, i);
            prefix = this.step(prefix, is<Id<TypeRow>>(part) ? 0 : 1);
            prefix = this.step(prefix, is<Id<TypeRow>>(part) ? part.position : part.position);
        }
        const slot = own.position;
        if (this.ends.insert(slot, prefix, 0) !== null) {
            return;
        }
        if (slot >= this.counts.count()) {
            this.counts.extend(slot + 1);
        }
        const next = this.counts.at(slot);
        this.index.insert(slot, next, rowCount(this.rows));
        this.counts.replace(slot, next + 1);
        appendRow(this.rows, new EvaluationUse(site, move(inputs)));
    }

    carry(
        this: mut<EvaluationUses>,
        program: Program,
        terms: mut<Terms>,
        source: DeclarationId,
        own: DeclarationId,
        bindings: Arguments,
        expands: boolean,
    ): boolean {
        const size = this.count(source);
        const before = rowCount(this.rows);
        for (let i: uint32 = 0; i < size; i += 1) {
            const entry = this.at(source, i);
            const site = entry.site;
            let inputs = createList<Subject>();
            let open = false;
            let growing = false;
            for (let j: uint32 = 0; j < rowCount(entry.arguments); j += 1) {
                const input = terms.substitute(program, rowAt(entry.arguments, j), bindings);
                open = open || program.types.open(terms.term(input));
                growing = growing || (expands && !is<Id<TypeRow>>(input));
                appendRow<Subject>(inputs, input);
            }
            if (open && !growing) {
                this.include(own, site, move(inputs));
            }
        }
        return rowCount(this.rows) !== before;
    }
}
