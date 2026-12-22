import type { Bindings } from "../names/scopes.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { move, Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import { Aggregate, Fields, aggregateConstant, composite, constantAggregate, constantValue, direct, isLocation,
    readDirect, type AggregateId, type AggregateTable, type ConstantValue, type RuntimeValue, type Slot } from "../types/value.js";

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
        const owner = declaration.position;
        const known = this.owners.lookup(owner, 0);
        let layout: Fields;
        if (known === null) {
            if (!reports.admitEvaluationBytes(site, 32)) return null;
            layout = new Fields(declaration, bindings.hasReferenceDecorator(declaration),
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
        return move(value);
    }
}

class Traversal {
    readonly source: AggregateId;
    readonly target: AggregateId | null;
    next: uint32;

    private constructor(source: AggregateId, target: AggregateId | null) {
        this.next = 0;
        this.source = source;
        this.target = target;
    }

    static open(working: mut<AggregateTable>, constants: AggregateTable, id: AggregateId, duplicate: boolean,
        site: EvaluationSite, active: uint32, reports: mut<Reports>): Traversal | null {
        if (!reports.admitEvaluation(site, active, duplicate ? 48 : 32)) return null;
        const source: borrow<Aggregate> = id.published ? constants.at(id) : working.at(id);
        if (!source.complete() || (source.fields !== null && !source.fields.materializable)
            || (source.fill === null && source.stored() !== source.count)) return null;
        if (!duplicate) return new Traversal(id, null);
        const copy = new Aggregate(source.type, source.count, source.fill, source.fields, null);
        return new Traversal(id, working.add(move(copy)));
    }

    finish(working: mut<AggregateTable>, constants: mut<AggregateTable>): AggregateId {
        if (this.target !== null) return this.target;
        return constants.add(working.take(this.source));
    }

    finishChild(working: mut<AggregateTable>, constants: AggregateTable, id: AggregateId): void {
        if (this.target === null) working.edit(this.source).publishChild(this.next - 1, id);
        else this.install(working, constants, direct(composite(id)));
    }

    install(working: mut<AggregateTable>, constants: AggregateTable, value: Slot): void {
        if (this.target === null) throw new Error("Missing duplication target");
        const index = this.next - 1;
        const source: borrow<Aggregate> = this.source.published ? constants.at(this.source) : working.at(this.source);
        const position = source.fill === null ? null : source.key(index);
        let target = working.edit(this.target);
        if (position === null) target.append(value);
        else target.write(position, value, false);
    }
}

function traverse(working: mut<AggregateTable>, constants: mut<AggregateTable>, root: AggregateId, duplicate: boolean,
    site: EvaluationSite, active: uint32, reports: mut<Reports>): AggregateId | null {
    const first = Traversal.open(working, constants, root, duplicate, site, active, reports);
    if (first === null) return null;
    let stack = createList<Traversal>();
    appendRow(stack, move(first));
    while (rowCount(stack) !== 0) {
        let current = editLast(stack);
        const id = current.source;
        const source: borrow<Aggregate> = id.published ? constants.at(id) : working.at(id);
        if (current.next === source.stored()) {
            const finished = popRow(stack).finish(working, constants);
            if (rowCount(stack) === 0) return finished;
            editLast(stack).finishChild(working, constants, finished);
            continue;
        }
        if (!reports.admitOperation(site)) return null;
        if (duplicate && !reports.admitEvaluationBytes(site, source.fill === null ? 16 : 32)) return null;
        const index = current.next;
        current.next += 1;
        const slot = source.storedAt(index);
        if (slot === null) return null;
        if (isLocation(slot)) {
            if (!duplicate) return null;
            current.install(working, constants, slot);
            continue;
        }
        const value = constantValue(readDirect(slot));
        if (value === null) return null;
        const child = constantAggregate(value);
        if (child === null) {
            if (duplicate) current.install(working, constants, slot);
            continue;
        }
        if (!duplicate && child.published) continue;
        const next = Traversal.open(working, constants, child, duplicate, site, active + rowCount(stack), reports);
        if (next === null) return null;
        appendRow(stack, move(next));
    }
    throw new Error("Missing traversal root");
}

export function publishValue(working: mut<AggregateTable>, constants: mut<AggregateTable>, value: RuntimeValue,
    site: EvaluationSite, active: uint32, reports: mut<Reports>): ConstantValue | null {
    const input = constantValue(value);
    if (input === null) return null;
    const owner = constantAggregate(input);
    if (owner === null || owner.published) return input;
    const mark = constants.count();
    const result = traverse(working, constants, owner, false, site, active, reports);
    if (result === null) {
        constants.rewind(mark);
        return null;
    }
    return aggregateConstant(result);
}

export function duplicateValue(working: mut<AggregateTable>, constants: mut<AggregateTable>, value: RuntimeValue,
    site: EvaluationSite, active: uint32, reports: mut<Reports>): RuntimeValue | null {
    const input = constantValue(value);
    if (input === null) return null;
    const owner = constantAggregate(input);
    if (owner === null) return value;
    const result = traverse(working, constants, owner, true, site, active, reports);
    return result === null ? null : composite(result);
}
