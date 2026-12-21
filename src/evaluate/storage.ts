import type { Bindings } from "../binding/scopes.js";
import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import { Aggregate, type ConstantValue, Fields, type Location, type RuntimeValue } from "../types/value.js";

export class Layouts {
    private owners: PairIndex;
    private layouts: List<Fields>;
    private nextIdentity: uint32;

    constructor() {
        this.nextIdentity = 0;
        this.owners = new PairIndex();
        this.layouts = createList<Fields>();
    }

    create(this: mut<Layouts>, bindings: Bindings, headers: Headers, type: TypeId,
        site: EvaluationSite, reports: mut<Reports>): Aggregate | null {
        const declaration = headers.types().nominalOwner(type);
        const owner = declaration.index();
        const known = this.owners.lookup(owner, 0);
        let layout: Fields;
        if (known === null) {
            if (!reports.admitEvaluationBytes(site, 32)) return null;
            layout = new Fields(declaration, bindings.hasDecorator(declaration, "ReferenceDecorator"),
                headers.dropHook(declaration), headers.requiresFinish(declaration));
            this.owners.insert(owner, 0, rowCount(this.layouts));
            appendRow(this.layouts, layout);
        } else layout = rowAt(this.layouts, known);
        if (!reports.admitEvaluationBytes(site, 16)) return null;
        // Each new identity is covered by the preceding 16-byte debit.
        const identity = layout.reference ? this.nextIdentity : null;
        if (layout.reference) this.nextIdentity += 1;
        const count = bindings.fieldCount(declaration);
        let value = new Aggregate(type, count, null, layout, identity);
        value.begin();
        for (let index: uint32 = 0; index < count; index += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
            value.append(null);
        }
        return value;
    }
}

class Traversal {
    readonly source: borrow<Aggregate>;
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
        if (this.target === null) throw new Error("Missing copy destination");
        return this.target;
    }

    install(this: mut<Traversal>, value: owned<ConstantValue | Location>): void {
        if (this.target === null) throw new Error("Install during validation");
        if (this.source.fill === null) this.target.append(value);
        else this.target.write(this.source.key(this.next - 1), value, false);
    }
}

function traverse(root: Aggregate, duplicate: boolean, site: EvaluationSite, active: uint32,
    reports: mut<Reports>): Traversal | null {
    const first = Traversal.open(root, duplicate, site, active, reports);
    if (first === null) return null;
    let stack = createList<Traversal>();
    appendRow(stack, first);
    while (rowCount(stack) !== 0) {
        let current = editLast(stack);
        const source = current.source;
        if (current.next === source.stored()) {
            const finished = popRow(stack);
            if (rowCount(stack) === 0) return finished;
            if (duplicate) editLast(stack).install(finished.finish());
            continue;
        }
        if (!reports.admitOperation(site)) return null;
        if (duplicate && !reports.admitEvaluationBytes(site, source.fill === null ? 16 : 32)) return null;
        const index = current.next;
        current.next += 1;
        const slot = source.storedAt(index);
        if (slot === null) return null;
        if (slot === true || slot === false || slot === "Absence"
            || slot.kind === "Number" || slot.kind === "Fin" || slot.kind === "Text") {
            if (duplicate) current.install(slot);
            continue;
        }
        if (slot.kind === "Location") {
            if (!duplicate) return null;
            current.install(slot);
            continue;
        }
        if (slot.kind !== "FixedArray" && slot.kind !== "Nominal") return null;
        const next = Traversal.open(slot, duplicate, site, active + rowCount(stack), reports);
        if (next === null) return null;
        appendRow(stack, next);
    }
    throw new Error("Missing traversal root");
}

export function materializable(value: RuntimeValue, site: EvaluationSite, active: uint32, reports: mut<Reports>): boolean {
    if (value === true || value === false || value === "Absence") return true;
    if (value.kind === "FixedArray" || value.kind === "Nominal") return traverse(value, false, site, active, reports) !== null;
    return value.kind === "Number" || value.kind === "Fin" || value.kind === "Text";
}

export function duplicateValue(value: RuntimeValue, site: EvaluationSite, active: uint32,
    reports: mut<Reports>): ConstantValue | null {
    if (value === true || value === false || value === "Absence"
        || value.kind === "Number" || value.kind === "Fin" || value.kind === "Text") return value;
    if (value.kind !== "FixedArray" && value.kind !== "Nominal") return null;
    const complete = traverse(value, true, site, active, reports);
    return complete === null ? null : complete.finish();
}
