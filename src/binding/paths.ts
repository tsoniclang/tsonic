import { InputIssue, type Problems } from "../model/admission.js";
import { standardModule, type StandardModule } from "../model/core.js";
import { ModuleId } from "../model/ids.js";
import { orderedPositions } from "../model/order.js";
import type { UnitSource } from "../model/project.js";
import type { int32, mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { compareText } from "../platform/text.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import { TextPieces } from "../platform/unicode.js";
import type { AdmittedProject } from "../project/input.js";
import { lookupModule } from "./modules.js";

function relative(text: string): boolean {
    return text === "." || text === ".." || text.startsWith("./") || text.startsWith("../");
}

function validPackagePath(text: string): boolean {
    return text.length > 0 && !relative(text) && !text.startsWith("/") && !text.includes("\\") && !text.includes("\0");
}

function directories(parts: mut<List<string>>, text: string, end: uint32): boolean {
    let start: uint32 = 0;
    while (start < end) {
        const separator = text.indexOf("/", start);
        if (separator < start || separator >= end) throw new Error("Invalid directory range");
        const part = text.slice(start, separator);
        if (part === "") return false;
        if (part === "..") {
            if (parts.count() === 0) return false;
            parts.pop();
        } else if (part !== ".") parts.append(part);
        start = separator + 1;
    }
    return true;
}

export function sourcePath(importer: string, text: string): string | null {
    if (!relative(text) || !text.endsWith(".js") || text.includes("\\") || text.includes("\0")) return null;
    const path = new List<string>();
    const basename = text.lastIndexOf("/") + 1;
    if (!directories(path, importer, importer.lastIndexOf("/") + 1)
        || !directories(path, text, basename)) return null;
    const name = text.slice(basename, text.length - 3);
    if (name === "") return null;
    const output = new TextPieces();
    for (let index: uint32 = 0; index < path.count(); index += 1) {
        output.append(path.at(index));
        output.append("/");
    }
    output.append(name);
    output.append(".ts");
    return output.finish();
}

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

export type Destination = ModuleId | "LINK01" | "LINK02";

class Directory {
    private readonly rows: List<Address>;
    private readonly order: Uint32Vector;

    constructor(rows: List<Address>) {
        this.rows = rows;
        this.order = orderedPositions(rows.count(), (left, right) => {
            const first = rows.at(left);
            const second = rows.at(right);
            const order = first.compare(second.owner, second.name);
            if (order !== 0) return order;
            if (first.destination.index() === second.destination.index()) return 0;
            return first.destination.index() < second.destination.index() ? -1 : 1;
        });
    }

    at(position: uint32): Address { return this.rows.at(this.order.at(position)); }

    find(owner: string, path: string): Destination {
        let low: uint32 = 0;
        let high = this.rows.count();
        while (low < high) {
            const width = high - low;
            const mid = low + (width - width % 2) / 2;
            if (this.at(mid).compare(owner, path) < 0) low = mid + 1;
            else high = mid;
        }
        if (low === this.rows.count() || this.at(low).compare(owner, path) !== 0) return "LINK01";
        if (low + 1 < this.rows.count() && this.at(low + 1).compare(owner, path) === 0) return "LINK02";
        return this.at(low).destination;
    }
}

export class ModulePaths {
    private readonly packages: Directory;
    private readonly sources: Directory;

    private constructor(packages: Directory, sources: Directory) {
        this.packages = packages;
        this.sources = sources;
    }

    static create(input: AdmittedProject, issues: mut<Problems>): ModulePaths | null {
        if (issues.stopped()) return null;
        const routes = new List<Address>();
        for (let position: uint32 = 0; position < input.mappingCount(); position += 1) {
            const mapping = input.mapping(position);
            const key = mapping.destination();
            const destination = lookupModule(input, key);
            if (standardModule(mapping.specifier()) !== null || destination === null || !packageExists(input, mapping.packageInstance())
                || !validPackagePath(mapping.specifier())) return issues.invalid(InputIssue.mapping(key));
            routes.append(new Address(mapping.packageInstance(), mapping.specifier(), destination));
        }
        const packages = new Directory(routes);
        for (let position: uint32 = 1; position < routes.count(); position += 1) {
            const previous = packages.at(position - 1);
            const next = packages.at(position);
            if (next.destination.index() === previous.destination.index()
                && next.compare(previous.owner, previous.name) === 0) {
                return issues.invalid(InputIssue.mapping(input.keyAt(next.destination.index())));
            }
        }
        const modules = new List<Address>();
        for (let position: uint32 = 0; position < input.count(); position += 1) {
            const id = new ModuleId(position);
            const unit = input.unit(id);
            modules.append(new Address(unit.key().packageInstance(), unit.logicalPath(), id));
        }
        return new ModulePaths(packages, new Directory(modules));
    }

    resolve(unit: UnitSource, text: string): Destination | StandardModule {
        const standard = standardModule(text);
        if (standard !== null) return standard;
        const owner = unit.key().packageInstance();
        if (relative(text)) {
            const path = sourcePath(unit.logicalPath(), text);
            return path === null ? "LINK01" : this.sources.find(owner, path);
        }
        return validPackagePath(text) ? this.packages.find(owner, text) : "LINK01";
    }
}
