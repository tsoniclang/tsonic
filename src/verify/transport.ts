import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { BodyRows } from "../core/body.js";
import { ClosureBuild } from "../core/build.js";
import type { ConstantId } from "../core/constant.js";
import { type BodyId, InstanceKey } from "../core/key.js";
import type { Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { TypeId } from "../types/type-rows.js";
import type { Course } from "./course.js";
import { declaration, type Threads } from "./threads.js";
import type { Records } from "./records.js";
import type { Suppliers } from "./suppliers.js";

// Whether a value can go to another thread. What depends on other bodies becomes a need, which is answered at the end.
export class Transport {
    private readonly course: borrow<Course, course>;
    private readonly records: borrow<Records, records>;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    private threads: mut<Threads, threads>;
    // Each site needs something from a type only once.
    private needs: PairIndex;
    // Zero if nobody has asked about the slot, one if the answer is no, two if its type says it, three if it is a function
    // that is known.
    private answers: Uint32Vector;

    constructor(course: Course, records: Records, suppliers: Suppliers, threads: mut<Threads>) {
        this.course = course;
        this.records = records;
        this.suppliers = suppliers;
        this.threads = threads;
        this.needs = new PairIndex();
        this.answers = new Uint32Vector(course.body.rows.slots.count());
        for (let slot: uint32 = 0; slot < course.body.rows.slots.count(); slot += 1) this.answers.append(0);
    }

    private rely(this: mut<Transport>, type: TypeId, site: Span): void {
        if (this.needs.insert(type.position, site.start(), 0) !== null) return;
        const methods = this.course.evidence.reliances(type);
        for (let position: uint32 = 0; position < methods.count(); position += 1) this.threads.need(site, methods.at(position));
    }

    type(this: mut<Transport>, type: TypeId, site: Span): boolean {
        if (!this.course.evidence.sendable(type)) return false;
        this.rely(type, site);
        return true;
    }

    // A loan never goes to another thread, except with the temporary that it refers to, which is asked for by itself. Any other
    // one that is left here came inside of an owned input.
    slot(this: mut<Transport>, slot: SlotId, site: Span): boolean {
        const known = this.answers.at(slot.position);
        if (known === 1) return false;
        if (known === 3) return true;
        const row: Slot = this.course.body.rows.slots.at(slot);
        if (row.content.owned() && this.type(row.type, site)) {
            this.answers.replace(slot.position, 2);
            return true;
        }
        const framed = !row.content.owned() && this.suppliers.temporary(slot) !== null;
        const allowed = framed || this.closure(slot);
        this.answers.replace(slot.position, allowed ? 3 : 1);
        return allowed;
    }

    // A function can go if it is known, if it owns what it uses, and if that can go too.
    private closure(this: mut<Transport>, start: SlotId): boolean {
        const site = declaration(this.records, start);
        let bodies = createList<BodyId>();
        let types = new IdList<Slot>();
        let seen = new PairIndex();
        let pending = createList<Taken>();
        appendRow<Taken>(pending, start);
        while (rowCount(pending) !== 0) {
            const value = popRow(pending);
            if (!is<Id<Slot>>(value)) {
                if (!this.constant(value, bodies)) return false;
                continue;
            }
            if (seen.insert(value.position, 0, 0) !== null) continue;
            const row: Slot = this.course.body.rows.slots.at(value);
            if (!row.content.owned()) return false;
            if (this.course.evidence.sendable(row.type)) {
                types.append(value);
                continue;
            }
            const source = this.suppliers.of(value);
            if (source === null) return false;
            if (is<ClosureBuild>(source)) {
                appendRow<BodyId>(bodies, source.body);
                this.captures(source, pending);
            } else if (!this.constant(source, bodies)) return false;
        }
        for (let position: uint32 = 0; position < rowCount(bodies); position += 1) this.threads.need(site, rowAt(bodies, position));
        for (let position: uint32 = 0; position < types.count(); position += 1) {
            const type = this.course.body.rows.slots.at(types.at(position)).type;
            this.rely(type, site);
        }
        return true;
    }

    private constant(constant: ConstantId, bodies: mut<List<BodyId>>): boolean {
        const target = this.course.evidence.supplied(constant);
        if (target === null) return true;
        if (!is<Id<InstanceKey>>(target)) return this.course.evidence.independent(target);
        appendRow<BodyId>(bodies, target);
        return true;
    }

    private captures(source: ClosureBuild, pending: mut<List<Taken>>): void {
        const rows: borrow<BodyRows> = this.course.body.rows;
        for (let position: uint32 = 0; position < source.captures.count; position += 1) {
            appendRow<Taken>(pending, rows.captures.at(rows.pool.at(source.captures, position)).value);
        }
    }
}
