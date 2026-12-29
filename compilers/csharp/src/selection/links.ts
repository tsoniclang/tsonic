import type { Shapes } from "../layout/size.js";
import { Id } from "@base/identity/id";
import { kindArray } from "@types/domains/domains";
import { scalarName, sequenceType } from "../layout/shape.js";
import { separate } from "../layout/size.js";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { ClassLayout } from "@core/storage/layout";
import { fieldAt, identity, opaqueValue, ownStruct, platformOwner } from "../layout/class.js";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Supply } from "@program/targets/supply";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Link, type OutputNames, type Supplier } from "./names.js";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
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

// Follow the physical fields of closed arguments. A separately allocated
// payload, an identity object or a loan introduces a managed reference.
function unmanaged(shapes: Shapes, names: OutputNames, root: Id<TypeRow>): boolean {
    const program: borrow<Program> = shapes.program;
    let pending: Id<TypeRow>[] = [root];
    let seen = new Set<uint32>();
    for (let i: uint32 = 0; i < pending.len(); i += 1) {
        const type = pending[i];
        const kind = program.types.kind(type);
        if (!seen.insert(type.position) || scalarName(kind) !== null) {
            continue;
        }
        if (opaqueValue(program, type)) {
            const row: borrow<ClassLayout | null> = program.classLayout(type);
            const id = row === null ? null : row.form.external;
            const rule = id === null ? null : names.sourceStorage.get(id);
            if (rule === null || rule === "never") {
                return false;
            }
            if (!rule.isEmpty()) {
                for (const text of rule.split(",")) {
                    const position = parseUint32(text);
                    if (position === null || position >= program.types.argumentCount(type)) {
                        return false;
                    }
                    pending.push(program.types.argument(type, position));
                }
            }
            continue;
        }
        if (kind.same(kindArray)) {
            const array = sequenceType(shapes, type);
            if (array === null || array.inlineStorage.isEmpty()) {
                return false;
            }
            pending.push(program.types.argument(type, 0));
            continue;
        }
        if (!ownStruct(program, type) || identity(program, type) || separate(shapes, type)) {
            return false;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return false;
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = fieldAt(program, type, j);
            if (!field.content.owned()) {
                return false;
            }
            pending.push(field.type);
        }
    }
    return true;
}

export function selectLinks(shapes: Shapes, names: OutputNames): Link[] | Refusal {
    const program: borrow<Program> = shapes.program;
    const selected: borrow<Selection> = shapes.selected;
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
            if (opaqueValue(program, key)) {
                const row: borrow<ClassLayout | null> = program.classLayout(key);
                if (row !== null) {
                    const id = row.form.external;
                    if (id !== null && names.sourceStorage.containsKey(id) && !unmanaged(shapes, names, key)) {
                        return new Refusal(
                            "CSHARP_LINK",
                            "Expected a public unmanaged struct for " + row.name,
                            siteOf(program, row.origin),
                        );
                    }
                }
            }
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
            result.push(new Link(key, null, at));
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
        result.push(new Link(key, found, at));
    }
    return move(result);
}

export function buildAdapters(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    names: OutputNames,
    bindings: Link[],
): Adapter[] | Refusal {
    let result: Adapter[] = [];
    for (const binding of bindings) {
        const key = binding.key;
        const external = program.external(key);
        const supplier = binding.supplier;
        if (external.rules.effects.foreign !== null) {
            const call = foreignAdapter(program, layout, external, key.position, names.images);
            if (call === null) {
                return new Refusal("CSHARP_LINK", "Cannot bind foreign operation " + external.name, binding.site);
            }
            result.push(move(call));
            continue;
        }
        if (supplier === null) {
            const runtime = runtimeAdapter(program, selected, layout, external, key.position);
            if (runtime === null) {
                const role = external.rules.effects.runtime;
                return new Refusal(
                    "CSHARP_LINK",
                    "No checked C# binding for runtime operation " + (role === null ? external.name : role.key),
                    binding.site,
                );
            }
            result.push(move(runtime));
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
            if (part.keyword === "global::Tsonic.Runtime.Foreign") {
                return new Refusal(
                    "CSHARP_LINK",
                    external.rules.effects.closeMayFail
                        ? `${external.name} needs a transferable late release and a package delivery for disposal failure.`
                        : `${external.name} needs failsclose for disposal of an unclaimed owner.`,
                    binding.site,
                );
            }
        }
        result.push(move(adapter));
    }
    return move(result);
}
