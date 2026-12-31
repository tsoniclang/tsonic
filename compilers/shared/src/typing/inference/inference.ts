import { determined } from "../../types/relations/substitution.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueCALL06 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Call, Construct } from "../../syntax/nodes/expression.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindCallable, kindUnion, hasElements, kindSlice } from "../../types/domains/domains.js";
import { ValueInput, type Subject, type SubjectId, subjectScope, subjectType } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import {
    ClassType,
    ownedPassing,
    ParameterList,
    PassingMode,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import { Answers, Question } from "./claims.js";
import { BodyCheck, leftOut, parameterCount, waits, written } from "../closures/arrows.js";
import { Argument, Inferred, type BoundPattern, type PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { Equations, Slot, Slots, InputEquation } from "./equations.js";
import type { TypedRows } from "../rows/body.js";
import { DirectInput, InferredApplication, Selected } from "../rows/targets.js";
import { free, Remainder, remainder } from "./unions.js";

const unnamed =
    "Nothing here says what the type parameter is. Write it in the call, as in make<int32>() or new Box<int32>().";

const several = "Several claims are possible. Write the type arguments in the call, as in make<int32>().";

// A function at a parameter that is a union with an open arm. The arm is not known yet.
class Site implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    // The type of the value, or the arrow that waits.
    readonly operand: TypeId | NodeId;
    readonly node: NodeId;

    constructor(pattern: TypeId, operand: TypeId | NodeId, node: NodeId) {
        this.pattern = pattern;
        this.operand = operand;
        this.node = node;
    }

    fits(context: Context, arm: TypeId, slots: mut<Slots>, reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const position = slots.variable(types, arm);
        const slot = position === null ? null : slots.at(position);
        // It can still become a function type.
        if (slot !== null && slot.site === null) {
            return true;
        }
        const pattern = slot === null ? arm : slot.type;
        let work = new Equations(this.node);
        const operand = this.operand;
        if (is<Id<TypeRow>>(operand)) {
            work.add(pattern, operand);
        } else {
            work.arrow(context, pattern, operand);
        }
        return work.solve(context, slots, reports) && !work.misfit;
    }
}

// The only arm of a union that can take a function, with what it then says. `count` is the number of arms that can.
class Fits {
    count: uint32;
    arm: TypeId | null;
    slots: Slots | null;

    constructor() {
        this.count = 0;
        this.arm = null;
        this.slots = null;
    }
}

// An arrow whose body can be asked. `pattern` is what its answer is compared with.
export class ReadyArrow {
    readonly pattern: TypeId;
    readonly body: BodyCheck;

    constructor(pattern: TypeId, body: owned<BodyCheck>) {
        this.pattern = pattern;
        this.body = move(body);
    }
}

export class Inference {
    readonly call: PartialCall;
    private slots: Slots;
    private sites: List<Site>;
    private remainders: List<Remainder>;
    // What the parameters want for the arguments, with what is known at the start of a round of claims.
    private inputs: TypeList;
    // The claims among which nothing decided in the last round.
    private possible: List<Span>;
    private observed: List<SubjectId | null>;

    constructor(types: Types, call: PartialCall, inputs: owned<TypeList>) {
        this.call = call;
        this.inputs = move(inputs);
        this.observed = createList<SubjectId | null>();
        this.possible = createList<Span>();
        this.slots = new Slots(call.callee.declaration);
        this.sites = createList<Site>();
        this.remainders = createList<Remainder>();
        const pattern = call.pattern.actuals;
        for (let i: uint32 = 0; i < pattern.count; i += 1) {
            this.slots.append(new Slot(types.argument(pattern, i), null, false));
            appendRow<SubjectId | null>(this.observed, null);
        }
    }

    observe(this: mut<Inference>, types: mut<Types>, position: uint32, operand: Subject): void {
        const slot = this.slots.variable(types, this.inputs.at(position));
        if (slot === null || slot < this.call.written) {
            return;
        }
        const previous: SubjectId | null = rowAt(this.observed, slot);
        const current = types.bounds.identify(operand);
        const common =
            previous === null ? current : types.bounds.join(previous, current, subjectType(operand), false, null);
        exchangeRow<SubjectId | null>(this.observed, slot, common);
    }

    input(position: uint32): TypeId {
        return this.inputs.at(position);
    }

    // The earlier argument when two equations contradict one another.
    conflict(): NodeId | null {
        return this.slots.clash;
    }

    // Asks the claims of the types that stand at the inputs and of those that were found for a bounded parameter. Null after a
    // finding, and otherwise whether there is a new type.
    claim(
        this: mut<Inference>,
        context: mut<Context>,
        questions: owned<List<Question>>,
        bounds: List<BoundPattern>,
        node: NodeId,
        reports: mut<Reports>,
    ): boolean | null {
        const before = this.slots.filled;
        let answers = new Answers();
        for (let i: uint32 = 0; i < rowCount(bounds); i += 1) {
            const bound = rowAt(bounds, i);
            const slot = this.slots.at(bound.slot);
            const site = slot.site ?? node;
            const span = context.bindings.syntax().span(site);
            const pattern = this.known(context, bound.pattern, span, reports);
            if (pattern === null) {
                continue;
            }
            if (slot.site === null && this.slots.variable(context.headers.types(), slot.type) !== null) {
                const type = determined(context.headers.types(), pattern, span, reports);
                if (type !== null && !this.slots.waits(context.headers.types(), type, span, reports)) {
                    appendRow(answers.found, new Question(slot.type, type, site));
                }
            } else {
                answers.predicate(context, this.slots, new Question(pattern, slot.type, site), reports);
            }
        }
        for (let i: uint32 = 0; i < rowCount(questions); i += 1) {
            answers.ask(context, this.slots, rowAt(questions, i), reports);
        }
        if (reports.stopped()) {
            return null;
        }
        for (let i: uint32 = 0; i < rowCount(answers.found); i += 1) {
            const answer = rowAt(answers.found, i);
            const other = this.give(context, answer.pattern, answer.type, answer.site, reports);
            if (reports.stopped()) {
                return null;
            }
            if (other === null) {
                continue;
            }
            const syntax = context.bindings.syntax();
            reports.report(Finding.plain(issueCALL06, syntax.span(answer.site), syntax.span(other)));
            return null;
        }
        this.possible = createList<Span>();
        for (let i: uint32 = 0; i < rowCount(answers.open); i += 1) {
            appendRow(this.possible, rowAt(answers.open, i));
        }
        this.settle(context, reports);
        if (this.slots.filled === before && !reports.stopped() && !this.heads(context, reports)) {
            return null;
        }
        return reports.stopped() ? null : this.slots.filled !== before;
    }

    // The original applications remain equations after a claim or a
    // proposal fills a head. Substitute a fixed head before decomposing.
    private heads(this: mut<Inference>, context: mut<Context>, reports: mut<Reports>): boolean {
        const count = rowCount(this.slots.applications);
        if (count === 0) {
            return true;
        }
        let pending = createList<InputEquation>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(pending, rowAt(this.slots.applications, i));
        }
        this.slots.applications = createList<InputEquation>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const equation: InputEquation = rowAt(pending, i);
            const head = context.headers.types().applicationHead(equation.pattern);
            const index = this.slots.variable(context.headers.types(), head);
            if (index === null) {
                throw new Error("Expected a pending constructor");
            }
            const site = equation.site;
            const span = context.bindings.syntax().span(site);
            const source = this.slots.at(index).site;
            let work = new Equations(site);
            let ok: boolean;
            if (source === null) {
                ok = work.proposeHead(context, this.slots, equation, reports);
                if (this.slots.at(index).site === null) {
                    appendRow(this.slots.applications, equation);
                }
            } else {
                const projected = this.known(context, equation.pattern, span, reports);
                if (projected === null) {
                    return false;
                }
                work.add(projected, equation.actual);
                ok = work.solve(context, this.slots, reports) && !work.misfit;
            }
            if (!ok) {
                if (!reports.stopped()) {
                    const other = this.slots.clash ?? source;
                    reports.report(
                        Finding.plain(issueCALL06, span, other === null ? null : context.bindings.syntax().span(other)),
                    );
                }
                return false;
            }
        }
        return true;
    }

    // Puts what is known into the types of the inputs.
    refresh(this: mut<Inference>, context: mut<Context>, site: Span, reports: mut<Reports>): boolean {
        let inputs = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const input = this.inputs.at(i);
            const slot = this.slots.variable(context.headers.types(), input);
            const source = slot === null ? null : this.slots.at(slot).site;
            const at = source === null ? site : context.bindings.syntax().span(source);
            const type = this.known(context, input, at, reports);
            if (type === null) {
                return false;
            }
            inputs.append(type);
        }
        this.inputs = move(inputs);
        return true;
    }

    // The parameter that a written number or array goes to. Null if there is none, or another member of a union takes it.
    taker(context: Context, pattern: TypeId, literal: NodeId, reports: mut<Reports>): uint32 | null {
        return (
            this.slots.variable(context.headers.types(), pattern) ??
            free(context, this.slots, pattern, literal, reports)
        );
    }

    literal(this: mut<Inference>, slot: uint32 | null, type: TypeId, site: NodeId): boolean {
        return slot === null || this.slots.bind(slot, type, site, true);
    }

    // `operand` is the type of a value or an arrow that waits.
    match(
        this: mut<Inference>,
        context: Context,
        pattern: TypeId,
        operand: TypeId | NodeId,
        site: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const types = context.headers.types();
        if (!types.open(pattern)) {
            return true;
        }
        const value = is<Id<TypeRow>>(operand) ? operand : null;
        if (types.kind(pattern).same(kindUnion) && (value === null || types.kind(value).same(kindCallable))) {
            appendRow(this.sites, new Site(pattern, operand, site));
            return true;
        }
        let work = new Equations(site);
        if (!is<Id<TypeRow>>(operand)) {
            work.arrow(context, pattern, operand);
        } else if (types.kind(pattern).same(kindSlice) && hasElements(types.kind(operand))) {
            work.add(types.argument(pattern, 0), types.argument(operand, 0));
        } else {
            work.add(pattern, operand);
        }
        return work.solve(context, this.slots, reports);
    }

    // Whether the site needs no other round.
    private decided(this: mut<Inference>, context: Context, site: Site, reports: mut<Reports>): boolean {
        let fits = this.fits(context, site, reports);
        if (fits.count > 1) {
            return false;
        }
        // The check of the argument explains why no arm fits.
        const slots = move(fits.slots);
        fits.slots = null;
        if (slots !== null) {
            this.slots = move(slots);
        }
        const operand = site.operand;
        const arm = fits.arm;
        if (is<Id<TypeRow>>(operand) && arm !== null && this.slots.variable(context.headers.types(), arm) !== null) {
            appendRow(this.slots.unions, new InputEquation(site.pattern, operand, site.node));
        }
        return true;
    }

    // An arm with the inputs of the arrow comes before those with more.
    private fits(context: Context, site: Site, reports: mut<Reports>): Fits {
        const exact = this.arms(context, site, false, reports);
        return exact.count === 0 && !is<Id<TypeRow>>(site.operand) && !reports.stopped()
            ? this.arms(context, site, true, reports)
            : move(exact);
    }

    private arms(context: Context, site: Site, longer: boolean, reports: mut<Reports>): Fits {
        const types = context.headers.types();
        const count = types.alternativeCount(site.pattern);
        const operand = site.operand;
        let found = new Fits();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(site.node))) {
            return move(found);
        }
        for (let position: uint32 = 0; position < count && found.count < 2; position += 1) {
            const arm = types.alternative(site.pattern, position);
            const rest = is<Id<TypeRow>>(operand) ? null : leftOut(context, operand, arm);
            if (((rest ?? 0) !== 0) !== longer) {
                continue;
            }
            let slots = this.slots.copy();
            if (!site.fits(context, arm, slots, reports)) {
                continue;
            }
            found.count += 1;
            found.arm = arm;
            found.slots = move(slots);
        }
        return move(found);
    }

    // The type with what is known so far.
    private known(context: mut<Context>, type: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!context.headers.types().open(type)) {
            return type;
        }
        const actuals = this.slots.actuals();
        const environment = context.headers.answers(this.call.callee.declaration, actuals, reports, site);
        return environment === null ? null : context.headers.project(environment, type, reports, site);
    }

    // Null if an input of the arrow has no type yet, or if its body says nothing new.
    ready(
        context: mut<Context>,
        pattern: TypeId,
        arrow: NodeId,
        node: NodeId,
        reports: mut<Reports>,
    ): ReadyArrow | null {
        const site = context.bindings.syntax().span(node);
        if (!context.headers.types().open(pattern)) {
            return null;
        }
        let arm = pattern;
        if (context.headers.types().kind(pattern).same(kindUnion)) {
            const fits = this.fits(context, new Site(pattern, arrow, node), reports);
            if (fits.count !== 1 || fits.arm === null) {
                return null;
            }
            arm = fits.arm;
        }
        const count = parameterCount(context, arrow);
        const slot = this.slots.variable(context.headers.types(), arm);
        if (slot !== null) {
            if (this.slots.at(slot).site !== null) {
                return null;
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                if (written(context, arrow, i) === null) {
                    return null;
                }
            }
            return new ReadyArrow(arm, BodyCheck.written(context, arrow));
        }
        const types = context.headers.types();
        if (!types.kind(arm).same(kindCallable) || types.parameterCount(arm) < count) {
            return null;
        }
        const result = types.resultType(arm);
        const access = waits(context, arrow) ? ownedPassing : new PassingMode(types.resultBinding(arm).access);
        if (!this.slots.waits(types, result, site, reports)) {
            return null;
        }
        let inputs = new ParameterList();
        for (let i: uint32 = 0; i < count; i += 1) {
            const own = written(context, arrow, i);
            if (own !== null) {
                inputs.append(own.type, own.access);
                continue;
            }
            const input = context.headers.types().input(arm, i);
            if (this.slots.waits(context.headers.types(), input.type, site, reports)) {
                return null;
            }
            const type = this.known(context, input.type, site, reports);
            if (type === null) {
                return null;
            }
            inputs.append(type, input.access);
        }
        return new ReadyArrow(result, new BodyCheck(move(inputs), access, false));
    }

    // What a body gives. If it contradicts an earlier argument, that one.
    give(
        this: mut<Inference>,
        context: Context,
        pattern: TypeId,
        type: TypeId,
        site: NodeId,
        reports: mut<Reports>,
    ): NodeId | null {
        let work = new Equations(site);
        work.add(pattern, type);
        return work.solve(context, this.slots, reports) ? null : this.slots.clash;
    }

    settle(this: mut<Inference>, context: mut<Context>, reports: mut<Reports>): void {
        while (!reports.stopped()) {
            const before = this.slots.filled;
            let rest = createList<Site>();
            for (let i: uint32 = 0; i < rowCount(this.sites); i += 1) {
                const site: Site = rowAt(this.sites, i);
                if (!this.decided(context, site, reports)) {
                    appendRow(rest, site);
                }
            }
            this.sites = move(rest);
            const fresh = this.compare(context, reports);
            if (this.slots.filled === before && !fresh && !this.share(context, reports)) {
                return;
            }
        }
    }

    // Takes the equations with a union as far as their members say something. Whether there are new ones below them.
    private compare(this: mut<Inference>, context: Context, reports: mut<Reports>): boolean {
        const equations = this.slots.takeUnions();
        this.remainders = createList<Remainder>();
        let kept: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(equations) && !reports.stopped(); i += 1) {
            const equation: InputEquation = rowAt(equations, i);
            let left = remainder(context, this.slots, equation, reports);
            const slots = move(left.slots);
            left.slots = null;
            if (slots !== null) {
                this.slots = move(slots);
            }
            if (left.rest.count() === 0 || left.settled) {
                continue;
            }
            appendRow(this.slots.unions, equation);
            appendRow(this.remainders, move(left));
            kept += 1;
        }
        return rowCount(this.slots.unions) !== kept;
    }

    // Gives a parameter what the members leave. Two arguments that leave different types say nothing.
    private share(this: mut<Inference>, context: mut<Context>, reports: mut<Reports>): boolean {
        let found = createList<Slot | null>();
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) {
            appendRow<Slot | null>(found, null);
        }
        let refused = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(this.remainders); i += 1) {
            const left = rowAt(this.remainders, i);
            const position = left.open;
            if (position === null) {
                continue;
            }
            const type =
                left.rest.count() === 1
                    ? left.rest.at(0)
                    : context.headers.editTypes().union(left.rest, reports, context.bindings.syntax().span(left.site));
            if (type === null) {
                return false;
            }
            const other: Slot | null = rowAt(found, position);
            if (other === null) {
                exchangeRow<Slot | null>(found, position, new Slot(type, left.site, false));
            } else if (!other.type.same(type)) {
                refused.insert(position, 0, 0);
            }
        }
        const before = this.slots.filled;
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) {
            const slot: Slot | null = rowAt(found, i);
            if (slot === null || slot.site === null || refused.lookup(i, 0) !== null) {
                continue;
            }
            this.slots.bind(i, slot.type, slot.site, false);
        }
        return this.slots.filled !== before;
    }

    // Suggest only holes at unrestricted positions of the written head.
    // The pending equation remains unsolved.
    private partial(context: Context, index: uint32, node: NodeId): Finding | null {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const call = syntax.production(node);
        if (!is<Call>(call)) {
            return null;
        }
        for (let i: uint32 = 0; i < rowCount(this.slots.applications); i += 1) {
            const equation: InputEquation = rowAt(this.slots.applications, i);
            const head = types.applicationHead(equation.pattern);
            const slot = this.slots.variable(types, head);
            const shape = types.at(equation.actual).shape;
            const made = syntax.production(equation.site);
            if (slot === null || slot !== index || !is<ClassType>(shape) || !is<Construct>(made)) {
                continue;
            }
            const target = made.target.of(equation.site);
            const width = types.constructorArity(head);
            const count = shape.actuals.count;
            if (width === 0 || width >= count || syntax.childCount(target) !== count + 1) {
                continue;
            }
            const name = syntax.span(syntax.child(target, 0));
            const source = syntax.fileOf(target).parsed.unit().text();
            let hint = createText();
            appendText(hint, "Write a partial application explicitly, for example ");
            appendText(hint, source.slice(name.start(), name.end()) ?? "");
            appendText(hint, "<");
            let holes: uint32 = 0;
            for (let j: uint32 = 0; j < count; j += 1) {
                if (j !== 0) {
                    appendText(hint, ", ");
                }
                const parameter = types.parameterAt(shape.declaration, j);
                if (
                    holes < width &&
                    parameter !== null &&
                    is<ValueInput>(types.bounds.domain(shape.declaration, j)) &&
                    rowCount(types.bounds.conditions(parameter)) === 0
                ) {
                    appendText(hint, "_");
                    holes += 1;
                } else {
                    const part = syntax.span(syntax.child(target, j + 1));
                    appendText(hint, source.slice(part.start(), part.end()) ?? "");
                }
            }
            if (holes === width) {
                appendText(hint, ">.");
                return Finding.hinted(issueCALL06, syntax.span(call.callee.of(node)), null, finishText(hint));
            }
        }
        return null;
    }

    // The finding for a parameter without a type, with the claims that are possible.
    private open(syntax: Syntax, node: NodeId, binder: NodeId): Finding {
        if (rowCount(this.possible) === 0) {
            return Finding.hinted(issueCALL06, syntax.span(node), syntax.span(binder), unnamed);
        }
        let trail = createList<Span>();
        for (let i: uint32 = 0; i < rowCount(this.possible); i += 1) {
            appendRow(trail, rowAt(this.possible, i));
        }
        return Finding.compared(
            new Advice(issueCALL06, null, null, several),
            syntax.span(node),
            syntax.span(binder),
            move(trail),
        );
    }

    private supplied(context: Context, rows: mut<TypedRows>, inferred: List<Inferred>, selected: Selected): Selected {
        const first = rowCount(rows.directInputs);
        const types = context.headers.types();
        const receiver = selected.header.receiver !== null;
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const index = this.slots.variable(types, this.inputs.at(i));
            if (index === null || index < this.call.written) {
                continue;
            }
            const origin: Inferred = rowAt(inferred, index - this.call.written);
            const scope = origin.scope;
            if (scope === null || (context.scope !== null && scope.same(context.scope))) {
                continue;
            }
            const parameter = types.parameterAt(selected.declaration, index);
            if (parameter === null || rowCount(types.bounds.conditions(parameter)) === 0) {
                continue;
            }
            appendRow(rows.directInputs, new DirectInput(index, receiver ? i + 1 : i));
        }
        const count = rowCount(rows.directInputs) - first;
        if (count === 0) {
            return selected;
        }
        const use = new InferredApplication(selected.actuals, first, count);
        return new Selected(selected.declaration, selected.owner, use, selected.header, selected.bound);
    }

    complete(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): Selected | null {
        const declaration = this.call.callee.declaration;
        const list = typeParameters(context.bindings.syntax(), context.bindings.definition(declaration));
        if (list === null) {
            throw new Error("Missing type parameters");
        }
        let actuals = new IdList<TypeRow>();
        let inferred = createList<Inferred>();
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) {
            const slot = this.slots.at(i);
            actuals.append(slot.type);
            if (i < this.call.written) {
                continue;
            }
            const syntax = context.bindings.syntax();
            const binder = syntax.child(list, i);
            // A receiver may already have supplied a concrete argument before this trial began.
            const site = slot.site ?? (this.slots.variable(context.headers.types(), slot.type) === null ? node : null);
            if (site === null) {
                let suggestion = this.partial(context, i, node);
                if (suggestion !== null) {
                    reports.report(move(suggestion));
                } else {
                    reports.report(this.open(syntax, node, binder));
                }
                return null;
            }
            const evidence: SubjectId | null = rowAt(this.observed, i);
            const operand = evidence === null ? null : context.headers.types().bounds.subject(evidence);
            const scope = operand !== null && subjectType(operand).same(slot.type) ? subjectScope(operand) : null;
            appendRow(inferred, new Inferred(site, scope));
            const valid = new Argument(declaration, i).check(context, slot.type, site, binder, reports);
            if (valid === null) {
                return null;
            }
        }
        const selected = this.call.callee.apply(context, node, actuals, inferred, reports);
        return selected === null ? null : this.supplied(context, rows, inferred, selected);
    }
}
