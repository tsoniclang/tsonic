import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueCALL06 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { typeParameters } from "../names/inputs.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import { kindCallable, kindUnion, hasElements, kindSlice } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { ownedPassing, ParameterList, PassingMode, type TypeId, type TypeRow } from "../types/type-rows.js";
import { BodyCheck, leftOut, parameterCount, waits, written } from "./arrows.js";
import { Argument, type PartialCall } from "./callee.js";
import type { Context } from "./context.js";
import { Equations, Slot, Slots, UnionEquation } from "./equations.js";
import type { Selected } from "./targets.js";
import { free, Remainder, remainder } from "./unions.js";

const unnamed = "Nothing here says what the type parameter is. Write it in the call, as in make<int32>() or new Box<int32>().";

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
        if (slot !== null && slot.site === null) return true;
        const pattern = slot === null ? arm : slot.type;
        let work = new Equations(this.node);
        const operand = this.operand;
        if (is<Id<TypeRow>>(operand)) work.add(pattern, operand);
        else work.arrow(context, pattern, operand);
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

    constructor(types: Types, call: PartialCall) {
        this.call = call;
        this.slots = new Slots(call.callee.declaration);
        this.sites = createList<Site>();
        this.remainders = createList<Remainder>();
        const pattern = call.pattern.actuals;
        for (let i: uint32 = 0; i < pattern.count; i += 1) this.slots.append(new Slot(types.argument(pattern, i), null, false));
    }

    // The parameter that a written number or array goes to. Null if there is none, or another member of a union takes it.
    taker(context: Context, pattern: TypeId, literal: NodeId, reports: mut<Reports>): uint32 | null {
        return this.slots.variable(context.headers.types(), pattern) ?? free(context, this.slots, pattern, literal, reports);
    }

    literal(this: mut<Inference>, slot: uint32 | null, type: TypeId, site: NodeId): boolean {
        return slot === null || this.slots.bind(slot, type, site, true);
    }

    // `operand` is the type of a value or an arrow that waits.
    match(this: mut<Inference>, context: Context, pattern: TypeId, operand: TypeId | NodeId, site: NodeId,
        reports: mut<Reports>): boolean {
        const types = context.headers.types();
        if (!types.open(pattern)) return true;
        const value = is<Id<TypeRow>>(operand) ? operand : null;
        if (types.kind(pattern).same(kindUnion) && (value === null || types.kind(value).same(kindCallable))) {
            appendRow(this.sites, new Site(pattern, operand, site));
            return true;
        }
        let work = new Equations(site);
        if (!is<Id<TypeRow>>(operand)) work.arrow(context, pattern, operand);
        else if (types.kind(pattern).same(kindSlice) && hasElements(types.kind(operand))) {
            work.add(types.argument(pattern, 0), types.argument(operand, 0));
        } else work.add(pattern, operand);
        return work.solve(context, this.slots, reports);
    }

    // Whether the site needs no other round.
    private decided(this: mut<Inference>, context: Context, site: Site, reports: mut<Reports>): boolean {
        let fits = this.fits(context, site, reports);
        if (fits.count > 1) return false;
        // The check of the argument explains why no arm fits.
        const slots = move(fits.slots);
        fits.slots = null;
        if (slots !== null) this.slots = move(slots);
        const operand = site.operand;
        const arm = fits.arm;
        if (is<Id<TypeRow>>(operand) && arm !== null && this.slots.variable(context.headers.types(), arm) !== null) {
            appendRow(this.slots.unions, new UnionEquation(site.pattern, operand, site.node));
        }
        return true;
    }

    // An arm with the inputs of the arrow comes before those with more.
    private fits(context: Context, site: Site, reports: mut<Reports>): Fits {
        const exact = this.arms(context, site, false, reports);
        return exact.count === 0 && !is<Id<TypeRow>>(site.operand) && !reports.stopped() ? this.arms(context, site, true, reports) : move(exact);
    }

    private arms(context: Context, site: Site, longer: boolean, reports: mut<Reports>): Fits {
        const types = context.headers.types();
        const count = types.alternativeCount(site.pattern);
        const operand = site.operand;
        let found = new Fits();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(site.node))) return move(found);
        for (let position: uint32 = 0; position < count && found.count < 2; position += 1) {
            const arm = types.alternative(site.pattern, position);
            const rest = is<Id<TypeRow>>(operand) ? null : leftOut(context, operand, arm);
            if (((rest ?? 0) !== 0) !== longer) continue;
            let slots = this.slots.copy();
            if (!site.fits(context, arm, slots, reports)) continue;
            found.count += 1;
            found.arm = arm;
            found.slots = move(slots);
        }
        return move(found);
    }

    // The type with what is known so far.
    private known(context: mut<Context>, type: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!context.headers.types().open(type)) return type;
        const actuals = this.slots.actuals();
        const environment = context.headers.answers(this.call.callee.declaration, actuals, reports, site);
        return environment === null ? null : context.headers.project(environment, type, reports, site);
    }

    // Null if an input of the arrow has no type yet, or if its body says nothing new.
    ready(context: mut<Context>, pattern: TypeId, arrow: NodeId, node: NodeId, reports: mut<Reports>): ReadyArrow | null {
        const site = context.bindings.syntax().span(node);
        if (!context.headers.types().open(pattern)) return null;
        let arm = pattern;
        if (context.headers.types().kind(pattern).same(kindUnion)) {
            const fits = this.fits(context, new Site(pattern, arrow, node), reports);
            if (fits.count !== 1 || fits.arm === null) return null;
            arm = fits.arm;
        }
        const count = parameterCount(context, arrow);
        const slot = this.slots.variable(context.headers.types(), arm);
        if (slot !== null) {
            if (this.slots.at(slot).site !== null) return null;
            for (let i: uint32 = 0; i < count; i += 1) if (written(context, arrow, i) === null) return null;
            return new ReadyArrow(arm, BodyCheck.written(context, arrow));
        }
        const types = context.headers.types();
        if (!types.kind(arm).same(kindCallable) || types.parameterCount(arm) < count) return null;
        const result = types.resultType(arm);
        const access = waits(context, arrow) ? ownedPassing : new PassingMode(types.resultBinding(arm).access);
        if (!this.slots.waits(types, result, site, reports)) return null;
        let inputs = new ParameterList();
        for (let i: uint32 = 0; i < count; i += 1) {
            const own = written(context, arrow, i);
            if (own !== null) {
                inputs.append(own.type, own.access);
                continue;
            }
            const input = context.headers.types().input(arm, i);
            if (this.slots.waits(context.headers.types(), input.type, site, reports)) return null;
            const type = this.known(context, input.type, site, reports);
            if (type === null) return null;
            inputs.append(type, input.access);
        }
        return new ReadyArrow(result, new BodyCheck(move(inputs), access, false));
    }

    // What a body gives. If it contradicts an earlier argument, that one.
    give(this: mut<Inference>, context: Context, pattern: TypeId, type: TypeId, site: NodeId, reports: mut<Reports>): NodeId | null {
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
                if (!this.decided(context, site, reports)) appendRow(rest, site);
            }
            this.sites = move(rest);
            const fresh = this.compare(context, reports);
            if (this.slots.filled === before && !fresh && !this.share(context, reports)) return;
        }
    }

    // Takes the equations with a union as far as their members say something. Whether there are new ones below them.
    private compare(this: mut<Inference>, context: Context, reports: mut<Reports>): boolean {
        const equations = this.slots.takeUnions();
        this.remainders = createList<Remainder>();
        let kept: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(equations) && !reports.stopped(); i += 1) {
            const equation: UnionEquation = rowAt(equations, i);
            let left = remainder(context, this.slots, equation, reports);
            const slots = move(left.slots);
            left.slots = null;
            if (slots !== null) this.slots = move(slots);
            if (left.rest.count() === 0 || left.settled) continue;
            appendRow(this.slots.unions, equation);
            appendRow(this.remainders, move(left));
            kept += 1;
        }
        return rowCount(this.slots.unions) !== kept;
    }

    // Gives a parameter what the members leave. Two arguments that leave different types say nothing.
    private share(this: mut<Inference>, context: mut<Context>, reports: mut<Reports>): boolean {
        let found = createList<Slot | null>();
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) appendRow<Slot | null>(found, null);
        let refused = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(this.remainders); i += 1) {
            const left = rowAt(this.remainders, i);
            const position = left.open;
            if (position === null) continue;
            const type = left.rest.count() === 1 ? left.rest.at(0)
                : context.headers.editTypes().union(left.rest, reports, context.bindings.syntax().span(left.site));
            if (type === null) return false;
            const other: Slot | null = rowAt(found, position);
            if (other === null) exchangeRow<Slot | null>(found, position, new Slot(type, left.site, false));
            else if (!other.type.same(type)) refused.insert(position, 0, 0);
        }
        const before = this.slots.filled;
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) {
            const slot: Slot | null = rowAt(found, i);
            if (slot === null || slot.site === null || refused.lookup(i, 0) !== null) continue;
            this.slots.bind(i, slot.type, slot.site, false);
        }
        return this.slots.filled !== before;
    }

    complete(context: mut<Context>, node: NodeId, reports: mut<Reports>): Selected | null {
        const declaration = this.call.callee.declaration;
        const list = typeParameters(context.bindings.syntax(), context.bindings.definition(declaration));
        if (list === null) throw new Error("Missing type parameters");
        let actuals = new IdList<TypeRow>();
        let inferred = new IdList<Node>();
        for (let i: uint32 = 0; i < this.slots.count(); i += 1) {
            const slot = this.slots.at(i);
            actuals.append(slot.type);
            if (i < this.call.written) continue;
            const syntax = context.bindings.syntax();
            const binder = syntax.child(list, i);
            const site = slot.site;
            if (site === null) {
                reports.report(Finding.hinted(issueCALL06, syntax.span(node), syntax.span(binder), unnamed));
                return null;
            }
            inferred.append(site);
            const valid = new Argument(declaration, i).check(context, slot.type, site, binder, reports);
            if (valid === null) return null;
        }
        return this.call.callee.apply(context, node, actuals, inferred, reports);
    }
}
