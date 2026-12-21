import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { Aggregate, aggregate, type ConstantValue, constantValue, Fields, type Location, type RuntimeValue, storedLocation } from "../types/value.js";

export class Layouts {
    private owners: PairIndex;
    private layouts: List<Fields>;

    constructor() {
        this.owners = new PairIndex();
        this.layouts = createList<Fields>();
    }

    create(this: mut<Layouts>, syntax: Syntax, headers: Headers, type: TypeId, site: EvaluationSite,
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
            this.owners.insert(owner, 0, rowCount(this.layouts));
            appendRow(this.layouts, layout);
        } else layout = rowAt(this.layouts, known);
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
    next: uint32;

    constructor(source: Aggregate, duplicate: boolean) {
        this.next = 0;
        this.source = source;
        this.target = duplicate ? new Aggregate(source.type, source.count, source.fill, source.fields) : null;
    }

    install(this: mut<Traversal>, value: ConstantValue | Location): void {
        if (this.target === null) return;
        if (this.source.fill === null) this.target.append(value);
        else this.target.write(this.source.key(this.next - 1), value, false);
    }
}

export function transfer(value: RuntimeValue, duplicate: boolean, site: EvaluationSite, active: uint32,
    reports: mut<Reports>): ConstantValue | null {
    const root = aggregate(value);
    if (root === null) return constantValue(value);
    if (!reports.admitEvaluation(site, active, true, duplicate ? 48 : 32)) return null;
    let stack = createList<Traversal>();
    appendRow(stack, new Traversal(root, duplicate));
    while (rowCount(stack) !== 0) {
        let current = editLast(stack);
        const source = current.source;
        if (!source.complete() || source.fields !== null && !source.fields.materializable || (source.fill === null && source.stored() !== source.count)) return null;
        if (current.next === source.stored()) {
            const completed = popRow(stack);
            const finished = completed.target ?? completed.source;
            if (rowCount(stack) === 0) return finished;
            editLast(stack).install(finished);
            continue;
        }
        if (!reports.admitOperation(site)) return null;
        if (duplicate && !reports.admitEvaluationBytes(site, source.fill === null ? 16 : 32)) return null;
        const slot = source.storedAt(current.next);
        current.next += 1;
        const binding = storedLocation(slot);
        if (binding !== null) {
            if (!duplicate) return null;
            current.install(binding);
            continue;
        }
        const child = constantValue(slot);
        if (child === null) return null;
        const nested = aggregate(child);
        if (nested === null) current.install(child);
        else {
            if (!reports.admitEvaluation(site, active + rowCount(stack), true, duplicate ? 48 : 32)) return null;
            appendRow(stack, new Traversal(nested, duplicate));
        }
    }
    throw new Error("Missing transferred value");
}
