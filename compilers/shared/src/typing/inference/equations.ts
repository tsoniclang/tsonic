import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindCallable, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { sameHead } from "../../types/relations/substitution.js";
import {
    children,
    singleChild,
    ClassType,
    Application,
    PassingMode,
    Signature,
    type TypeId,
    type TypeList,
    type TypeRow,
    Variable,
} from "../../types/rows/type-rows.js";
import { parameterCount, written } from "../closures/arrows.js";
import type { Context } from "../context/context.js";

// A slot without a site has no type yet.
export class Slot implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: NodeId | null;
    readonly literal: boolean;

    constructor(type: TypeId, site: NodeId | null, literal: boolean) {
        this.type = type;
        this.site = site;
        this.literal = literal;
    }
}

// An equation deferred until other operands can supply its open parts.
export class InputEquation implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly actual: TypeId;
    readonly site: NodeId;

    constructor(pattern: TypeId, actual: TypeId, site: NodeId) {
        this.pattern = pattern;
        this.actual = actual;
        this.site = site;
    }
}

// What the parameters of one declaration stand for in a call.
export class Slots {
    private readonly declaration: DeclarationId;
    private rows: List<Slot>;
    filled: uint32;
    // The evidence that the last equation contradicts.
    clash: NodeId | null;
    // The equations with a union, which come after the others.
    unions: List<InputEquation>;
    applications: List<InputEquation>;

    constructor(declaration: DeclarationId) {
        this.clash = null;
        this.unions = createList<InputEquation>();
        this.declaration = declaration;
        this.rows = createList<Slot>();
        this.filled = 0;
        this.applications = createList<InputEquation>();
    }

    append(this: mut<Slots>, slot: Slot): void {
        if (slot.site !== null) {
            this.filled += 1;
        }
        appendRow(this.rows, slot);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: uint32): Slot {
        return rowAt(this.rows, position);
    }

    copy(): Slots {
        let result = new Slots(this.declaration);
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            result.append(this.at(i));
        }
        for (let i: uint32 = 0; i < rowCount(this.unions); i += 1) {
            appendRow(result.unions, rowAt(this.unions, i));
        }
        for (let i: uint32 = 0; i < rowCount(this.applications); i += 1) {
            appendRow(result.applications, rowAt(this.applications, i));
        }
        return move(result);
    }

    takeUnions(this: mut<Slots>): List<InputEquation> {
        let equations = createList<InputEquation>();
        for (let i: uint32 = 0; i < rowCount(this.unions); i += 1) {
            appendRow(equations, rowAt(this.unions, i));
        }
        this.unions = createList<InputEquation>();
        return move(equations);
    }

    variable(types: Types, pattern: TypeId): uint32 | null {
        const shape = types.at(pattern).shape;
        if (!is<Variable>(shape) || !shape.asked || !shape.declaration.same(this.declaration)) {
            return null;
        }
        return shape.position;
    }

    // Whether the type mentions a parameter that has no type yet.
    waits(types: Types, pattern: TypeId, site: Span, reports: mut<Reports>): boolean {
        let pending = new IdList<TypeRow>();
        let seen = new PairIndex();
        pending.append(pattern);
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (!types.open(type) || seen.insert(type.position, 0, 0) !== null) {
                continue;
            }
            if (!reports.admitWork(chargeCandidate, 1, site)) {
                return false;
            }
            const position = this.variable(types, type);
            if (position !== null) {
                if (this.at(position).site === null) {
                    return true;
                }
                continue;
            }
            const shape = types.at(type).shape;
            const single = singleChild(shape);
            if (single !== null) {
                pending.append(single);
            }
            const parts = children(shape);
            if (parts !== null) {
                for (let i: uint32 = 0; i < parts.count; i += 1) {
                    pending.append(types.argument(parts, i));
                }
            }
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
            if ((literal && !slot.literal) || slot.type.same(type)) {
                return true;
            }
            this.clash = slot.site;
            return false;
        }
        this.filled += 1;
        exchangeRow(this.rows, position, new Slot(type, site, literal));
        return true;
    }
}

// An equation can contain a shared type graph. Expand each pair at most once for this operand.
export class Equations {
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
        if (this.seen.insert(pattern.position, actual.position, 0) !== null) {
            return;
        }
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
            if (part === null) {
                continue;
            }
            const result = i === count;
            const access = result
                ? new PassingMode(types.resultBinding(pattern).access)
                : types.parameterAccess(pattern, i);
            if (access.same(part.access)) {
                this.add(result ? types.resultType(pattern) : types.parameterType(pattern, i), part.type);
            } else {
                this.misfit = true;
            }
        }
    }

    // Open applications are opaque until the ordinary equations and claims
    // have had their turn. Only a complete class head can be proposed.
    proposeHead(
        this: mut<Equations>,
        context: mut<Context>,
        slots: mut<Slots>,
        equation: InputEquation,
        reports: mut<Reports>,
    ): boolean {
        const types = context.headers.types();
        const head = types.applicationHead(equation.pattern);
        const index = slots.variable(types, head);
        const shape = types.at(equation.actual).shape;
        if (index === null || !is<ClassType>(shape) || types.constructorArity(head) !== shape.actuals.count) {
            return true;
        }
        const declaration = shape.declaration;
        const count = shape.actuals.count;
        const proposal = context.headers.constructorOf(context.bindings, declaration, equation.site, reports);
        if (proposal === null) {
            return !reports.stopped();
        }
        if (!slots.bind(index, proposal, equation.site, false)) {
            return false;
        }
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(equation.site))) {
            return false;
        }
        for (let n = count; n > 0; n -= 1) {
            const pattern = context.headers.types().argument(equation.pattern, n - 1);
            const actual = context.headers.types().argument(equation.actual, n - 1);
            this.add(pattern, actual);
        }
        return this.solve(context, slots, reports);
    }

    private expand(
        this: mut<Equations>,
        types: Types,
        pattern: TypeId,
        actual: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const p = types.at(pattern).shape;
        const a = types.at(actual).shape;
        this.misfit = this.misfit || !matches(types, pattern, actual);
        if (is<Signature>(p) && is<Signature>(a)) {
            const count = p.inputs.count;
            if (count !== a.inputs.count) {
                return true;
            }
            if (!reports.admitWork(chargeCandidate, count, site)) {
                return false;
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                if (!types.parameterAccess(pattern, i).same(types.parameterAccess(actual, i))) {
                    return true;
                }
            }
            this.add(p.result, a.result);
            for (let i = count; i > 0; i -= 1) {
                this.add(types.parameterType(pattern, i - 1), types.parameterType(actual, i - 1));
            }
        } else if (sameHead(types, pattern, actual)) {
            const count = types.argumentCount(pattern);
            if (count !== types.argumentCount(actual)) {
                return true;
            }
            if (!reports.admitWork(chargeCandidate, count, site)) {
                return false;
            }
            for (let i = count; i > 0; i -= 1) {
                this.add(types.argument(pattern, i - 1), types.argument(actual, i - 1));
            }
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
                if (!left.same(right)) {
                    this.misfit = true;
                }
                continue;
            }
            if (!reports.admitWork(chargeCandidate, 1, span)) {
                return false;
            }
            const slot = slots.variable(types, left);
            if (slot !== null) {
                if (!slots.bind(slot, right, this.site, false)) {
                    return false;
                }
            } else if (types.kind(left).same(kindUnion)) {
                if (!left.same(right)) {
                    appendRow(slots.unions, new InputEquation(left, right, this.site));
                }
            } else if (
                is<Application>(types.at(left).shape) &&
                slots.variable(types, types.applicationHead(left)) !== null
            ) {
                appendRow(slots.applications, new InputEquation(left, right, this.site));
            } else if (!this.expand(types, left, right, span, reports)) {
                return false;
            }
        }
        return true;
    }
}

// Whether the outermost form of an open pattern is that of the type.
function matches(types: Types, pattern: TypeId, actual: TypeId): boolean {
    if (pattern.same(actual)) {
        return true;
    }
    const p = types.at(pattern).shape;
    if (!is<Signature>(p)) {
        return sameHead(types, pattern, actual) && types.argumentCount(pattern) === types.argumentCount(actual);
    }
    const a = types.at(actual).shape;
    if (!is<Signature>(a) || p.inputs.count !== a.inputs.count) {
        return false;
    }
    for (let i: uint32 = 0; i < p.inputs.count; i += 1) {
        if (!types.parameterAccess(pattern, i).same(types.parameterAccess(actual, i))) {
            return false;
        }
    }
    const access = types.resultBinding(pattern).access;
    if (!access.same(types.resultBinding(actual).access)) {
        return false;
    }
    return access.value() || types.resultBindingId(pattern).same(types.resultBindingId(actual));
}
