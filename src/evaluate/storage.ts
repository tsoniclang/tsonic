import type { Bindings } from "../binding/scopes.js";
import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { Aggregate, aggregate, type ConstantValue, constantValue, Fields, type Location, type RuntimeValue, storedLocation } from "../types/value.js";

export class Layouts {
    private owners: PairIndex;
    private layouts: List<Fields>;
    private nextIdentity: uint32;

    constructor() {
        this.nextIdentity = 0;
        this.owners = new PairIndex();
        this.layouts = createList<Fields>();
    }

    create(this: mut<Layouts>, syntax: Syntax, bindings: Bindings, headers: Headers, type: TypeId,
        site: EvaluationSite, reports: mut<Reports>): Aggregate | null {
        const declaration = headers.types().nominalOwner(type);
        const owner = declaration.index();
        const known = this.owners.lookup(owner, 0);
        let layout: Fields;
        if (known === null) {
            if (!reports.admitEvaluationBytes(site, 32)) return null;
            layout = new Fields(bindings.hasDecorator(declaration, "ReferenceDecorator"),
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
        // Each new identity is covered by the preceding 16-byte debit.
        const identity = layout.reference ? this.nextIdentity : null;
        if (layout.reference) this.nextIdentity += 1;
        let value = new Aggregate(type, layout.count(), null, layout, identity);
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
    private target: Aggregate | null;
    next: uint32;

    private constructor(source: Aggregate, duplicate: boolean) {
        this.next = 0;
        this.source = source;
        this.target = duplicate ? new Aggregate(source.type, source.count, source.fill, source.fields, null) : null;
    }

    static open(source: Aggregate, duplicate: boolean, site: EvaluationSite, active: uint32,
        reports: mut<Reports>): Traversal | null {
        if (!reports.admitEvaluation(site, active, true, duplicate ? 48 : 32)) return null;
        if (!source.complete() || (source.fields !== null && !source.fields.materializable)
            || (source.fill === null && source.stored() !== source.count)) return null;
        return new Traversal(source, duplicate);
    }

    finish(this: owned<Traversal>): Aggregate {
        return this.target ?? this.source;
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
    const first = Traversal.open(root, duplicate, site, active, reports);
    if (first === null) return null;
    let stack = createList<Traversal>();
    appendRow(stack, first);
    while (rowCount(stack) !== 0) {
        let current = editLast(stack);
        const source = current.source;
        if (current.next === source.stored()) {
            const finished = popRow(stack).finish();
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
            const next = Traversal.open(nested, duplicate, site, active + rowCount(stack), reports);
            if (next === null) return null;
            appendRow(stack, next);
        }
    }
    throw new Error("Missing transferred value");
}
