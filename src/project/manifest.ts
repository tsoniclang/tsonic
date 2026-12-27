import type { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { type ImplicitlyCopyable, move, type owned, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import { replaceable } from "../layout/model/shape.js";
import type { FunctionLink } from "../selection/library.js";
import type { Links } from "../selection/links.js";

// The rows of `manifest.json`. The names and the order of the fields are those of the file.

// `Direct` or `Location` for each input and the result.
export class JavaScriptExport {
    readonly module: string;
    readonly types: string | null;
    readonly name: string;
    readonly parameters: List<string>;
    readonly result: string;

    constructor(module: string, types: string | null, name: string, parameters: owned<List<string>>, result: string) {
        this.module = module;
        this.types = types;
        this.name = name;
        this.parameters = move(parameters);
        this.result = result;
    }
}

// A function without a body that the output uses, and the module that is loaded for it.
export class JavaScriptBinding implements ImplicitlyCopyable {
    readonly id: string;
    readonly name: string;
    readonly specifier: string;

    constructor(id: string, name: string, specifier: string) {
        this.id = id;
        this.name = name;
        this.specifier = specifier;
    }
}

// A caller outside the program passes base and key for a place with an address.
function passing(layout: Layout, node: uint32, place: boolean): string {
    return place && layout.loans.addressed(node) ? "Location" : "Direct";
}

function describe(program: Program, layout: Layout, links: Links, row: Entry): JavaScriptExport {
    const instance = program.rows.instances.at(row.instance);
    const body = layout.bodies.instance(row.instance);
    let parameters = createList<string>();
    const count = instance.signature.inputs.count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(instance.signature.inputs, position));
        const slot = instance.code.body.rows.pool.at(instance.code.body.inputs, position);
        const place = replaceable(program.types, input.type, input.content.mutable());
        appendRow(parameters, passing(layout, layout.loans.slot(body, slot), place));
    }
    const given = layout.loans.result(program, layout.bodies, body);
    const place = replaceable(program.types, instance.signature.result, instance.signature.content.mutable());
    const result = passing(layout, given, place);
    const module = links.modules.at(links.modules.position(row.root));
    return new JavaScriptExport(module.path, program.main === null ? module.types : null, row.name, move(parameters), result);
}

export function exportRows(program: Program, layout: Layout, links: Links, publications: List<Entry>): List<JavaScriptExport> {
    let rows = createList<JavaScriptExport>();
    for (let position: uint32 = 0; position < rowCount(publications); position += 1) {
        appendRow(rows, describe(program, layout, links, rowAt(publications, position)));
    }
    return move(rows);
}

// `used` has the functions in the order of the rows of `links`. What has no module loads nothing.
export function bindingRows(program: Program, used: IdList<ExternalKey>, links: List<FunctionLink>): List<JavaScriptBinding> {
    let rows = createList<JavaScriptBinding>();
    for (let position: uint32 = 0; position < rowCount(links); position += 1) {
        const link = rowAt(links, position);
        if (link.target.specifier === "") continue;
        appendRow(rows, new JavaScriptBinding(link.id, program.rows.externals.at(used.at(position)).name, link.target.specifier));
    }
    return move(rows);
}
