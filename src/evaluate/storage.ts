import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { ChargeSite } from "../model/limits.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { Aggregate, aggregate, type ConstantValue, Fields, isConstant, type Location, location, type RuntimeValue } from "../types/value.js";

export class Layouts {
    private owners = new PairIndex();
    private layouts = new List<Fields>();

    create(this: mut<Layouts>, syntax: Syntax, headers: Headers, type: TypeId, site: ChargeSite,
        reports: mut<Reports>): Aggregate | null {
        const declaration = headers.types().nominalOwner(type);
        const owner = declaration.index();
        const known = this.owners.lookup(owner, 0);
        let layout: Fields;
        if (known === null) {
            if (!reports.admitEvaluationBytes(site, 32)) return null;
            layout = new Fields(syntax.decorator(syntax.definition(owner)) !== null,
                headers.dropHook(declaration), headers.requiresFinish(declaration));
            for (let index = owner + 1; index < syntax.definitionCount(); index += 1) {
                if (!reports.admitOperation(site)) return null;
                if (syntax.containingDeclaration(index) !== owner) break;
                if (syntax.kind(syntax.definition(index)) !== "Field") continue;
                if (!reports.admitEvaluationBytes(site, 16)) return null;
                layout.add(index);
            }
            this.owners.insert(owner, 0, this.layouts.count());
            this.layouts.append(layout);
        } else layout = this.layouts.at(known);
        if (!reports.admitEvaluationBytes(site, 16)) return null;
        const value = new Aggregate(type, layout.count(), null, layout);
        value.begin();
        for (let index: uint32 = 0; index < layout.count(); index += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
            value.append(null);
        }
        return value;
    }
}

class Traversal {
    readonly source: Aggregate;
    readonly target: Aggregate | null;
    next: uint32 = 0;

    constructor(source: Aggregate, duplicate: boolean) {
        this.source = source;
        this.target = duplicate ? new Aggregate(source.type, source.count, source.fill, source.fields) : null;
    }

    install(this: mut<Traversal>, value: ConstantValue | Location): void {
        if (this.target === null) return;
        if (this.source.fill === null) this.target.append(value);
        else this.target.write(this.source.key(this.next - 1), value, false);
    }
}

export function transfer(value: RuntimeValue, duplicate: boolean, site: ChargeSite, active: uint32,
    reports: mut<Reports>): ConstantValue | null {
    if (!isConstant(value)) return null;
    if (!aggregate(value)) return value;
    if (!reports.admitEvaluation(site, active, true, duplicate ? 48 : 32)) return null;
    const stack = new List<Traversal>();
    stack.append(new Traversal(value, duplicate));
    while (stack.count() !== 0) {
        const current = stack.at(stack.count() - 1);
        const source = current.source;
        if (!source.complete() || source.fields?.materializable === false || (source.fill === null && source.stored() !== source.count)) return null;
        if (current.next === source.stored()) {
            stack.pop();
            const finished = current.target ?? source;
            if (stack.count() === 0) return finished;
            stack.at(stack.count() - 1).install(finished);
            continue;
        }
        if (!reports.admitOperation(site)) return null;
        if (duplicate && !reports.admitEvaluationBytes(site, source.fill === null ? 16 : 32)) return null;
        const child = source.storedAt(current.next);
        current.next += 1;
        if (location(child)) {
            if (!duplicate) return null;
            current.install(child);
            continue;
        }
        if (child === null || !isConstant(child)) return null;
        if (!aggregate(child)) current.install(child);
        else {
            if (!reports.admitEvaluation(site, active + stack.count(), true, duplicate ? 48 : 32)) return null;
            stack.append(new Traversal(child, duplicate));
        }
    }
    throw new Error("Missing transferred value");
}
