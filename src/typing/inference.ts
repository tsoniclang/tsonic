import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueCALL06 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { typeParameters } from "../names/inputs.js";
import type { DeclarationId } from "../names/declaration.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import { kindCallable, kindUnion, hasElements, kindSlice } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { children } from "../types/substitution.js";
import { Application, ClassType, InterfaceType, LibraryType, ownedPassing, ParameterList, PassingMode, RecordType, Signature, type TypeId,
    type TypeList, type TypeRow, Variable } from "../types/type-rows.js";
import { BodyCheck, leftOut, parameterCount, waits, written } from "./arrows.js";
import { Argument, type PartialCall } from "./callee.js";
import type { Context } from "./context.js";
import type { Selected } from "./targets.js";

// A constructor supplied in the prefix has already expanded. Never guess one by reversing an alias. Records have the same head
// if they have the same names.
function sameHead(types: Types, pattern: TypeId, actual: TypeId): boolean {
    const p = types.at(pattern).shape;
    const a = types.at(actual).shape;
    if (is<ClassType>(p)) return is<ClassType>(a) && p.declaration.same(a.declaration);
    if (is<InterfaceType>(p)) return is<InterfaceType>(a) && p.declaration.same(a.declaration);
    if (is<LibraryType>(p)) return is<LibraryType>(a) && p.family.same(a.family);
    if (is<RecordType>(p)) return is<RecordType>(a) && p.names.set === a.names.set;
    return is<Application>(p) && is<Application>(a) && p.head.same(a.head);
}

// A slot without a site has no type yet.
class Slot implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: NodeId | null;
    readonly literal: boolean;

    constructor(type: TypeId, site: NodeId | null, literal: boolean) {
        this.type = type;
        this.site = site;
        this.literal = literal;
    }
}

// What the parameters of one declaration stand for in a call.
class Slots {
    private readonly declaration: DeclarationId;
    private rows: List<Slot>;
    filled: uint32;
    // The evidence that the last equation contradicts.
    clash: NodeId | null;

    constructor(declaration: DeclarationId) {
        this.clash = null;
        this.declaration = declaration;
        this.rows = createList<Slot>();
        this.filled = 0;
    }

    append(this: mut<Slots>, slot: Slot): void {
        if (slot.site !== null) this.filled += 1;
        appendRow(this.rows, slot);
    }

    count(): uint32 { return rowCount(this.rows); }
    at(position: uint32): Slot { return rowAt(this.rows, position); }

    copy(): Slots {
        let result = new Slots(this.declaration);
        for (let i: uint32 = 0; i < this.count(); i += 1) result.append(this.at(i));
        return move(result);
    }

    variable(types: Types, pattern: TypeId): uint32 | null {
        const shape = types.at(pattern).shape;
        if (!is<Variable>(shape) || !shape.asked || !shape.declaration.same(this.declaration)) return null;
        return shape.position;
    }

    // Whether the type mentions a parameter that has no type yet.
    waits(types: Types, pattern: TypeId, site: Span, reports: mut<Reports>): boolean {
        let pending = new IdList<TypeRow>();
        let seen = new PairIndex();
        pending.append(pattern);
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (!types.open(type) || seen.insert(type.position, 0, 0) !== null) continue;
            if (!reports.admitWork(chargeCandidate, 1, site)) return false;
            const position = this.variable(types, type);
            if (position !== null) {
                if (this.at(position).site === null) return true;
                continue;
            }
            const shape = types.at(type).shape;
            const parts = children(shape);
            if (parts === null) continue;
            for (let i: uint32 = 0; i < parts.count; i += 1) pending.append(types.argument(parts, i));
            if (is<Signature>(shape)) pending.append(shape.result);
            else if (is<Application>(shape)) pending.append(shape.head);
        }
        return false;
    }

    // The types so far. A parameter without one stands for itself.
    actuals(): TypeList {
        let result = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            result.append(this.at(i).type);
        }
        return move(result);
    }

    // False if the slot is something else already. A literal gives way to every other evidence.
    bind(this: mut<Slots>, position: uint32, type: TypeId, site: NodeId, literal: boolean): boolean {
        const slot = this.at(position);
        if (slot.site !== null) {
            if ((literal && !slot.literal) || slot.type.same(type)) return true;
            this.clash = slot.site;
            return false;
        }
        this.filled += 1;
        exchangeRow(this.rows, position, new Slot(type, site, literal));
        return true;
    }
}

// An equation can contain a shared type graph. Expand each pair at most once for this operand.
class Equations {
    private patterns: TypeList;
    private values: TypeList;
    private seen: PairIndex;
    private readonly site: NodeId;
    // Whether a part is something else than the pattern asks for. A single parameter leaves that to the final check.
    misfit: boolean;

    constructor(site: NodeId) {
        this.patterns = new IdList<TypeRow>();
        this.values = new IdList<TypeRow>();
        this.seen = new PairIndex();
        this.site = site;
        this.misfit = false;
    }

    add(this: mut<Equations>, pattern: TypeId, actual: TypeId): void {
        if (this.seen.insert(pattern.position, actual.position, 0) !== null) return;
        this.patterns.append(pattern);
        this.values.append(actual);
    }

    // The written parts of an arrow. The others say nothing, and neither do the inputs that it leaves out.
    arrow(this: mut<Equations>, context: Context, pattern: TypeId, arrow: NodeId): void {
        const types = context.headers.types();
        const count = parameterCount(context, arrow);
        if (!types.kind(pattern).same(kindCallable) || types.parameterCount(pattern) < count) {
            this.misfit = true;
            return;
        }
        for (let i: uint32 = 0; i <= count; i += 1) {
            const part = written(context, arrow, i);
            if (part === null) continue;
            const result = i === count;
            const access = result ? new PassingMode(types.resultBinding(pattern).access) : types.parameterAccess(pattern, i);
            if (access.same(part.access)) this.add(result ? types.resultType(pattern) : types.parameterType(pattern, i), part.type);
            else this.misfit = true;
        }
    }

    private expand(this: mut<Equations>, types: Types, pattern: TypeId, actual: TypeId, site: Span, reports: mut<Reports>): boolean {
        const p = types.at(pattern).shape;
        const a = types.at(actual).shape;
        this.misfit = this.misfit || !matches(types, pattern, actual);
        if (is<Signature>(p) && is<Signature>(a)) {
            const count = p.inputs.count;
            if (count !== a.inputs.count) return true;
            if (!reports.admitWork(chargeCandidate, count, site)) return false;
            for (let i: uint32 = 0; i < count; i += 1) {
                if (!types.parameterAccess(pattern, i).same(types.parameterAccess(actual, i))) return true;
            }
            this.add(p.result, a.result);
            for (let i = count; i > 0; i -= 1) this.add(types.parameterType(pattern, i - 1), types.parameterType(actual, i - 1));
        } else if (sameHead(types, pattern, actual)) {
            const count = types.argumentCount(pattern);
            if (count !== types.argumentCount(actual)) return true;
            if (!reports.admitWork(chargeCandidate, count, site)) return false;
            for (let i = count; i > 0; i -= 1) this.add(types.argument(pattern, i - 1), types.argument(actual, i - 1));
        }
        return true;
    }

    // False if a slot would have two types.
    solve(this: mut<Equations>, context: Context, slots: mut<Slots>, reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const span = context.bindings.syntax().span(this.site);
        while (this.patterns.count() !== 0) {
            const left = this.patterns.pop();
            const right = this.values.pop();
            if (!types.open(left)) {
                if (!left.same(right)) this.misfit = true;
                continue;
            }
            if (!reports.admitWork(chargeCandidate, 1, span)) return false;
            const slot = slots.variable(types, left);
            if (slot !== null) {
                if (!slots.bind(slot, right, this.site, false)) return false;
            } else if (!this.expand(types, left, right, span, reports)) return false;
        }
        return true;
    }
}

// Whether the outermost form of an open pattern is that of the type.
function matches(types: Types, pattern: TypeId, actual: TypeId): boolean {
    if (pattern.same(actual)) return true;
    const p = types.at(pattern).shape;
    if (!is<Signature>(p)) return sameHead(types, pattern, actual) && types.argumentCount(pattern) === types.argumentCount(actual);
    const a = types.at(actual).shape;
    if (!is<Signature>(a) || p.inputs.count !== a.inputs.count) return false;
    for (let i: uint32 = 0; i < p.inputs.count; i += 1) {
        if (!types.parameterAccess(pattern, i).same(types.parameterAccess(actual, i))) return false;
    }
    const access = types.resultBinding(pattern).access;
    if (!access.same(types.resultBinding(actual).access)) return false;
    return access.value() || types.resultBindingId(pattern).same(types.resultBindingId(actual));
}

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

    constructor(types: Types, call: PartialCall) {
        this.call = call;
        this.slots = new Slots(call.callee.declaration);
        this.sites = createList<Site>();
        const pattern = call.pattern.actuals;
        for (let i: uint32 = 0; i < pattern.count; i += 1) this.slots.append(new Slot(types.argument(pattern, i), null, false));
    }

    literal(this: mut<Inference>, types: Types, pattern: TypeId, type: TypeId, site: NodeId): boolean {
        const slot = this.slots.variable(types, pattern);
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

    settle(this: mut<Inference>, context: Context, reports: mut<Reports>): void {
        let progress = true;
        while (progress && !reports.stopped()) {
            const before = this.slots.filled;
            let rest = createList<Site>();
            for (let i: uint32 = 0; i < rowCount(this.sites); i += 1) {
                const site: Site = rowAt(this.sites, i);
                if (!this.decided(context, site, reports)) appendRow(rest, site);
            }
            this.sites = move(rest);
            progress = this.slots.filled !== before;
        }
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
                reports.report(Finding.plain(issueCALL06, syntax.span(node), syntax.span(binder)));
                return null;
            }
            inferred.append(site);
            const valid = new Argument(declaration, i).check(context, slot.type, site, binder, reports);
            if (valid === null) return null;
        }
        return this.call.callee.apply(context, node, actuals, inferred, reports);
    }
}
