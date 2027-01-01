import { uniformAdapter } from "./uniform.js";
import { scalarName } from "../layout/class.js";
import { adapterInputs } from "./runtime/executor.js";
import type { Shapes } from "../layout/size.js";
import { Id } from "@base/identity/id";
import { kindArray } from "@types/domains/domains";
import { sequenceType } from "../layout/typing.js";
import { separate } from "../layout/size.js";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { ClassLayout } from "@core/storage/layout";
import { fieldAt, identity, opaqueValue, ownStruct, platformOwner } from "../layout/class.js";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { External } from "@program/rows/boundary";
import { metadata, displayScalar, transport } from "./arguments.js";
import { Mismatch } from "./assembly.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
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
        if (!field.content.owned() || !selected.facts.hasDuty(field.type)) {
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

function fieldsOf(program: Program, names: OutputNames, type: Id<TypeRow>): Refusal | null {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.fields.count === 0 || !ownStruct(program, type)) {
        return null;
    }
    const key = row.form.external;
    if (key === null || !names.sourceStorage.containsKey(key)) {
        return null;
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = fieldAt(program, type, i);
        if (field.restricted) {
            continue;
        }
        const scalar = transport(program, field.type);
        if (scalar === null) {
            continue;
        }
        const found = names.sourceFields.get(key + "\u0000" + field.name);
        const expected = metadata(scalar);
        if (found !== null && found === expected) {
            continue;
        }
        const detail =
            found === null
                ? "missing public instance field"
                : "expected " + displayScalar(expected) + ", found " + displayScalar(found);
        return new Refusal(
            "CSHARP_LINK",
            row.name + "." + field.name + " " + detail,
            siteOf(program, field.origin ?? row.origin),
        );
    }
    return null;
}

// An opaque class of a declaration needs its CLR class: a stated binding, or the class of the module's source.
function unbound(shapes: Shapes, type: Id<TypeRow>, origin: Origin): Refusal | null {
    const program: borrow<Program> = shapes.program;
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.runtime !== null || !platformOwner(program, type)) {
        return null;
    }
    const key = row.form.external;
    if (key !== null && shapes.declarations.containsKey(key)) {
        if (shapes.declarations.disposable(key)) {
            return null;
        }
        const missing = row.name + " has an end, and its native type does not implement IDisposable.";
        return new Refusal("CSHARP_LINK", missing, siteOf(program, origin));
    }
    if (shapes.owners.containsKey(program.site(row.origin).module.position)) {
        return null;
    }
    const detail = "No native binding for " + row.name + ". Import its class from the .cs file explicitly.";
    return new Refusal("CSHARP_LINK", detail, siteOf(program, origin));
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
    for (let n: uint32 = 0; n < rowCount(selected.facts.demand); n += 1) {
        const item = rowAt(selected.facts.demand, n);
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
            const issue =
                fieldsOf(program, names, key) ??
                retained(program, selected, key, item.origin) ??
                unbound(shapes, key, item.origin);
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

function family(
    program: Program,
    layout: mut<Layout>,
    external: External,
    id: uint32,
    first: Supplier,
): Adapter | string {
    let chosen: Adapter | null = null;
    let nearest: Mismatch | null = null;
    let safety = "";
    for (let i: uint32 = 0; i <= first.alternatives.len(); i += 1) {
        const link: borrow<Supplier> = i === 0 ? first : first.alternatives[i - 1];
        const candidate = plainAdapter(program, layout, external, id, link);
        if (candidate === null) {
            continue;
        }
        if (is<Mismatch>(candidate)) {
            if (nearest === null || candidate.matched > nearest.matched) {
                nearest = candidate;
            }
            continue;
        }
        if (chosen !== null) {
            return "More than one CLR overload matches " + external.name + ".";
        }
        if (link.requiresUnsafe && external.rules.effects.condition === null) {
            safety = "RequiresUnsafe needs a caller safety obligation.";
        } else if (link.raw && !external.rules.effects.statedRequires) {
            safety = "A raw C# operation requires an explicit caller condition.";
        }
        chosen = move(candidate);
    }
    if (chosen === null) {
        const position = external.overload === 0 ? "" : ` (overload ${external.overload})`;
        const reason =
            nearest === null
                ? "Check the declared inputs and result against the supported native forms."
                : nearest.reason;
        return `Cannot link ${external.name}${position} in ${first.source.split(",")[0]}. ${reason}`;
    }
    if (!safety.isEmpty()) {
        return safety;
    }
    return move(chosen);
}

export function buildAdapters(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    names: OutputNames,
    bindings: Link[],
): Adapter[] | Refusal {
    let result: Adapter[] = [];
    let written = new Set<uint32>();
    for (const binding of bindings) {
        const key = binding.key;
        const external = program.external(key);
        const supplier = binding.supplier;
        if (external.rules.effects.foreign !== null) {
            let call = foreignAdapter(program, layout, external, key.position, names.images);
            if (call === null) {
                return new Refusal("CSHARP_LINK", "Cannot bind foreign operation " + external.name, binding.site);
            }
            adapterInputs(program, selected, layout.executor, call);
            layout.requests.adapter(call, binding.site);
            result.push(move(call));
            continue;
        }
        if (supplier === null) {
            let runtime = runtimeAdapter(program, selected, layout, external, key.position);
            if (runtime === null) {
                const role = external.rules.effects.runtime;
                return new Refusal(
                    "CSHARP_LINK",
                    "No checked C# binding for runtime operation " + (role === null ? external.name : role.key),
                    binding.site,
                );
            }
            adapterInputs(program, selected, layout.executor, runtime);
            layout.requests.adapter(runtime, binding.site);
            result.push(move(runtime));
            continue;
        }
        const link: borrow<Supplier> = names.suppliers[supplier];
        let adapter = family(program, layout, external, key.position, link);
        if (is<string>(adapter)) {
            return new Refusal("CSHARP_LINK", adapter, binding.site);
        }
        const output = adapter.result;
        const part = output.taskPart;
        if (part !== null) {
            const validates = part.keyword === "string" || output.conversion === "TextArrays" || output.extent !== null;
            if (validates && !adapter.executionMayFail) {
                return new Refusal(
                    "CSHARP_LINK",
                    `${external.name} needs failslater for result validation at delivery.`,
                    binding.site,
                );
            }
            if (part.foreign()) {
                return new Refusal(
                    "CSHARP_LINK",
                    external.rules.effects.closeMayFail
                        ? `${external.name} needs a transferable late release and a package delivery for disposal failure.`
                        : `${external.name} needs failsclose for disposal of an unclaimed owner.`,
                    binding.site,
                );
            }
        }
        adapterInputs(program, selected, layout.executor, adapter);
        layout.requests.adapter(adapter, binding.site);
        const first = layout.shapes.table.routines.operations.first(key);
        if (first === null) {
            result.push(move(adapter));
        } else if (written.insert(first)) {
            result.push(uniformAdapter(layout.shapes, external, first, adapter));
        }
    }
    return move(result);
}
