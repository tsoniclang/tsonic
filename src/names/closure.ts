import { Id } from "../base/id.js";
import { chargeResolution } from "../diagnostics/dimensions.js";
import { standardModule, type StandardModule } from "./standard.js";
import type { ModuleId, ModuleKey } from "../source/project.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { AdmittedProject } from "../source/catalog.js";
import { parseModule } from "../syntax/declarations.js";
import { type ParsedFile, type SyntaxFile } from "../syntax/file.js";
import { Syntax } from "../syntax/tree.js";
import type { ModulePaths } from "./paths.js";

// Discovery follows catalog keys. A reached file only gets its final id after ordering.
type Request = ModuleId | StandardModule | null;
export type Destination = Id<SyntaxFile> | StandardModule;
export type ModuleTarget = Destination | null;

export class Closure {
    private edges: List<List<Request>>;
    private order: Uint32Vector;

    constructor() {
        this.edges = createList<List<Request>>();
        this.order = new Uint32Vector(0);
    }

    discover(this: mut<Closure>, input: owned<AdmittedProject>, roots: Uint32Vector, paths: ModulePaths,
        positions: mut<Uint32Vector>, reports: mut<Reports>): Syntax | null {
        if (reports.stopped()) return null;
        if (rowCount(this.edges) !== 0 || positions.count() !== 0) throw new Error("Repeated discovery");
        this.order = new Uint32Vector(input.count());
        let discovery = new Discovery(input, roots, this.order);
        let files = createList<ParsedFile>();
        for (let position: uint32 = 0; position < discovery.count(); position += 1) {
            const file = parseModule(input.takeUnit(discovery.module(position)), reports);
            if (file === null) return null;
            let row = createList<Request>();
            for (let slot: uint32 = 0; slot < file.pathCount(); slot += 1) {
                const site = file.pathSpan(slot);
                if (!reports.admitWork(chargeResolution, 1, site)) return null;
                const text = file.pathText(slot);
                const standard = standardModule(text);
                if (standard !== null) {
                    appendRow<Request>(row, standard);
                    continue;
                }
                const destination = paths.resolveSource(file.unit(), text, site, reports);
                if (destination === null) {
                    if (reports.stopped()) return null;
                    appendRow<Request>(row, null);
                } else {
                    appendRow<Request>(row, destination);
                    discovery.enqueue(destination);
                }
            }
            appendRow(files, move(file));
            appendRow(this.edges, move(row));
        }
        move(discovery).close(roots, input.rootCount(), files, this.edges, positions);
        return new Syntax(move(files));
    }

    target(file: uint32, edge: uint32): ModuleTarget {
        const request = rowAt(rowAt(this.edges, file), edge);
        if (request === null) return null;
        if (is<StandardModule>(request)) return request;
        return new Id<SyntaxFile>(this.order.at(request.position) - 1);
    }
}

class Discovery {
    private queue: Uint32Vector;
    private order: mut<Uint32Vector, order>;

    constructor(input: AdmittedProject, roots: Uint32Vector, order: mut<Uint32Vector>) {
        this.queue = new Uint32Vector(input.count());
        this.order = order;
        for (let index: uint32 = 0; index < input.count(); index += 1) {
            if (roots.at(index) !== 0) {
                this.queue.append(index);
                this.order.append(this.queue.count());
            } else this.order.append(0);
        }
    }

    count(): uint32 { return this.queue.count(); }

    module(position: uint32): ModuleId { return new Id<ModuleKey>(this.queue.at(position)); }

    enqueue(this: mut<Discovery>, id: ModuleId): void {
        if (this.order.at(id.position) !== 0) return;
        this.queue.append(id.position);
        this.order.replace(id.position, this.queue.count());
    }

    close(this: owned<Discovery>, roots: Uint32Vector, rootCount: uint32, files: mut<List<ParsedFile>>,
        edges: mut<List<List<Request>>>, positions: mut<Uint32Vector>): void {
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
    }
}
