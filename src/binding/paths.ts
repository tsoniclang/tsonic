import { Id } from "../base/id.js";
import { issueLINK01, issueLINK02 } from "../diagnostics/codes.js";
import { InputIssue } from "../diagnostics/input.js";
import { type Problems } from "../diagnostics/admission.js";
import { standardModule } from "../model/core.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import type { ModuleId, ModuleKey, UnitSource } from "../source/project.js";
import { OrderedPositions } from "../base/order.js";
import { move, type borrow, type int32, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { compareText } from "../platform/text.js";
import type { AdmittedProject } from "../source/catalog.js";
import { lookupModule } from "./modules.js";
import { relative, sourcePath, validPackagePath } from "./relative.js";

function packageExists(input: AdmittedProject, key: string): boolean {
    let first: uint32 = 0;
    let end = input.count();
    while (first < end) {
        const width = end - first;
        const middle = first + (width - width % 2) / 2;
        const order = compareText(input.keyAt(middle).packageInstance(), key);
        if (order === 0) return true;
        if (order < 0) first = middle + 1;
        else end = middle;
    }
    return false;
}

class Address {
    readonly owner: string;
    readonly name: string;
    readonly destination: ModuleId;

    constructor(owner: string, name: string, destination: ModuleId) {
        this.owner = owner;
        this.name = name;
        this.destination = destination;
    }

    compare(owner: string, name: string): int32 {
        const order = compareText(this.owner, owner);
        return order === 0 ? compareText(this.name, name) : order;
    }
}

class Directory {
    private readonly rows: List<Address>;
    private readonly order: OrderedPositions;

    constructor(rows: owned<List<Address>>) {
        this.order = new OrderedPositions(rowCount(rows), (left, right) => {
            const first = rowAt(rows, left);
            const second = rowAt(rows, right);
            const order = first.compare(second.owner, second.name);
            if (order !== 0) return order;
            if (first.destination.position === second.destination.position) return 0;
            return first.destination.position < second.destination.position ? -1 : 1;
        });
        this.rows = move(rows);
    }

    count(): uint32 { return rowCount(this.rows); }

    at(position: owned<uint32>): borrow<Address> { return rowAt(this.rows, this.order.at(position)); }

    find(owner: string, path: string, text: string, site: Span, reports: mut<Reports>): ModuleId | null {
        let low: uint32 = 0;
        let high = rowCount(this.rows);
        while (low < high) {
            const width = high - low;
            const mid = low + (width - width % 2) / 2;
            if (this.at(mid).compare(owner, path) < 0) low = mid + 1;
            else high = mid;
        }
        if (low === rowCount(this.rows) || this.at(low).compare(owner, path) !== 0) {
            reports.report(Finding.named(issueLINK01, site, text, null));
            return null;
        }
        if (low + 1 < rowCount(this.rows) && this.at(low + 1).compare(owner, path) === 0) {
            reports.report(Finding.named(issueLINK02, site, text, null));
            return null;
        }
        return this.at(low).destination;
    }
}

export class ModulePaths {
    private readonly packages: Directory;
    private readonly sources: Directory;

    private constructor(packages: owned<Directory>, sources: owned<Directory>) {
        this.packages = move(packages);
        this.sources = move(sources);
    }

    static create(input: AdmittedProject, issues: mut<Problems>): ModulePaths | null {
        if (issues.stopped()) return null;
        let routes = createList<Address>();
        for (let position: uint32 = 0; position < input.mappingCount(); position += 1) {
            const mapping = input.mapping(position);
            const key = mapping.destination;
            const destination = lookupModule(input, key);
            if (standardModule(mapping.specifier) !== null || destination === null || !packageExists(input, mapping.owner)
                || !validPackagePath(mapping.specifier)) return issues.invalid(InputIssue.mapping(key));
            appendRow(routes, new Address(mapping.owner, mapping.specifier, destination));
        }
        const packages = new Directory(move(routes));
        for (let position: uint32 = 1; position < packages.count(); position += 1) {
            const previous = packages.at(position - 1);
            const next = packages.at(position);
            if (next.destination.position === previous.destination.position
                && next.compare(previous.owner, previous.name) === 0) {
                return issues.invalid(InputIssue.mapping(input.keyAt(next.destination.position)));
            }
        }
        let modules = createList<Address>();
        for (let position: uint32 = 0; position < input.count(); position += 1) {
            const id = new Id<ModuleKey>(position);
            const unit = input.unit(id);
            appendRow(modules, new Address(unit.key().packageInstance(), unit.logicalPath(), id));
        }
        return new ModulePaths(move(packages), new Directory(move(modules)));
    }

    resolveSource(unit: UnitSource, text: string, site: Span, reports: mut<Reports>): ModuleId | null {
        const owner = unit.key().packageInstance();
        if (relative(text)) {
            const path = sourcePath(unit.logicalPath(), text);
            if (path !== null) return this.sources.find(owner, path, text, site, reports);
        } else if (validPackagePath(text)) return this.packages.find(owner, text, text, site, reports);
        reports.report(Finding.named(issueLINK01, site, text, null));
        return null;
    }
}
