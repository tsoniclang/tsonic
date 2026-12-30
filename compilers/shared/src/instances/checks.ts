import { atomicInteger } from "../types/builtins/orders.js";
import { Atomic, FetchAdd, ListAction, MachineTarget, listPop, SliceAction } from "../core/operations/machine.js";
import { invalidOrder } from "./orders.js";
import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import type { BodyRows } from "../core/bodies/body.js";
import { ArrayBuild, ClosureBuild } from "../core/operations/build.js";
import { Call } from "../core/operations/call.js";
import { type Constant } from "../core/storage/constant.js";
import { type ExternalId, ExternalKey } from "../core/storage/key.js";
import type { Origin } from "../core/storage/origin.js";
import { Arithmetic, Bound, Convert, OpenCompute, Test, Unary } from "../core/operations/compute.js";
import type { OperationRow } from "../core/operations/operation.js";
import { Split } from "../core/operations/split.js";
import { Copy, Write } from "../core/operations/transfer.js";
import {
    issueRESOURCE01,
    issueCALL02,
    issueCALL03,
    issueINDEX01,
    issueCONST03,
    issueNUM04,
    issueUNSAFE03,
} from "../diagnostics/codes.js";
import { Advice } from "../diagnostics/detail.js";
import { IntegerOverflow } from "../types/domains/arithmetic.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList } from "../platform/list.js";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { kindList } from "../types/domains/domains.js";
import type { Types } from "../types/formation/formation.js";
import type { NumericBits } from "../platform/bits.js";
import { allowed } from "../types/relations/keys.js";
import { builtPop } from "../types/builtins/operations.js";
import { partition } from "../types/relations/patterns.js";
import type { Partition, TypeId, TypeRow } from "../types/rows/type-rows.js";
import { closed, type InvalidShift, length, Numbers } from "./numbers.js";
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
    operation(origin: Origin): Span;
    shift(origin: Origin): Locations;
    index(row: Bound, origin: Origin): Locations;
    // The place of a split or an end of a slice, by its position among the inputs, and the whole call.
    part(origin: Origin, input: uint32): Locations;
    typeArgument(origin: Origin, input: uint32): Locations;
    array(origin: Origin): Span;
    // The type has no member with the name that is called here.
    lacking(origin: Origin): Finding;
    // Reports an operation that cannot be used with the types that it has now.
    refused(target: ExternalId, origin: Origin, reports: mut<Reports>): boolean;
    excludes(target: ExternalId, input: uint32): boolean;
    input(origin: Origin, target: ExternalId, position: uint32): Locations;
}

export class Dimensions {
    readonly constants: borrow<Arena<Constant>, constants>;
    private readonly sites: borrow<Sites, sites>;
    readonly site: Span;

    constructor(constants: Arena<Constant>, sites: Sites, site: Span) {
        this.constants = constants;
        this.sites = sites;
        this.site = site;
    }

    overflow(issue: IntegerOverflow, origin: Origin, reports: mut<Reports>): void {
        const advice = new Advice(
            issueCONST03,
            issue.domain.name(),
            null,
            "The integer result does not fit the selected type.",
        );
        reports.report(Finding.advised(advice, this.sites.operation(origin), this.site));
    }

    shift(count: InvalidShift, origin: Origin, reports: mut<Reports>): void {
        const sites = this.sites.shift(origin);
        reports.report(Finding.difference(issueNUM04, sites.primary, sites.related, count.width - 1, count.count));
    }

    bound(index: uint32, size: uint32, row: Bound, origin: Origin, reports: mut<Reports>): void {
        const sites = this.sites.index(row, origin);
        reports.report(Finding.difference(issueINDEX01, sites.primary, sites.related, size, index));
    }

    // Whether the place of a split or an end of a slice is right or not known.
    part(at: NumericBits | null, size: uint32 | null, origin: Origin, input: uint32, reports: mut<Reports>): boolean {
        if (at === null || size === null || at.word3 <= size) {
            return true;
        }
        const sites = this.sites.part(origin, input);
        reports.report(Finding.difference(issueINDEX01, sites.primary, sites.related, size, at.word3));
        return false;
    }

    // An open type did not say whether it has the operation.
    private integerWord(types: Types, word: TypeId, origin: Origin, reports: mut<Reports>): boolean {
        if (atomicInteger(types.kind(types.argument(word, 0)))) {
            return true;
        }
        const sites = this.sites.typeArgument(origin, 0);
        reports.report(
            Finding.hinted(issueRESOURCE01, sites.primary, sites.related, "fetchAdd requires an integer word."),
        );
        return false;
    }

    // An operation that these types do not allow, or a number that its contract excludes.
    called(types: Types, map: Relocation, numbers: Numbers, row: OperationRow, reports: mut<Reports>): boolean {
        const op = row.operation;
        if (!is<Call>(op)) {
            return true;
        }
        const called = op.target;
        if (is<MachineTarget>(called)) {
            const operation = called.operation;
            if (is<Atomic>(operation)) {
                const bad = invalidOrder(types, map, operation);
                if (bad !== null) {
                    const sites = this.sites.typeArgument(row.origin, bad.input);
                    reports.report(
                        Finding.difference(issueCALL03, sites.primary, sites.related, bad.expected, bad.actual),
                    );
                    return false;
                }
                return (
                    !is<FetchAdd>(operation.action) ||
                    this.integerWord(types, map.type(called.type), row.origin, reports)
                );
            }
            if (
                is<ListAction>(operation) &&
                listPop.same(operation.action) &&
                types.open(called.type) &&
                !allowed(types, builtPop, map.type(called.type))
            ) {
                reports.report(this.sites.lacking(row.origin));
                return false;
            }
            if (!is<SliceAction>(operation)) {
                return true;
            }
            // Input zero is the receiver. The other inputs are the ends of the slice.
            const size = numbers.extent(types, map, op);
            for (let i: uint32 = 1; i < op.inputs.count; i += 1) {
                if (!this.part(numbers.input(types, map, op, i), size, row.origin, i - 1, reports)) {
                    return false;
                }
            }
            return true;
        }
        if (!is<Id<ExternalKey>>(called)) {
            return true;
        }
        const target = map.external(called);
        if (this.sites.refused(target, row.origin, reports)) {
            return false;
        }
        let valid = true;
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            if (!this.sites.excludes(target, i) || !numbers.least(types, map, op, i)) {
                continue;
            }
            const sites = this.sites.input(row.origin, target, i);
            reports.report(Finding.plain(issueUNSAFE03, sites.primary, sites.related));
            valid = false;
        }
        return valid;
    }

    array(types: Types, map: Relocation, op: ArrayBuild, origin: Origin, reports: mut<Reports>): boolean {
        if (!types.open(op.type) || types.kind(op.type).same(kindList)) {
            return true;
        }
        const size = types.size(types.extent(map.type(op.type)));
        if (size === null) {
            throw new Error("Open array length");
        }
        if (size === op.elements.count) {
            return true;
        }
        const site = this.sites.array(origin);
        reports.report(Finding.difference(issueCALL02, site, null, size, op.elements.count));
        return false;
    }
}

// Which members of a closed type belong to the arms of a test. Null if the work is refused.
export function divide(
    types: mut<Types>,
    source: TypeId,
    arms: IdList<TypeRow>,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    const pattern = arms.count() === 1 ? arms.at(0) : types.union(arms, reports, site);
    return pattern === null ? null : partition(types, source, pattern, reports, site);
}

// The open partition says what could match. Only the applied pattern decides what does match.
export function checks(
    types: mut<Types>,
    rows: BodyRows,
    map: mut<Relocation>,
    dimensions: Dimensions,
    reports: mut<Reports>,
): boolean {
    const first = reports.findingCount();
    const site = dimensions.site;
    let valid = true;
    let numbers = new Numbers(dimensions.constants, rows);
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        if (reports.stopped()) {
            return false;
        }
        const row = rows.operations.at(new Id<OperationRow>(i));
        const written = row.operation;
        const op = is<OpenCompute>(written) ? closed(types, map, written) : written;
        if (is<Arithmetic>(op)) {
            const issue = numbers.pair(types, map, op, i);
            if (is<IntegerOverflow>(issue)) {
                dimensions.overflow(issue, row.origin, reports);
                valid = false;
            } else if (issue !== null) {
                dimensions.shift(issue, row.origin, reports);
                valid = false;
            }
        } else if (is<Unary | Convert>(op)) {
            const overflow = numbers.single(types, map, op, i);
            if (overflow !== null) {
                dimensions.overflow(overflow, row.origin, reports);
                valid = false;
            }
        } else if (is<Copy | Write>(op)) {
            numbers.transferred(types, map, op);
        } else if (is<Call>(op)) {
            numbers.called(map, op);
        } else if (is<ClosureBuild>(op)) {
            numbers.enclosed(types, map, op);
        } else if (is<Bound>(op)) {
            const index = numbers.value(types, map, op.index);
            const size = numbers.value(types, map, op.length);
            if (index === null || size === null) {
                continue;
            }
            if (op.comparison.permits(index.word3, size.word3)) {
                map.prove(i);
            } else {
                dimensions.bound(index.word3, size.word3, op, row.origin, reports);
                valid = false;
            }
        } else if (is<Split>(op)) {
            const size = length(types, map.type(rows.slots.at(op.source).type));
            const at = numbers.value(types, map, op.at);
            if (!dimensions.part(at, size, row.origin, 0, reports)) {
                valid = false;
            } else if (size !== null && at !== null) {
                map.prove(i);
            }
        }
        if (is<ArrayBuild>(op) && !dimensions.array(types, map, op, row.origin, reports)) {
            valid = false;
        }
        if (!dimensions.called(types, map, numbers, row, reports)) {
            valid = false;
        }
        // The closed members are asked for a shape later.
        if (!is<Test>(op)) {
            continue;
        }
        if (op.shape !== null) {
            continue;
        }
        let arms = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < op.arms.count; j += 1) {
            arms.append(map.type(rows.pool.at(op.arms, j)));
        }
        const split = divide(types, map.type(rows.places.at(op.place).type), arms, reports, site);
        if (split === null) {
            return false;
        }
        map.matches.insert(op.result.position, 0, split.matched.position);
    }
    if (!valid && !reports.stopped()) {
        let requests = createList<Span>();
        appendRow(requests, site);
        reports.attachRequests(first, move(requests));
    }
    return valid;
}
