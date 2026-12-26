import { appendRow, createList, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { Supply } from "@program/targets/supply";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { OutputNames, Supplier } from "./names.js";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import { plainAdapter } from "./native.js";

export function selectLinks(program: Program, reach: Reach, layout: mut<Layout>, names: OutputNames): Adapter[] | Refusal {
    for (const row of names.declarations) layout.declarations.set(row.key, row.value);
    for (const row of names.owners) layout.nativeModules.set(row.key, row.value);
    let ids = createList<string>();
    for (const supplier of names.suppliers) appendRow(ids, supplier.id);
    const supply = new Supply(program, reach.externals, ids);
    let result: Adapter[] = [];
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
        const key = reach.externals.at(i);
        const external = program.rows.externals.at(key);
        const found = supply.at(i);
        const at = siteOf(program, rowAt(reach.origins, i));
        if (found === null) return new Refusal("CSHARP_LINK", `No supplier for ${external.rules.id}.`, at);
        if (supply.repeated(i)) return new Refusal("CSHARP_LINK", `Multiple suppliers for ${external.rules.id}.`, at);
        const link: borrow<Supplier> = names.suppliers[found];
        const adapter = plainAdapter(program, layout, external, key.position, link);
        if (adapter === null) {
            const position = external.overload === 0 ? "" : ` (overload ${external.overload})`;
            return new Refusal("CSHARP_LINK", `Cannot link ${external.name}${position} in ${link.source}. Check the declared inputs and result against the supported native forms.`, siteOf(program, external.origin));
        }
        result.add(move(adapter));
    }
    return move(result);
}
