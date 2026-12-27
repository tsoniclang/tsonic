import { Id } from "@base/identity/id";
import { Callers } from "@program/targets/callers";
import { zeros } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Supply } from "@program/targets/supply";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { OutputNames, Supplier } from "./names.js";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import { plainAdapter } from "./native.js";

export function selectLinks(program: Program, selected: Selection, layout: mut<Layout>, names: OutputNames): Adapter[] | Refusal {
    for (const row of names.declarations) layout.declarations.set(row.key, row.value);
    for (const row of names.owners) layout.nativeModules.set(row.key, row.value);
    let ids = createList<string>();
    for (const supplier of names.suppliers) appendRow(ids, supplier.id);
    let used = new IdList<ExternalKey>();
    let origins = createList<Origin>();
    for (let n: uint32 = 0; n < rowCount(selected.demand); n += 1) {
        const item = rowAt(selected.demand, n);
        const key = item.subject;
        if (item.reason !== "External" || !is<Id<ExternalKey>>(key)) continue;
        used.append(key);
        appendRow(origins, item.origin);
    }
    const supply = new Supply(program, used, ids);
    let result: Adapter[] = [];
    let requests = zeros(program.externals());
    for (let i: uint32 = 0; i < used.count(); i += 1) {
        const key = used.at(i);
        const external = program.external(key);
        const found = supply.at(i);
        const at = siteOf(program, rowAt(origins, i));
        if (found === null) return new Refusal("CSHARP_LINK", `No supplier for ${external.rules.id}.`, at);
        if (supply.repeated(i)) return new Refusal("CSHARP_LINK", `Multiple suppliers for ${external.rules.id}.`, at);
        const link: borrow<Supplier> = names.suppliers[found];
        const adapter = plainAdapter(program, layout, external, key.position, link);
        if (adapter === null) {
            const position = external.overload === 0 ? "" : ` (overload ${external.overload})`;
            return new Refusal("CSHARP_LINK", `Cannot link ${external.name}${position} in ${link.source}. Check the declared inputs and result against the supported native forms.`, siteOf(program, external.origin));
        }
        if (link.dispatcher) requests.replace(key.position, 1);
        result.add(move(adapter));
    }
    const callers = new Callers(program, selected);
    const tasks = callers.startsTask();
    const links = callers.uses(zeros(program.values()), requests);
    for (let i: uint32 = 0; i < rowCount(selected.entries); i += 1) {
        const id = rowAt(selected.entries, i).instance;
        const body = selected.bodies.instance(id);
        if (tasks.body(body) || links.body(body)) layout.hosted.add(id.position);
    }
    return move(result);
}
