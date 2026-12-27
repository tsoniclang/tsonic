import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { appendRow, createList } from "@platform/list";
import { Entry } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { is, move, type uint32 } from "tsonic/core";
import { Error } from "tsonic/resources";
import { Shapes } from "../../src/layout/model/shape.js";
import { ExportedNames } from "../../src/selection/exports.js";
import { selectLinks, type SuppliedLinks } from "../../src/selection/library.js";
import { Links } from "../../src/selection/links.js";
import { OutputModules } from "../../src/selection/modules.js";
import { JavaScriptRequest } from "../../src/selection/request.js";

// The output modules of a test program. Each function is exported under its name, the first one of several with one name.
export function connect(program: Program, supplied: SuppliedLinks): Links {
    let publications = createList<Entry>();
    let names = new ExportedNames();
    for (let position: uint32 = 0; position < program.rows.instances.count(); position += 1) {
        const id = new Id<InstanceKey>(position);
        const instance = program.rows.instances.at(id);
        if (names.take(instance.module, instance.name)) appendRow(publications, new Entry(instance.module, instance.name, id));
    }
    const request = new JavaScriptRequest(program, new Selection(program, move(publications)));
    const functions = selectLinks(program, new Shapes(program), request.externals, request.origins, supplied);
    if (is<Refusal>(functions)) throw new Error(functions.message);
    const modules = new OutputModules(program, request.selection);
    return new Links(program, request.selection.entries, request, move(modules), move(functions));
}
