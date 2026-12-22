import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { BodyRows } from "../core/body.js";
import { ArrayBuild } from "../core/build.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/constant.js";
import type { Origin } from "../core/origin.js";
import { Bound, Test } from "../core/compute.js";
import type { OperationRow } from "../core/operation.js";
import { issueCALL02, issueINDEX01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList } from "../platform/list.js";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation.js";
import { partition } from "../types/patterns.js";
import type { TypeRow } from "../types/type-rows.js";
import type { Relocation } from "./relocate.js";

export class Locations implements ImplicitlyCopyable {
    readonly primary: Span;
    readonly related: Span;

    constructor(primary: Span, related: Span) {
        this.primary = primary;
        this.related = related;
    }
}

export interface Sites {
    index(origin: Origin): Locations;
    array(origin: Origin): Span;
}

export class Dimensions {
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly sites: borrow<Sites, sites>;
    readonly site: Span;

    constructor(constants: Arena<Constant>, sites: Sites, site: Span) {
        this.constants = constants;
        this.sites = sites;
        this.site = site;
    }

    private size(types: Types, map: Relocation, id: Id<Constant>): uint32 {
        const row = this.constants.at(id);
        if (is<ScalarConstant>(row)) return row.value.bits.low;
        if (!is<StaticConstant>(row)) throw new Error("Expected a numeric bound");
        const size = types.size(map.type(row.term));
        if (size === null) throw new Error("Open dimension");
        return size;
    }

    bound(types: Types, map: Relocation, op: Bound, origin: Origin, reports: mut<Reports>): boolean {
        const index = op.index;
        const length = op.length;
        if (!is<Id<Constant>>(index) || !is<Id<Constant>>(length)) return true;
        const known = this.size(types, map, index);
        const size = this.size(types, map, length);
        if (known < size) return true;
        const sites = this.sites.index(origin);
        reports.report(Finding.difference(issueINDEX01, sites.primary, sites.related, size, known));
        return false;
    }

    array(types: Types, map: Relocation, op: ArrayBuild, origin: Origin, reports: mut<Reports>): boolean {
        if (!types.open(op.type)) return true;
        const size = types.size(types.extent(map.type(op.type)));
        if (size === null) throw new Error("Open array length");
        if (size === op.elements.count) return true;
        const site = this.sites.array(origin);
        reports.report(Finding.difference(issueCALL02, site, null, size, op.elements.count));
        return false;
    }
}

// The open partition says what could match. Only the applied pattern decides what does match.
export function checks(types: mut<Types>, rows: BodyRows, map: mut<Relocation>, dimensions: Dimensions,
    reports: mut<Reports>): boolean {
    const first = reports.findingCount();
    const site = dimensions.site;
    let valid = true;
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        if (reports.stopped()) return false;
        const row = rows.operations.at(new Id<OperationRow>(i));
        const op = row.operation;
        if (is<Bound>(op) && !dimensions.bound(types, map, op, row.origin, reports)) valid = false;
        if (is<ArrayBuild>(op) && !dimensions.array(types, map, op, row.origin, reports)) valid = false;
        if (!is<Test>(op)) continue;
        const source = map.type(rows.places.at(op.place).type);
        let arms = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < op.arms.count; j += 1) arms.append(map.type(rows.pool.at(op.arms, j)));
        const pattern = arms.count() === 1 ? arms.at(0) : types.union(arms, reports, site);
        if (pattern === null) return false;
        const split = partition(types, source, pattern, reports, site);
        if (split === null) return false;
        map.matches.insert(op.result.position, 0, split.matched.position);
    }
    if (!valid && !reports.stopped()) {
        let requests = createList<Span>();
        appendRow(requests, site);
        reports.attachRequests(first, move(requests));
    }
    return valid;
}
