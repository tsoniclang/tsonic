import type { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import type { ExternalKey } from "@core/storage/key";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Error, type ImplicitlyCopyable, move, type owned, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { Receivers, type TakeBack } from "../selection/entries.js";
import { returnsPlace, takesPlace } from "../layout/loans/forms.js";
import type { FunctionLinks } from "../selection/library.js";
import type { Links } from "../selection/links.js";

// The rows of `manifest.json`. The names and the order of the fields are those of the file.

// `Direct` or `Location` for each input and the result.
export class JavaScriptExport {
    readonly module: string;
    readonly types: string | null;
    readonly name: string;
    readonly parameters: List<string>;
    readonly result: string;
    takeBack: List<TakeBack>;

    constructor(module: string, types: string | null, name: string, parameters: owned<List<string>>, result: string) {
        this.module = module;
        this.types = types;
        this.name = name;
        this.parameters = move(parameters);
        this.result = result;
        this.takeBack = createList<TakeBack>();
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
function passing(place: boolean): string {
    return place ? "Location" : "Direct";
}

function describe(program: Program, links: Links, row: Entry): JavaScriptExport {
    const signature = program.instance(row.instance).signature;
    let parameters = createList<string>();
    for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
        appendRow(parameters, passing(takesPlace(program, signature, position)));
    }
    const result = passing(returnsPlace(program, signature));
    const module = links.modules.at(links.modules.position(row.root));
    return new JavaScriptExport(
        module.path,
        program.main === null ? module.types : null,
        row.name,
        move(parameters),
        result,
    );
}

export function exportRows(
    program: Program,
    layout: Layout,
    links: Links,
    selection: Selection,
): List<JavaScriptExport> | Refusal {
    const receivers = new Receivers(program, selection);
    let rows = createList<JavaScriptExport>();
    for (let position: uint32 = 0; position < rowCount(selection.facts.entries); position += 1) {
        const entry = rowAt(selection.facts.entries, position);
        let row = describe(program, links, entry);
        const rejected = receivers.check(layout, entry, row.takeBack);
        if (rejected !== null) {
            return rejected;
        }
        appendRow(rows, move(row));
    }
    return move(rows);
}

// A runtime operation has no link. Several applications can load the same binding.
export function bindingRows(
    program: Program,
    used: IdList<ExternalKey>,
    links: FunctionLinks,
): List<JavaScriptBinding> {
    let rows = createList<JavaScriptBinding>();
    let seen = new TextIndex(used.count());
    for (let position: uint32 = 0; position < used.count(); position += 1) {
        const id = used.at(position);
        const external = program.external(id);
        if (external.rules.effects.runtime !== null) {
            continue;
        }
        const link = links.at(id);
        if (link.target.specifier === "") {
            continue;
        }
        const index = seen.intern(link.id);
        if (index === null) {
            throw new Error("Too many JavaScript bindings");
        }
        if (index !== rowCount(rows)) {
            continue;
        }
        appendRow(rows, new JavaScriptBinding(link.id, external.name, link.target.specifier));
    }
    return move(rows);
}
