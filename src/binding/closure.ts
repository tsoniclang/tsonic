import type { CoreCatalog, StandardModule } from "../model/core.js";
import { ModuleId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { AdmittedProject } from "../project/input.js";
import { parseModule } from "../syntax/declarations.js";
import { type ParsedFile, Syntax } from "../syntax/tree.js";
import type { ModulePaths } from "./paths.js";

export type ModuleTarget = uint32 | StandardModule | null;

export class Closure {
    readonly core: CoreCatalog;
    readonly syntax: Syntax;
    readonly roots: Uint32Vector;
    private readonly edges: List<List<ModuleTarget>>;

    constructor(syntax: Syntax, roots: Uint32Vector, edges: List<List<ModuleTarget>>, core: CoreCatalog) {
        this.core = core;
        if (edges.count() !== syntax.fileCount()) throw new Error("Incomplete dependency graph");
        this.syntax = syntax;
        this.roots = roots;
        this.edges = edges;
    }

    target(file: uint32, edge: uint32): ModuleTarget {
        return this.edges.at(file).at(edge);
    }
}

class Discovery {
    private readonly input: AdmittedProject;
    private readonly paths: ModulePaths;
    private queue: Uint32Vector;
    private order: Uint32Vector;
    private syntax = new List<ParsedFile>();
    private edges = new List<List<ModuleTarget>>();

    constructor(input: AdmittedProject, roots: Uint32Vector, paths: ModulePaths) {
        this.input = input;
        this.paths = paths;
        this.queue = new Uint32Vector(input.count());
        this.order = new Uint32Vector(input.count());
        for (let index: uint32 = 0; index < input.count(); index += 1) {
            if (roots.at(index) !== 0) {
                this.queue.append(index);
                this.order.append(this.queue.count());
            } else this.order.append(0);
        }
    }

    scan(this: mut<Discovery>, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.queue.count(); position += 1) {
            const source = this.input.unit(new ModuleId(this.queue.at(position)));
            const file = parseModule(source, reports);
            if (file === null) return false;
            this.syntax.append(file);
            const edges = new List<ModuleTarget>();
            this.edges.append(edges);
            for (let slot: uint32 = 0; slot < file.pathCount(); slot += 1) {
                const site = file.pathSpan(slot);
                if (!reports.admitWork("resolution", 1, site)) return false;
                const text = file.pathText(slot);
                const destination = this.paths.resolve(source, text);
                if (destination === "LINK01" || destination === "LINK02") {
                    if (!reports.report(Finding.link(destination, site, text, null))) return false;
                    edges.append(null);
                    continue;
                }
                if (destination === "Core" || destination === "Collections" || destination === "Resources") {
                    edges.append(destination);
                    continue;
                }
                const id = destination.index();
                edges.append(id);
                if (this.order.at(id) !== 0) continue;
                this.queue.append(id);
                this.order.replace(id, this.queue.count());
            }
        }
        return true;
    }

    close(this: mut<Discovery>, roots: Uint32Vector): Closure {
        const files = new List<ParsedFile>();
        const edges = new List<List<ModuleTarget>>();
        const positions = new Uint32Vector(this.input.rootCount());
        for (let index: uint32 = 0; index < this.input.rootCount(); index += 1) positions.append(0);
        for (let index: uint32 = 0; index < this.order.count(); index += 1) {
            const visit = this.order.at(index);
            if (visit === 0) continue;
            const root = roots.at(index);
            if (root !== 0) positions.replace(root - 1, files.count());
            files.append(this.syntax.at(visit - 1));
            edges.append(this.edges.at(visit - 1));
            this.order.replace(index, files.count());
        }
        for (let position: uint32 = 0; position < files.count(); position += 1) {
            const row = edges.at(position);
            for (let slot: uint32 = 0; slot < row.count(); slot += 1) {
                const target = row.at(slot);
                if (target !== null && target !== "Core" && target !== "Collections" && target !== "Resources") row.replace(slot, this.order.at(target) - 1);
            }
        }
        return new Closure(new Syntax(files), positions, edges, this.input.core);
    }
}

export function discover(input: AdmittedProject, roots: Uint32Vector, paths: ModulePaths,
    reports: mut<Reports>): Closure | null {
    if (reports.stopped()) return null;
    const discovery = new Discovery(input, roots, paths);
    return discovery.scan(reports) ? discovery.close(roots) : null;
}
