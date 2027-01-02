import { variables } from "./substitution.js";
import { families } from "../families.js";
import { declared } from "../../rows/patterns.js";
import type { BodyList } from "../../rows/body-list.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import { kindAbsence } from "../../../types/domains/domains.js";
import { Background } from "../../../core/operations/control.js";
import { Test } from "../../../core/operations/compute.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Declaration, DeclarationId } from "../../../names/declarations/declaration.js";
import {
    Error,
    type borrow,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    children,
    singleChild,
    type TypeId,
    type AliasUse,
    type TypeRow,
    type TypeRange,
    InterfaceType,
    Variable,
} from "../../../types/rows/type-rows.js";
import type { Body, EvaluationInputs, TemplateTypes } from "../../../core/bodies/body.js";
import { Call as Invoke, FunctionValue } from "../../../core/bodies/expressions.js";
import { BindingRef, Point, samePoint, StatementRef } from "../../../core/bodies/structure.js";
import { ExternalKey, ClosureKey, InstanceKey, OverloadKey, RequirementKey } from "../../../core/storage/key.js";
import { releasedElement } from "../../../core/operations/call.js";
import { MachineTarget } from "../../../core/operations/machine.js";
import type { DeclaredField, Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";
import { Written } from "../publication/written.js";
import {
    type PublishedExpression,
    type Signature,
    type Target,
    Calculation,
    Declared,
    Callable,
    DispatchSlot,
    copyTarget,
    type Invocation,
    type SelectedBody,
} from "../control/bodies.js";
import {
    type Work,
    type Entry,
    type InstallValue,
    type General,
    type Step,
    Action,
    EndOffer,
    EndRange,
    EndValue,
    Install,
} from "../control/cleanup.js";
import type { Fault } from "../../../types/domains/operators.js";
import {
    BoundCheck,
    type Location,
    type MeasuredLength,
    Computed,
    SymbolicLiteral,
    type Event,
    type Use,
} from "../control/events.js";
import { type ConstantId, TypeKeyConstant, StaticConstant } from "../../../core/storage/constant.js";
import {
    Call,
    Choice,
    Constant,
    Copy,
    End,
    ExitSite,
    type Fact,
    FieldSite,
    HeadSite,
    Lend,
    Need,
    type NeedId,
    Operate,
    Shape,
    Site,
} from "./need.js";

function sameArguments(program: Program, left: TypeRange, right: TypeRange): boolean {
    if (left.count !== right.count) {
        return false;
    }
    for (let i: uint32 = 0; i < left.count; i += 1) {
        if (!program.types.argument(left, i).same(program.types.argument(right, i))) {
            return false;
        }
    }
    return true;
}

function sameCall(program: Program, left: Call, right: Call): boolean {
    const a = left.open;
    const b = right.open;
    if (is<OverloadKey>(a)) {
        return (
            is<OverloadKey>(b) &&
            a.site.same(b.site) &&
            a.signature.same(b.signature) &&
            sameArguments(program, a.actuals, b.actuals)
        );
    }
    if (is<RequirementKey>(a)) {
        return (
            is<RequirementKey>(b) &&
            a.owner.same(b.owner) &&
            a.member.same(b.member) &&
            a.contract.same(b.contract) &&
            a.signature.same(b.signature) &&
            sameArguments(program, a.actuals, b.actuals)
        );
    }
    if (is<InstanceKey>(a)) {
        if (!is<InstanceKey>(b) || a.made() !== b.made() || (!a.made() && !a.declaration().same(b.declaration()))) {
            return false;
        }
        const x = a.owner;
        const y = b.owner;
        return (x === null ? y === null : y !== null && x.same(y)) && sameArguments(program, a.actuals, b.actuals);
    }
    if (b !== null) {
        return false;
    }
    const x: borrow<Target> = left.target;
    const y: borrow<Target> = right.target;
    if (is<Id<InstanceKey>>(x)) {
        return is<Id<InstanceKey>>(y) && x.same(y);
    }
    if (is<Id<ExternalKey>>(x)) {
        return is<Id<ExternalKey>>(y) && x.same(y);
    }
    if (is<Id<ClosureKey>>(x)) {
        return is<Id<ClosureKey>>(y) && x.same(y);
    }
    if (is<DispatchSlot>(x)) {
        return is<DispatchSlot>(y) && x.position === y.position;
    }
    return is<Callable>(x) && is<Callable>(y) && x.exclusive === y.exclusive;
}

export function sameFact(program: Program, a: Fact, b: Fact): boolean {
    if (is<Operate>(a)) {
        return is<Operate>(b) && a.same(b);
    }
    if (is<Call>(a)) {
        return is<Call>(b) && sameCall(program, a, b);
    }
    if (is<Choice>(a)) {
        return is<Choice>(b) && a.test === b.test;
    }
    if (is<Lend>(a)) {
        return is<Lend>(b) && a.writes === b.writes;
    }
    if (is<Constant>(a)) {
        return is<Constant>(b) && a.identity === b.identity;
    }
    return (
        (is<Copy>(a) && is<Copy>(b) && a.explicit === b.explicit) ||
        (is<End>(a) && is<End>(b)) ||
        (is<Shape>(a) && is<Shape>(b))
    );
}

// Each declaration has a contiguous interval. Within it, only facts about the same
// subject can coincide. The list for a subject is normally one or two rows long.
class Collect {
    private readonly program: borrow<Program, program>;
    private own: DeclarationId;
    private questions: PairIndex;
    private named: PairIndex;
    tests: List<Question>;
    dependencies: List<IdList<Need>>;
    computations: PairIndex;
    private last: PairIndex;
    private heads: Uint32Vector;
    private previous: Uint32Vector;
    rows: List<Need>;
    first: PairIndex;

    constructor(program: Program) {
        this.program = program;
        this.own = new Id<Declaration>(0);
        this.questions = new PairIndex();
        this.named = new PairIndex();
        this.tests = createList<Question>();
        this.dependencies = createList<IdList<Need>>();
        this.computations = new PairIndex();
        this.last = new PairIndex();
        this.heads = new Uint32Vector(0xffff_ffff);
        this.previous = new Uint32Vector(0xffff_ffff);
        this.rows = createList<Need>();
        this.first = new PairIndex();
    }

    begin(this: mut<Collect>, own: DeclarationId): void {
        this.own = own;
    }

    private add(this: mut<Collect>, subject: TypeId, fact: owned<Fact>, site: Site): NeedId | null {
        if (!this.program.types.open(subject) && !(is<Choice>(fact) && fact.pattern !== null)) {
            return null;
        }
        const next = rowCount(this.rows);
        const key = this.last.count();
        const prior = this.last.insert(this.own.position, subject.position, key);
        if (prior === null) {
            this.heads.append(0);
        }
        const bucket = prior ?? key;
        let index = this.heads.at(bucket);
        while (index !== 0) {
            if (sameFact(this.program, rowAt(this.rows, index - 1).fact, fact)) {
                let row = editRow(this.rows, index - 1);
                if (rowCount(row.sites) === 0 || !rowAt(row.sites, rowCount(row.sites) - 1).same(site)) {
                    appendRow(row.sites, site);
                }
                return new Id<Need>(index - 1);
            }
            index = this.previous.at(index - 1);
        }
        let sites = createList<Site>();
        appendRow(sites, site);
        this.first.insert(this.own.position, 0, next);
        this.previous.append(this.heads.at(bucket));
        this.heads.replace(bucket, next + 1);
        appendRow(this.rows, new Need(this.own, move(fact), subject, move(sites)));
        return new Id<Need>(next);
    }

    private evaluation(this: mut<Collect>, input: EvaluationInputs, value: Computed, site: Site): void {
        const at = value.at;
        if (this.computations.insert(at.owner.serial, at.position, rowCount(this.dependencies)) !== null) {
            throw new Error("Duplicate computed operand");
        }
        let inputs = new IdList<Need>();
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < input.terms.count(); i += 1) {
            const free = variables(this.program, input.terms.at(i));
            for (let j: uint32 = 0; j < free.count(); j += 1) {
                const parameter = free.at(j);
                if (seen.insert(parameter.position, 0, 0) !== null) {
                    continue;
                }
                const identity = this.program.types.staticDomain(parameter) === null;
                const id = this.add(parameter, new Constant(identity), site);
                if (id === null) {
                    throw new Error("Closed parameter of a computed value");
                }
                inputs.append(id);
            }
        }
        appendRow(this.dependencies, move(inputs));
    }

    private shape(this: mut<Collect>, type: TypeId, site: Site): void {
        if (!this.program.types.open(type)) {
            return;
        }
        let seen = new PairIndex();
        let stack = new IdList<TypeRow>();
        stack.append(type);
        while (stack.count() !== 0) {
            const next = stack.pop();
            if (seen.insert(next.position, 0, 1) !== null || !this.program.types.open(next)) {
                continue;
            }
            const row = this.program.types.at(next).shape;
            if (is<Variable>(row)) {
                continue;
            }
            this.add(next, new Shape(), site);
            const one = singleChild(row);
            if (one !== null) {
                stack.append(one);
            }
            const parts = children(row);
            if (parts !== null) {
                for (let i = parts.count; i > 0; i -= 1) {
                    stack.append(this.program.types.argument(parts, i - 1));
                }
            }
        }
    }

    private field(
        this: mut<Collect>,
        index: uint32,
        type: TypeId,
        holds: boolean,
        mutable: boolean,
        copies: boolean,
    ): void {
        const site = new Site(0, new FieldSite(index));
        this.shape(type, site);
        if (!holds) {
            this.add(type, new Lend(mutable), site);
            return;
        }
        this.add(type, new End(), site);
        if (copies) {
            this.add(type, new Copy(false), site);
        }
    }

    aggregate(this: mut<Collect>, template: TypeId): void {
        const fields = children(this.program.types.at(template).shape);
        if (fields === null) {
            throw new Error("Missing fields of a named aggregate");
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const type = this.program.types.argument(fields, i);
            this.field(i, type, true, false, true);
        }
    }

    fields(this: mut<Collect>, fields: List<DeclaredField>, structural: boolean): void {
        const transfer = this.program.types.bounds.nominal(this.own);
        const copies = structural || (transfer !== null && transfer.implicit());
        for (let i: uint32 = 0; i < rowCount(fields); i += 1) {
            const field = rowAt(fields, i);
            this.field(i, field.type, field.content.owned(), field.content.mutable(), copies);
        }
    }

    private signaturePart(this: mut<Collect>, member: DeclarationId, type: TypeId, index: uint32 | null): void {
        const parameters = variables(this.program, type);
        let local = false;
        for (let i: uint32 = 0; i < parameters.count(); i += 1) {
            if (this.program.types.variable(parameters.at(i)).declaration.same(member)) {
                local = true;
                break;
            }
        }
        if (local === this.own.same(member) && parameters.count() !== 0) {
            this.shape(type, new Site(0, new HeadSite(index, member)));
        }
    }

    signature(this: mut<Collect>, member: DeclarationId, signature: TypeId): void {
        for (let i: uint32 = 0; i < this.program.types.parameterCount(signature); i += 1) {
            const type = this.program.types.parameterType(signature, i);
            this.signaturePart(member, type, i);
        }
        const result = this.program.types.resultType(signature);
        this.signaturePart(member, result, null);
    }

    private head(this: mut<Collect>, body: SelectedBody, path: uint32, ref: BindingRef, index: uint32): void {
        const binding = body.binding(ref);
        const type = binding.declared ?? binding.type;
        const site = new Site(path, new HeadSite(index, null));
        this.shape(type, site);
        if (!binding.mode.owned()) {
            this.add(type, new Lend(binding.mode.mutable()), site);
        }
    }

    private call(this: mut<Collect>, open: TemplateTypes, id: uint32, invocation: Invoke<Use, Invocation>): void {
        const key = rowAt(open.calls, id);
        const target: borrow<Target> = invocation.target.target;
        const site = new Site(open.path, invocation.invoke);
        if (is<InstanceKey>(key) && key.made()) {
            const type = key.owner;
            if (type === null) {
                throw new Error("A checked copy lost its subject");
            }
            this.shape(type, site);
            this.add(type, new Copy(true), site);
            return;
        }
        let subject: TypeId | null = null;
        if (key !== null) {
            const owner: TypeId | null = is<RequirementKey>(key)
                ? key.owner
                : is<OverloadKey>(key)
                  ? key.owner
                  : key.owner;
            const actuals = is<RequirementKey>(key) ? key.actuals : is<OverloadKey>(key) ? key.actuals : key.actuals;
            if (owner !== null && this.program.types.open(owner)) {
                subject = owner;
                this.shape(owner, site);
            }
            for (let i: uint32 = 0; i < actuals.count; i += 1) {
                const argument = this.program.types.argument(actuals, i);
                if (subject === null && this.program.types.open(argument)) {
                    subject = argument;
                }
                this.shape(argument, site);
            }
            if (is<RequirementKey>(key)) {
                this.shape(key.contract, site);
            }
        }
        const callee: borrow<Use | null> = invocation.callee;
        if (callee !== null) {
            const type = open.expressions.at(callee.expression.position);
            this.shape(type, site);
            if (subject === null && this.program.types.open(type)) {
                subject = type;
            }
        }
        const receiver: borrow<Use | null> = invocation.receiver;
        if (subject === null && receiver !== null) {
            subject = open.expressions.at(receiver.expression.position);
        }
        if (is<MachineTarget>(target)) {
            const released = releasedElement(this.program.types, target);
            if (released !== null) {
                this.add(released, new End(), site);
            }
            if (subject === null) {
                subject = target.type;
            }
        }
        if (subject !== null && this.program.types.open(subject)) {
            this.add(subject, new Call(copyTarget(target), key), site);
        }
    }

    private operand(this: mut<Collect>, literal: SymbolicLiteral, site: Site): void {
        const value = literal.value;
        if (is<InstanceKey | Computed>(value)) {
            return;
        }
        if (is<TypeKeyConstant>(value)) {
            this.add(value.subject, new Constant(true), site);
        } else {
            this.add(is<StaticConstant>(value) ? value.term : value.type, new Constant(false), site);
        }
    }

    private bounds(this: mut<Collect>, events: List<Event>, path: uint32): void {
        for (let i: uint32 = 0; i < rowCount(events); i += 1) {
            const event = rowAt(events, i);
            const check: borrow<Fault | BoundCheck | null> = event.check;
            if (is<BoundCheck>(check)) {
                const site = new Site(path, event.point);
                const index: borrow<Location | ConstantId | SymbolicLiteral> = check.index;
                const length: borrow<Location | ConstantId | SymbolicLiteral | MeasuredLength> = check.length;
                if (is<SymbolicLiteral>(index)) {
                    this.operand(index, site);
                }
                if (is<SymbolicLiteral>(length)) {
                    this.operand(length, site);
                }
            }
        }
    }

    private exits(this: mut<Collect>, body: SelectedBody, path: uint32): void {
        const entries: borrow<List<Entry>> = body.plan().entries;
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const install: borrow<InstallValue | null> = rowAt(entries, i).install;
            if (install !== null) {
                const value = install.source;
                if (is<SymbolicLiteral>(value)) {
                    this.operand(value, new Site(path, install.at));
                }
            }
        }
        const regions: borrow<List<General>> = body.plan().generals;
        for (let i: uint32 = 0; i < rowCount(regions); i += 1) {
            const steps: borrow<List<Step>> = rowAt(regions, i).steps;
            for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
                const step = rowAt(steps, j);
                if (!is<Action>(step)) {
                    continue;
                }
                const work: borrow<Work> = step.work;
                if (is<Install>(work)) {
                    continue;
                }
                const site = new Site(path, new ExitSite(i, j));
                if (is<EndValue>(work)) {
                    this.add(work.type, new End(), site);
                } else if (is<EndRange>(work)) {
                    this.add(work.element, new End(), site);
                } else {
                    const ref = is<EndOffer>(work) ? work.value : work.binding;
                    const binding = body.binding(ref);
                    this.add(binding.declared ?? binding.type, new End(), site);
                }
            }
        }
    }

    body(this: mut<Collect>, proof: Body, body: SelectedBody): void {
        const open: borrow<TemplateTypes | null> = proof.rows.template;
        if (open === null) {
            return;
        }
        const path = open.path;
        const signature: borrow<Signature> = body.signature;
        const receiver = signature.receiver;
        let input: uint32 = 0;
        if (receiver !== null) {
            this.head(body, path, receiver, input);
            input += 1;
        }
        for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
            this.head(body, path, rowAt(signature.parameters, i), input);
            input += 1;
        }
        const returns = new Site(path, new HeadSite(null, null));
        const result = open.signature ?? open.result;
        if (result !== null) {
            this.shape(result, returns);
            if (!signature.result.mode.owned()) {
                this.add(result, new Lend(signature.result.mode.mutable()), returns);
            }
        }
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const binding = rowAt(body.bindings, i);
            const type = binding.declared;
            if (type !== null) {
                const site = new Site(path, new BindingRef(body.owner, i));
                this.shape(type, site);
                if (!binding.mode.owned() && (binding.storage.storedLoan || binding.storage.interfaceLoan)) {
                    this.add(type, new Lend(binding.mode.mutable()), site);
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(proof.structure().statements); i += 1) {
            this.bounds(body.statement(new StatementRef(body.owner, i)).events, path);
        }
        this.expressions(open, body);
        this.conditions(open, proof);
        this.exits(body, path);
    }

    private expressions(this: mut<Collect>, open: TemplateTypes, body: SelectedBody): void {
        const path = open.path;
        let identity: uint32 = 0;
        let calculation: uint32 = 0;
        let computed: uint32 = 0;
        for (let i: uint32 = 0; i < open.expressions.count(); i += 1) {
            const ref = body.expressionRef(i);
            const expression = body.expression(ref);
            const kind: borrow<PublishedExpression> = expression.kind;
            const events: borrow<List<Event>> = expression.events;
            this.bounds(events, path);
            const point = rowCount(events) === 0 ? new Point(ref, 0) : rowAt(events, 0).point;
            const site = new Site(path, point);
            if (computed < rowCount(open.evaluations) && rowAt(open.evaluations, computed).expression === i) {
                if (!is<SymbolicLiteral>(kind) || !is<Computed>(kind.value) || kind.install === null) {
                    throw new Error("Missing evaluation in a written body");
                }
                this.evaluation(rowAt(open.evaluations, computed), kind.value, new Site(path, kind.install));
                computed += 1;
            }
            const type = open.expressions.at(i);
            this.shape(type, site);
            if (expression.copied) {
                this.add(type, new Copy(false), site);
            }
            if (is<Invoke<Use, Invocation>>(kind)) {
                this.call(open, i, kind);
            } else if (is<SymbolicLiteral>(kind) && is<InstanceKey>(kind.value)) {
                const key = kind.value;
                let subject = type;
                if (key.owner !== null && this.program.types.open(key.owner)) {
                    subject = key.owner;
                }
                for (let j: uint32 = 0; j < key.actuals.count; j += 1) {
                    const argument = this.program.types.argument(key.actuals, j);
                    this.shape(argument, site);
                    if (!this.program.types.open(subject) && this.program.types.open(argument)) {
                        subject = argument;
                    }
                }
                this.add(subject, new Call(new Declared(key), key), site);
            } else if (is<FunctionValue<Use>>(kind) && this.program.types.open(type)) {
                this.add(type, new Call(kind.functionId, rowAt(open.calls, i)), new Site(path, kind.complete));
            }
            if (identity < rowCount(open.identities) && rowAt(open.identities, identity).expression === i) {
                this.add(rowAt(open.identities, identity).subject, new Constant(true), site);
                identity += 1;
            }
            if (calculation < rowCount(open.calculations) && rowAt(open.calculations, calculation).expression === i) {
                const item = rowAt(open.calculations, calculation);
                const operation = item.operation;
                if (operation === null) {
                    this.add(item.subject, new Constant(false), site);
                } else {
                    if (!is<Calculation>(kind)) {
                        throw new Error("A written numeric operation lost its calculation");
                    }
                    const form = operation.form;
                    const at = new Site(path, kind.compute);
                    if (is<Id<TypeRow>>(form) && !this.program.types.open(item.subject)) {
                        this.add(form, new Operate(form, null, item.subject), at);
                    } else {
                        this.add(item.subject, new Operate(form, item.right, null), at);
                    }
                }
                calculation += 1;
            }
        }
        if (computed !== rowCount(open.evaluations)) {
            throw new Error("Unmatched evaluation in a written body");
        }
    }

    private conditions(this: mut<Collect>, open: TemplateTypes, proof: Body): void {
        const path = open.path;
        for (let i: uint32 = 0; i < proof.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const test = proof.row(id).operation;
            if (is<Background>(test) && test.mixed) {
                const next = rowCount(this.tests);
                const prior = this.named.insert(2, 0, next);
                if (prior === null) {
                    appendRow(this.tests, new Question(null, new IdList<TypeRow>()));
                }
                const point = proof.structure().link(id).point;
                this.add(
                    open.slots.at(test.value.position),
                    new Choice(point, prior ?? next, true, false, null),
                    new Site(path, point),
                );
                continue;
            }
            if (!is<Test>(test)) {
                continue;
            }
            const subject = test.predicate === null ? proof.place(test.place).type : test.view;
            const predicate = test.predicate;
            let key: uint32 = predicate === null ? 0 : 1;
            let alternatives = new IdList<TypeRow>();
            let pattern: TypeId | null = null;
            if (predicate !== null) {
                key = this.question(key, predicate);
                if (this.program.types.open(predicate)) {
                    pattern = predicate;
                }
            } else {
                let openArm = false;
                for (let j: uint32 = 0; j < test.arms.count; j += 1) {
                    const arm = proof.rows.pool.at(test.arms, j);
                    key = this.question(key, arm);
                    alternatives.append(arm);
                    openArm = openArm || this.program.types.open(arm);
                }
                if (openArm) {
                    pattern = this.program.types.knownUnion(alternatives);
                    if (pattern === null) {
                        throw new Error("Missing checked type test pattern");
                    }
                }
            }
            if (!this.program.types.open(subject) && pattern === null) {
                continue;
            }
            const next = rowCount(this.tests);
            const prior = this.named.insert(key, 0, next);
            if (prior === null) {
                appendRow(this.tests, new Question(predicate, move(alternatives)));
            }
            const point = proof.structure().link(id).point;
            const absence =
                predicate === null &&
                test.arms.count === 1 &&
                this.program.types.kind(proof.rows.pool.at(test.arms, 0)).same(kindAbsence);
            this.add(subject, new Choice(point, prior ?? next, false, absence, pattern), new Site(path, point));
        }
    }

    private question(this: mut<Collect>, start: uint32, term: TypeId): uint32 {
        const next = this.questions.count() + 3;
        return this.questions.insert(start, term.position, next) ?? next;
    }
}

export class Question {
    readonly predicate: TypeId | null;
    readonly alternatives: IdList<TypeRow>;
    constructor(predicate: TypeId | null, alternatives: owned<IdList<TypeRow>>) {
        this.predicate = predicate;
        this.alternatives = move(alternatives);
    }
}

export class Needs {
    readonly sources: Uint32Vector;

    alias(program: Program, type: TypeId): AliasUse | null {
        const source = this.sources.at(type.position);
        return declared(program.types, source === 0 ? type : new Id<TypeRow>(source - 1));
    }

    readonly written: origins<Written, program | selected>;
    private readonly tests: List<Question>;
    private readonly dependencies: List<IdList<Need>>;
    private readonly computations: PairIndex;
    private readonly rows: List<Need>;
    private readonly first: PairIndex;
    private readonly values: PairIndex;
    private readonly identities: PairIndex;

    constructor(program: Program, selected: Selection) {
        const written = new Written(program, selected);
        const bodies: borrow<BodyList> = selected.facts.bodies;
        const layouts: borrow<PairIndex> = program.rows.fieldOwners;
        let sources = new PairIndex();
        let owners = new Uint32Vector(0xffff_ffff);
        let contracts = new PairIndex();
        let members = new PairIndex();
        let aliases = new PairIndex();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const shape = program.types.at(type).shape;
            if (is<InterfaceType>(shape)) {
                const contract = program.rows.contract(shape.declaration);
                const owner = shape.declaration.position;
                if (contract !== null && contracts.insert(owner, 0, 0) === null) {
                    if (owner >= owners.count()) {
                        owners.extend(owner + 1);
                    }
                    for (let j: uint32 = 0; j < rowCount(contract.members); j += 1) {
                        const member = rowAt(contract.members, j);
                        const position = member.declaration.position;
                        members.insert(position, 0, member.signature.position);
                        if (position >= owners.count()) {
                            owners.extend(position + 1);
                        }
                    }
                }
                continue;
            }
            const alias = declared(program.types, type);
            if (alias === null) {
                continue;
            }
            const owner = alias.declaration.position;
            const prior = aliases.insert(owner, 0, alias.template.position);
            if (prior !== null && prior !== alias.template.position) {
                throw new Error("Two templates for the same alias");
            }
            if (owner >= owners.count()) {
                owners.extend(owner + 1);
            }
        }
        for (let i: uint32 = 0; i < layouts.count(); i += 1) {
            const owner = layouts.leftAt(i);
            if (owner >= owners.count()) {
                owners.extend(owner + 1);
            }
        }
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (!selected.facts.index.body(i) || written.form(bodies.identity(i)) !== i) {
                continue;
            }
            const root =
                i < bodies.instances ? i : program.closure(new Id<ClosureKey>(i - bodies.instances)).owner.position;
            const declaration = program.rows.sourceOwner(new Id<InstanceKey>(root));
            if (declaration === null) {
                continue;
            }
            const owner = declaration.position;
            if (owner >= owners.count()) {
                owners.extend(owner + 1);
            }
            const rank = owners.at(owner);
            sources.insert(owner, rank, i);
            owners.replace(owner, rank + 1);
        }
        let found = new Collect(program);
        for (let i: uint32 = 0; i < owners.count(); i += 1) {
            const layout = layouts.lookup(i, 0);
            const alias = aliases.lookup(i, 0);
            const signature = members.lookup(i, 0);
            const own = new Id<Declaration>(i);
            const contract = program.rows.contract(own);
            if (layout === null && alias === null && owners.at(i) === 0 && signature === null && contract === null) {
                continue;
            }
            found.begin(own);
            if (contract !== null) {
                for (let j: uint32 = 0; j < rowCount(contract.members); j += 1) {
                    const member = rowAt(contract.members, j);
                    found.signature(member.declaration, member.signature);
                }
            }
            if (signature !== null) {
                found.signature(own, new Id<TypeRow>(signature));
            }
            if (alias !== null) {
                found.aggregate(new Id<TypeRow>(alias));
            }
            if (layout !== null) {
                found.fields(
                    rowAt(program.rows.fieldDeclarations, layout),
                    program.rows.fieldCopies.lookup(i, 0) !== null,
                );
            }
            for (let j: uint32 = 0; j < owners.at(i); j += 1) {
                const number = sources.lookup(i, j);
                if (number === null) {
                    throw new Error("Missing definition in source order");
                }
                found.body(bodies.written(program, number).body, written.body(selected, number));
            }
        }
        const empty = createList<IdList<Need>>();
        const noComputations = new PairIndex();
        this.dependencies = move(found.dependencies);
        found.dependencies = move(empty);
        this.computations = move(found.computations);
        found.computations = move(noComputations);
        const noTests = createList<Question>();
        const noNeeds = createList<Need>();
        const noOwners = new PairIndex();
        this.tests = move(found.tests);
        found.tests = move(noTests);
        this.rows = move(found.rows);
        found.rows = move(noNeeds);
        this.first = move(found.first);
        found.first = move(noOwners);
        let values = new PairIndex();
        let identities = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            const need = rowAt(this.rows, i);
            const fact: borrow<Fact> = need.fact;
            if (is<Constant>(fact)) {
                if (fact.identity) {
                    identities.insert(need.own.position, need.subject.position, i);
                } else {
                    values.insert(need.own.position, need.subject.position, i);
                }
            }
        }
        this.values = move(values);
        this.identities = move(identities);
        this.written = move(written);
        this.sources = families(program, selected);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    test(test: uint32): borrow<Question, this> {
        return rowAt(this.tests, test);
    }

    inputs(value: Computed): borrow<IdList<Need>, this> {
        const index = this.computations.lookup(value.at.owner.serial, value.at.position);
        if (index === null) {
            throw new Error("Unknown computed operand");
        }
        return rowAt(this.dependencies, index);
    }

    literal(own: DeclarationId, literal: SymbolicLiteral): NeedId | null {
        const value = literal.value;
        if (is<InstanceKey | Computed>(value)) {
            return null;
        }
        const position = is<TypeKeyConstant>(value)
            ? this.identities.lookup(own.position, value.subject.position)
            : this.values.lookup(own.position, is<StaticConstant>(value) ? value.term.position : value.type.position);
        return position === null ? null : new Id<Need>(position);
    }

    at(id: NeedId): borrow<Need, this> {
        return rowAt(this.rows, id.position);
    }

    of(own: DeclarationId): IdList<Need> {
        let result = new IdList<Need>();
        const first = this.first.lookup(own.position, 0);
        if (first !== null) {
            for (let i = first; i < this.count() && rowAt(this.rows, i).own.same(own); i += 1) {
                result.append(new Id<Need>(i));
            }
        }
        return move(result);
    }

    here(own: DeclarationId, site: Site): IdList<Need> {
        let result = new IdList<Need>();
        const ids = this.of(own);
        for (let i: uint32 = 0; i < ids.count(); i += 1) {
            const need = this.at(ids.at(i));
            for (let j: uint32 = 0; j < rowCount(need.sites); j += 1) {
                if (rowAt(need.sites, j).same(site)) {
                    result.append(ids.at(i));
                    break;
                }
            }
        }
        return move(result);
    }
}
