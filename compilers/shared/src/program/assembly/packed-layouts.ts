import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { ClassLayout } from "../../core/storage/layout.js";
import { arrayBytes, PackedPlacement } from "../../core/storage/packed.js";
import { issueATTR02 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { ClassHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindArray, kindNominal, kindRecord, numeric } from "../../types/domains/domains.js";
import { widthOf } from "../../types/domains/numbers.js";
import { supportsPlain } from "../../types/relations/relations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { attrAlign, attrPacked, type Attributes } from "../rows/attributes.js";
import type { PackedStorage } from "../rows/packed.js";
import type { Program } from "../rows/program.js";

export const byteLimit = new NumericBits(0, 0, 0xffff_ffff, 0xffff_ffff);

function bytes(count: uint32): NumericBits {
    return new NumericBits(0, 0, 0, count);
}

// Verify declarations including generic and unused ones while the headers are available.
export function checkPacking(
    bindings: Bindings,
    tasks: HeaderTasks,
    attributes: Attributes,
    reports: mut<Reports>,
): boolean {
    for (let i: uint32 = 0; i < attributes.count(); i += 1) {
        const request = attributes.at(i);
        if (request.core === null || !request.core.same(attrPacked)) {
            continue;
        }
        const header = tasks.at(request.declaration);
        const site = bindings.syntax().span(request.site.node);
        if (is<ClassHeader>(header) && !header.reference && supportsPlain(tasks.types(), header.type, reports, site)) {
            continue;
        }
        reports.report(
            Finding.hinted(
                issueATTR02,
                site,
                bindings.syntax().span(request.subject.node),
                "Use a Plain value class for packed storage",
            ),
        );
        return false;
    }
    return true;
}

export function hasPacking(attributes: Attributes): boolean {
    for (let i: uint32 = 0; i < attributes.count(); i += 1) {
        const marker = attributes.at(i).core;
        if (marker !== null && marker.same(attrPacked)) {
            return true;
        }
    }
    return false;
}

// The layout of an ordinary nested aggregate is private to the calculation.
export class Extent implements ImplicitlyCopyable {
    readonly size: NumericBits;
    readonly alignment: uint32;
    readonly marked: boolean;
    readonly ordinary: uint32 | null;

    constructor(size: NumericBits, alignment: uint32, marked: boolean, ordinary: uint32 | null) {
        this.size = size;
        this.alignment = alignment;
        this.marked = marked;
        this.ordinary = ordinary;
    }
}

export class PlacementPlanner {
    private readonly program: borrow<Program, program>;
    private readonly bindings: borrow<Bindings, bindings>;
    private byType: PairIndex;
    private extents: List<Extent>;
    private ordinary: List<PackedPlacement>;
    output: mut<PackedStorage, output>;

    constructor(program: Program, bindings: Bindings, output: mut<PackedStorage>) {
        this.program = program;
        this.bindings = bindings;
        this.byType = new PairIndex();
        this.extents = createList<Extent>();
        this.ordinary = createList<PackedPlacement>();
        this.output = output;
    }

    offset(type: TypeId, extent: Extent, position: uint32): NumericBits | null {
        const ordinary = extent.ordinary;
        if (ordinary !== null) {
            return rowAt(this.ordinary, ordinary).field(position).offset;
        }
        const plan = this.output.packed(type);
        return plan === null ? null : plan.field(position).offset;
    }

    private remember(this: mut<PlacementPlanner>, type: TypeId, extent: Extent): Extent {
        this.byType.insert(type.position, 0, rowCount(this.extents));
        appendRow(this.extents, extent);
        return extent;
    }

    private overflow(site: NodeId, reports: mut<Reports>): null {
        reports.report(
            Finding.hinted(
                issueATTR02,
                this.bindings.syntax().span(site),
                null,
                "The field or aggregate stride exceeds the 64-bit address space",
            ),
        );
        return null;
    }

    private array(this: mut<PlacementPlanner>, type: TypeId, site: NodeId, reports: mut<Reports>): Extent | null {
        const count = this.program.types.size(this.program.types.extent(type));
        if (count === null) {
            return null;
        }
        const element = this.program.types.argument(type, 0);
        const part = this.plan(element, site, reports);
        if (part === null) {
            return null;
        }
        const size = arrayBytes(part.size, bytes(count), byteLimit);
        if (size === null) {
            return this.overflow(site, reports);
        }
        return this.remember(type, new Extent(size, part.alignment, part.marked, null));
    }

    private cap(type: TypeId, align: boolean): uint32 | null {
        const layout = this.program.classLayout(type);
        if (layout === null) {
            return null;
        }
        const marker = this.program.attributes.find(layout.origin, align ? attrAlign : attrPacked);
        return marker === null ? null : this.program.attributes.alignment(marker);
    }

    private aggregate(this: mut<PlacementPlanner>, type: TypeId, site: NodeId, reports: mut<Reports>): Extent | null {
        const fields = this.program.fieldsOf(type);
        if (fields === null) {
            return null;
        }
        if (!reports.admitWork(chargePublication, fields.count, this.bindings.syntax().span(site))) {
            return null;
        }
        const cap = this.cap(type, false);
        const outer = this.cap(type, true);
        let plan = new PackedPlacement(type, cap ?? 0x8000_0000, outer ?? 1, byteLimit);
        let marked = cap !== null;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = this.program.field(this.program.at(fields, i));
            const target = field.type;
            const origin = field.origin;
            const child = origin === null ? site : origin.node;
            const part = this.plan(target, child, reports);
            if (part === null) {
                return null;
            }
            if (!plan.place(i, part.size, part.alignment)) {
                return this.overflow(child, reports);
            }
            if (part.marked) {
                marked = true;
            }
        }
        const size = plan.size();
        if (size === null) {
            return this.overflow(site, reports);
        }
        const extent = new Extent(size, plan.alignment(), marked, cap === null ? rowCount(this.ordinary) : null);
        if (cap === null) {
            appendRow(this.ordinary, move(plan));
        } else {
            this.output.add(move(plan));
        }
        return this.remember(type, extent);
    }

    plan(this: mut<PlacementPlanner>, type: TypeId, site: NodeId, reports: mut<Reports>): Extent | null {
        const prior = this.byType.lookup(type.position, 0);
        if (prior !== null) {
            return rowAt(this.extents, prior);
        }
        if (this.program.types.at(type).open) {
            return null;
        }
        const kind = this.program.types.kind(type);
        const domain = numeric(kind);
        if (domain !== null) {
            const width = widthOf(domain) / 8;
            return this.remember(type, new Extent(bytes(width), width, false, null));
        }
        if (kind.same(kindArray)) {
            return this.array(type, site, reports);
        }
        if (!kind.same(kindRecord) && !kind.same(kindNominal)) {
            return null;
        }
        if (
            kind.same(kindNominal) &&
            !this.program.types.bounds.plainBound(this.program.types.nominalOwner(type), null)
        ) {
            return null;
        }
        return this.aggregate(type, site, reports);
    }

    publish(this: mut<PlacementPlanner>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.program.rows.classes.count(); i += 1) {
            const layout: borrow<ClassLayout> = this.program.rows.classes.at(new Id<ClassLayout>(i));
            const type = layout.type;
            const site = layout.origin.node;
            if (this.program.types.at(type).open || this.cap(type, false) === null) {
                continue;
            }
            if (this.plan(type, site, reports) !== null) {
                continue;
            }
            if (!reports.stopped() && !reports.hasErrors()) {
                reports.report(
                    Finding.hinted(
                        issueATTR02,
                        this.bindings.syntax().span(site),
                        null,
                        "Cannot establish the storage of every field of this packed class",
                    ),
                );
            }
            return false;
        }
        return true;
    }
}
