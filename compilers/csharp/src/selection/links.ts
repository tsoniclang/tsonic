import { Id } from "@base/identity/id";
import { Callers } from "@program/targets/callers";
import { zeros } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { ClassLayout } from "@core/storage/layout";
import { platformOwner } from "../layout/class.js";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Supply } from "@program/targets/supply";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Link, type OutputNames, type Supplier } from "./names.js";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import { endpointLinks } from "./runtime/endpoint.js";
import { foreignAdapter } from "./foreign.js";
import { runtimeAdapter } from "./runtime/operations.js";
import { plainAdapter } from "./native.js";

// The private fields describe containment, not the CLR layout. Dispose
// cannot enter a generated hook or report a failing close on an item.
function retained(program: Program, selected: Selection, type: Id<TypeRow>, origin: Origin): Refusal | null {
    if (!platformOwner(program, type) || program.types.argumentCount(type) === 0) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null) {
        throw new Error("A platform owner needs its closed class");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = program.field(program.at(row.fields, i));
        if (!field.content.owned() || !selected.hasDuty(field.type)) {
            continue;
        }
        return new Refusal(
            "CSHARP_LINK",
            `Cannot link ${row.name}. Dispose cannot run the checked end of retained items. Keep these owners in the program.`,
            siteOf(program, origin),
        );
    }
    return null;
}

export function selectLinks(program: Program, selected: Selection, names: OutputNames): Link[] | Refusal {
    let ids = createList<string>();
    for (const supplier of names.suppliers) {
        appendRow(ids, supplier.id);
    }
    let used = new IdList<ExternalKey>();
    let origins = createList<Origin>();
    for (let n: uint32 = 0; n < rowCount(selected.demand); n += 1) {
        const item = rowAt(selected.demand, n);
        const key = item.subject;
        if (item.reason === "Type" && is<Id<TypeRow>>(key)) {
            const issue = retained(program, selected, key, item.origin);
            if (issue !== null) {
                return move(issue);
            }
        }
        if (item.reason !== "External" || !is<Id<ExternalKey>>(key)) {
            continue;
        }
        used.append(key);
        appendRow(origins, item.origin);
    }
    const supply = new Supply(program, used, ids);
    let result: Link[] = [];
    for (let i: uint32 = 0; i < used.count(); i += 1) {
        const key = used.at(i);
        const external = program.external(key);
        const found = supply.at(i);
        const at = siteOf(program, rowAt(origins, i));
        if (external.rules.effects.runtime !== null || external.rules.effects.foreign !== null) {
            result.add(new Link(key, null, at));
            continue;
        }
        if (found === null) {
            return new Refusal("CSHARP_LINK", `No supplier for ${external.rules.id}. Add a matching supplier.`, at);
        }
        if (supply.repeated(i)) {
            return new Refusal(
                "CSHARP_LINK",
                `Multiple suppliers for ${external.rules.id}. Remove duplicate suppliers.`,
                at,
            );
        }
        result.add(new Link(key, found, at));
    }
    return move(result);
}

export function buildAdapters(
    program: Program,
    layout: mut<Layout>,
    names: OutputNames,
    bindings: Link[],
): Adapter[] | Refusal {
    const issue = endpointLinks(program, layout, bindings);
    if (issue !== null) {
        return move(issue);
    }
    let result: Adapter[] = [];
    let requests = zeros(program.externals());
    for (const binding of bindings) {
        const key = binding.key;
        const external = program.external(key);
        const supplier = binding.supplier;
        if (external.rules.effects.foreign !== null) {
            const call = foreignAdapter(program, layout, external, key.position, names.images);
            if (call === null) {
                return new Refusal("CSHARP_LINK", "Cannot bind foreign operation " + external.name, binding.site);
            }
            result.add(move(call));
            continue;
        }
        if (supplier === null) {
            const runtime = runtimeAdapter(program, layout, external, key.position);
            if (runtime === null) {
                return new Refusal(
                    "CSHARP_LINK",
                    "No checked C# binding for runtime operation " + (external.rules.effects.runtime ?? ""),
                    binding.site,
                );
            }
            if (!external.rules.effects.independent) {
                requests.replace(key.position, 1);
            }
            result.add(move(runtime));
            continue;
        }
        const link: borrow<Supplier> = names.suppliers[supplier];
        if (link.raw && external.rules.effects.condition === null) {
            return new Refusal(
                "CSHARP_LINK",
                "A raw C# operation requires an explicit caller condition.",
                binding.site,
            );
        }
        const adapter = plainAdapter(program, layout, external, key.position, link);
        if (adapter === null) {
            const position = external.overload === 0 ? "" : ` (overload ${external.overload})`;
            return new Refusal(
                "CSHARP_LINK",
                `Cannot link ${external.name}${position} in ${link.source}. Check the declared inputs and result against the supported native forms.`,
                binding.site,
            );
        }
        const output = adapter.result;
        const part = output.taskPart;
        if (part !== null) {
            const validates =
                part.keyword === "global::Tsonic.Runtime.Text" ||
                output.conversion === "TextArrays" ||
                output.extent !== null;
            if (validates && !adapter.executionMayFail) {
                return new Refusal(
                    "CSHARP_LINK",
                    `${external.name} needs failslater for result validation at delivery.`,
                    binding.site,
                );
            }
            if (part.keyword === "global::Tsonic.Runtime.Foreign" && !external.rules.effects.closeMayFail) {
                return new Refusal(
                    "CSHARP_LINK",
                    `${external.name} needs failsclose for disposal of an unclaimed owner.`,
                    binding.site,
                );
            }
        }
        if (link.signature === null && !external.rules.effects.independent) {
            requests.replace(key.position, 1);
        }
        result.add(move(adapter));
    }
    if (program.main !== null) {
        return move(result);
    }
    const selected: borrow<Selection> = layout.shapes.selected;
    const callers = new Callers(program, selected);
    const tasks = callers.startsTask();
    const links = callers.uses(zeros(program.values()), requests);
    for (let i: uint32 = 0; i < rowCount(selected.entries); i += 1) {
        const id = rowAt(selected.entries, i).instance;
        const body = selected.bodies.instance(id);
        if (tasks.body(body) || links.body(body)) {
            layout.hosted.add(id.position);
        }
    }
    return move(result);
}
