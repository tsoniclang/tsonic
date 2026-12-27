import { Id } from "@base/identity/id";
import { Table } from "@base/identity/table";
import type { InstanceKey } from "@core/storage/key";
import { hidden, resource } from "@core/storage/layout";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Entry, Site } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import { Program, ProgramRows } from "@program/rows/program";
import { Lines } from "@source/position";
import type { ModuleKey } from "@source/project";
import type { Node } from "@syntax/nodes/node";
import { insideAt, type Kind, kindShared, kindWeak } from "@types/domains/domains";
import { Types } from "@types/formation/formation";
import type { TypeRow } from "@types/rows/type-rows";
import { is, move, type owned, type uint32 } from "tsonic/core";
import { emitModule } from "../../src/emit/module.js";
import { Layout } from "../../src/layout/layout.js";
import { concat, decimal } from "../../src/platform/format.js";
import { printModule } from "../../src/printer/module.js";
import { SuppliedLinks } from "../../src/selection/library.js";
import { InternalError } from "../../src/selection/diagnostic.js";
import { JavaScriptFile } from "../../src/project/files.js";
import { RuntimeFiles } from "../../src/runtime/files.js";
import { connect } from "./links.js";
import { literalParts } from "./output.js";
import { Builder, typeAt } from "./build.js";
import { slotAt } from "./body.js";

export function program(builder: owned<Builder>): Program {
    const noTypes = new Types();
    const noRows = new ProgramRows();
    const types = move(builder.types);
    builder.types = move(noTypes);
    let rows = move(builder.rows);
    builder.rows = move(noRows);
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (rows.layoutCopies(type) === null) rows.addCopy(type, copied(types.kind(type)));
    }
    // Code outside of a program for a worker has its functions, so it can bring their values into another thread.
    for (let position: uint32 = 0; builder.worker && position < rows.instances.count(); position += 1) {
        const id = new Id<InstanceKey>(position);
        const instance = rows.instances.at(id);
        rows.entries.add(new Entry(instance.module, instance.name, id));
    }
    let sites = new Table<Node, Site>();
    sites.append(new Site(new Id<ModuleKey>(0), 3, 7));
    // Each module has one line.
    let lines = createList<Lines>();
    for (let position: uint32 = 0; position < rows.modules.count(); position += 1) appendRow(lines, new Lines());
    return new Program(move(types), move(rows), move(sites), move(lines), null);
}

// A class of a test has a copy unless the test says that it has none.
function copied(kind: Kind): boolean {
    return kind.same(kindShared) || kind.same(kindWeak) || (insideAt(kind) === null && !hidden(kind) && !resource(kind));
}

// The output of a test program, or why there is none. One of `files` and `diagnostic` is empty.
export class Output {
    files: List<JavaScriptFile>;
    runtime: RuntimeFiles;
    diagnostic: Refusal | null;
    // The tests read its text.
    internal: InternalError | null;

    constructor() {
        this.files = createList<JavaScriptFile>();
        this.runtime = new RuntimeFiles();
        this.diagnostic = null;
        this.internal = null;
    }
}

// The text of each output module. All functions of the program are exported under their names.
export function print(builder: owned<Builder>): Output {
    const none = new SuppliedLinks();
    const supplied = move(builder.links);
    builder.links = move(none);
    const worker = builder.worker;
    const whole = program(move(builder));
    const links = connect(whole, supplied);
    const layout = new Layout(whole, worker, false);
    let output = new Output();
    for (let file: uint32 = 0; file < links.modules.count(); file += 1) {
        const tree = emitModule(whole, layout, links, file, output.runtime);
        if (is<Refusal>(tree)) {
            output.diagnostic = tree;
            return move(output);
        }
        if (is<InternalError>(tree)) {
            output.diagnostic = tree.diagnostic;
            output.internal = move(tree);
            return move(output);
        }
        appendRow(output.files, new JavaScriptFile(links.modules.at(file).path, printModule(tree).text, null, ""));
    }
    return move(output);
}

export function fileCount(output: Output): uint32 { return rowCount(output.files); }
export function filePath(output: Output, position: uint32): string { return rowAt(output.files, position).path; }
export function fileText(output: Output, position: uint32): string { return rowAt(output.files, position).text; }
export function runtimeCount(output: Output): uint32 { return output.runtime.count(); }
export function runtimeName(output: Output, position: uint32): string { return output.runtime.at(position); }
// The code, the message and the place, or null.
export function refused(output: Output): string | null {
    const diagnostic = output.diagnostic;
    if (diagnostic === null) return null;
    const problem = concat(concat(diagnostic.code, " "), diagnostic.message);
    const site = diagnostic.site;
    return site === null ? problem : concat(concat(problem, " "), concat(concat(site.source, ":"), decimal(site.start)));
}

// How many operations of a function belong to a literal.
export function literals(program: Program, instance: uint32): uint32 {
    return literalParts(program, new Layout(program, false, false), new Id<InstanceKey>(instance));
}

// Answers of layout.
export function layout(program: Program, worker: boolean): Layout { return new Layout(program, worker, false); }
export function way(layout: Layout, handle: uint32): string { return layout.threads.at(typeAt(handle)).label; }
export function tagged(layout: Layout, type: uint32): boolean { return layout.shapes.tagged(typeAt(type)); }
export function tag(layout: Layout, type: uint32): uint32 { return layout.tags.at(typeAt(type)); }
export function fixed(layout: Layout, type: uint32): boolean { return layout.fixed.fixed(typeAt(type)); }
export function releases(layout: Layout, type: uint32): boolean { return layout.releasing.has(typeAt(type)); }
export function throws(layout: Layout, type: uint32): boolean { return layout.releasing.throws(typeAt(type)); }
export function addressed(layout: Layout, body: uint32, slot: uint32): boolean {
    return layout.loans.addressed(layout.loans.slot(body, slotAt(slot)));
}
export function key(layout: Layout, body: uint32, slot: uint32): string | null { return layout.loans.key(layout.loans.slot(body, slotAt(slot))); }
export function boxed(layout: Layout, body: uint32, slot: uint32): boolean { return layout.loans.boxed(body, slotAt(slot)); }
