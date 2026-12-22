import { chargeResolution } from "../model/charges.js";
import { standardModule, type StandardModule } from "../model/core.js";
import { ModuleId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, replaceRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { AdmittedProject } from "../project/input.js";
import { parseModule } from "../syntax/declarations.js";
import { type ParsedFile, Syntax } from "../syntax/tree.js";
import type { ModulePaths } from "./paths.js";

export class Destination implements ImplicitlyCopyable {
    readonly file: uint32 | null;
    readonly library: StandardModule | null;

    private constructor(file: uint32 | null, library: StandardModule | null) {
        this.file = file;
        this.library = library;
    }

    static source(position: uint32): Destination { return new Destination(position, null); }
    static standard(module: StandardModule): Destination { return new Destination(null, module); }
}

export type ModuleTarget = Destination | null;

export class Closure {
    readonly syntax: Syntax;
    private readonly edges: List<List<ModuleTarget>>;

    constructor(syntax: owned<Syntax>, edges: owned<List<List<ModuleTarget>>>) {
        if (rowCount(edges) !== syntax.fileCount()) throw new Error("Incomplete dependency graph");
        this.syntax = move(syntax);
        this.edges = move(edges);
    }

    target(file: uint32, edge: uint32): ModuleTarget {
        return rowAt(rowAt(this.edges, file), edge);
    }
}

export class DiscoveredProject {
    readonly closure: Closure;
    readonly roots: Uint32Vector;

    constructor(closure: owned<Closure>, roots: owned<Uint32Vector>) {
        this.closure = move(closure);
        this.roots = move(roots);
    }
}

class Discovery {
    private queue: Uint32Vector;
    private order: Uint32Vector;

    constructor(input: AdmittedProject, roots: Uint32Vector) {
        this.queue = new Uint32Vector(input.count());
        this.order = new Uint32Vector(input.count());
        for (let index: uint32 = 0; index < input.count(); index += 1) {
            if (roots.at(index) !== 0) {
                this.queue.append(index);
                this.order.append(this.queue.count());
            } else this.order.append(0);
        }
    }

    count(): uint32 { return this.queue.count(); }

    module(position: uint32): ModuleId { return new ModuleId(this.queue.at(position)); }

    enqueue(this: mut<Discovery>, id: ModuleId): void {
        if (this.order.at(id.index()) !== 0) return;
        this.queue.append(id.index());
        this.order.replace(id.index(), this.queue.count());
    }

    close(this: mut<Discovery>, roots: Uint32Vector, rootCount: uint32, files: mut<List<ParsedFile>>,
        edges: mut<List<List<ModuleTarget>>>): Uint32Vector {
        let positions = new Uint32Vector(rootCount);
        for (let index: uint32 = 0; index < rootCount; index += 1) positions.append(0);
        let next: uint32 = 0;
        for (let index: uint32 = 0; index < this.order.count(); index += 1) {
            const visit = this.order.at(index);
            if (visit === 0) continue;
            const slot = visit - 1;
            if (slot !== next) {
                const displaced = this.queue.at(next);
                swapRows(files, slot, next);
                swapRows(edges, slot, next);
                this.queue.replace(slot, displaced);
                this.order.replace(displaced, visit);
            }
            const root = roots.at(index);
            if (root !== 0) positions.replace(root - 1, next);
            next += 1;
            this.order.replace(index, next);
        }
        for (let position: uint32 = 0; position < rowCount(files); position += 1) {
            let row = editRow(edges, position);
            for (let slot: uint32 = 0; slot < rowCount(row); slot += 1) {
                const target = rowAt(row, slot);
                if (target !== null && target.file !== null) {
                    const destination = this.order.at(target.file) - 1;
                    if (destination !== target.file) replaceRow<ModuleTarget>(row, slot, Destination.source(destination));
                }
            }
        }
        return move(positions);
    }
}

export function discover(input: owned<AdmittedProject>, roots: Uint32Vector, paths: ModulePaths,
    reports: mut<Reports>): DiscoveredProject | null {
    if (reports.stopped()) return null;
    let discovery = new Discovery(input, roots);
    let files = createList<ParsedFile>();
    let edges = createList<List<ModuleTarget>>();
    for (let position: uint32 = 0; position < discovery.count(); position += 1) {
        const file = parseModule(input.takeUnit(discovery.module(position)), reports);
        if (file === null) return null;
        let row = createList<ModuleTarget>();
        for (let slot: uint32 = 0; slot < file.pathCount(); slot += 1) {
            const site = file.pathSpan(slot);
            if (!reports.admitWork(chargeResolution, 1, site)) return null;
            const text = file.pathText(slot);
            const standard = standardModule(text);
            if (standard !== null) {
                appendRow<ModuleTarget>(row, Destination.standard(standard));
                continue;
            }
            const destination = paths.resolveSource(file.unit(), text, site, reports);
            if (destination === null) {
                if (reports.stopped()) return null;
                appendRow<ModuleTarget>(row, null);
            } else {
                appendRow<ModuleTarget>(row, Destination.source(destination.index()));
                discovery.enqueue(destination);
            }
        }
        appendRow(files, move(file));
        appendRow(edges, move(row));
    }
    const positions = discovery.close(roots, input.rootCount(), files, edges);
    return new DiscoveredProject(new Closure(new Syntax(move(files)), move(edges)), move(positions));
}
