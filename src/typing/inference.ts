import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueCALL06 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { typeParameters } from "../names/inputs.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Types } from "../types/formation.js";
import { Application, ClassType, InterfaceType, LibraryType, Signature, type TypeId, type TypeList, type TypeRow,
    Variable } from "../types/type-rows.js";
import { Argument, type PartialCall } from "./callee.js";
import type { Context } from "./context.js";
import type { Selected } from "./targets.js";

// A constructor supplied in the prefix has already expanded. Never guess one by reversing an alias.
function sameHead(types: Types, pattern: TypeId, actual: TypeId): boolean {
    const p = types.at(pattern).shape;
    const a = types.at(actual).shape;
    if (is<ClassType>(p)) return is<ClassType>(a) && p.declaration.same(a.declaration);
    if (is<InterfaceType>(p)) return is<InterfaceType>(a) && p.declaration.same(a.declaration);
    if (is<LibraryType>(p)) return is<LibraryType>(a) && p.family.same(a.family);
    return is<Application>(p) && is<Application>(a) && p.head.same(a.head);
}

// An equation can contain a shared type graph. Expand each pair at most once for this operand.
class Equations {
    patterns: TypeList;
    values: TypeList;
    private seen: PairIndex;

    constructor() {
        this.patterns = new IdList<TypeRow>();
        this.values = new IdList<TypeRow>();
        this.seen = new PairIndex();
    }

    add(this: mut<Equations>, pattern: TypeId, actual: TypeId): void {
        if (this.seen.insert(pattern.position, actual.position, 0) !== null) return;
        this.patterns.append(pattern);
        this.values.append(actual);
    }

    expand(this: mut<Equations>, types: Types, pattern: TypeId, actual: TypeId, site: Span, reports: mut<Reports>): boolean {
        const p = types.at(pattern).shape;
        const a = types.at(actual).shape;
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
}

export class Inference {
    private readonly call: PartialCall;
    private actuals: TypeList;
    private evidence: PairIndex;

    constructor(types: Types, call: PartialCall) {
        this.call = call;
        this.actuals = new IdList<TypeRow>();
        this.evidence = new PairIndex();
        const pattern = call.pattern.actuals;
        for (let i: uint32 = 0; i < pattern.count; i += 1) this.actuals.append(types.argument(pattern, i));
    }

    private variable(types: Types, pattern: TypeId): uint32 | null {
        const shape = types.at(pattern).shape;
        if (!is<Variable>(shape) || !shape.declaration.same(this.call.callee.declaration)) return null;
        return shape.position < this.call.written ? null : shape.position;
    }

    private bind(this: mut<Inference>, slot: uint32, type: TypeId, site: NodeId, literal: boolean): boolean {
        const first = this.evidence.lookup(slot, 0);
        if (first !== null) {
            if (literal && this.evidence.lookup(slot, 1) === null) return true;
            return this.actuals.at(slot).same(type);
        }
        this.evidence.insert(slot, 0, site.position);
        if (literal) this.evidence.insert(slot, 1, site.position);
        this.actuals.replace(slot, type);
        return true;
    }

    literal(this: mut<Inference>, types: Types, pattern: TypeId, type: TypeId, site: NodeId): boolean {
        const slot = this.variable(types, pattern);
        return slot === null || this.bind(slot, type, site, true);
    }

    match(this: mut<Inference>, context: Context, pattern: TypeId, value: TypeId, site: NodeId,
        reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const span = context.bindings.syntax().span(site);
        let work = new Equations();
        work.add(pattern, value);
        while (work.patterns.count() !== 0) {
            const left = work.patterns.pop();
            const right = work.values.pop();
            if (!types.open(left)) continue;
            if (!reports.admitWork(chargeCandidate, 1, span)) return false;
            const slot = this.variable(types, left);
            if (slot !== null) {
                if (!this.bind(slot, right, site, false)) return false;
            } else if (!work.expand(types, left, right, span, reports)) return false;
        }
        return true;
    }

    complete(context: mut<Context>, node: NodeId, reports: mut<Reports>): Selected | null {
        const declaration = this.call.callee.declaration;
        const list = typeParameters(context.bindings.syntax(), context.bindings.definition(declaration));
        if (list === null) throw new Error("Missing type parameters");
        for (let i = this.call.written; i < this.actuals.count(); i += 1) {
            const syntax = context.bindings.syntax();
            const binder = syntax.child(list, i);
            const source = this.evidence.lookup(i, 0);
            if (source === null) {
                reports.report(Finding.plain(issueCALL06, syntax.span(node), syntax.span(binder)));
                return null;
            }
            const site = new Id<Node>(source);
            const valid = new Argument(declaration, i).check(context, this.actuals.at(i), site, binder, reports);
            if (valid === null) return null;
        }
        return this.call.callee.apply(context, node, this.actuals, reports);
    }
}
