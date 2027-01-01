import { Aggregate } from "../tree/expression.js";
import { Host, Ordinary } from "@program/targets/control/bodies";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Routine } from "../tree/routine.js";
import type { Facts } from "@program/targets/selection/facts";
import type { ClassLayout } from "@core/storage/layout";
import { identifier, qualified } from "../layout/platform.js";
import { needsAddress } from "./public/properties.js";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import {
    type Attribute as Request,
    attrField,
    attrClass,
    attrRecord,
    attrParameter,
    attrConstructor,
    attrPacked,
    attrAlign,
    attrCname,
    attrInline,
    attrDeprecated,
} from "@program/rows/attributes";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { InstanceKey } from "@core/storage/key";
import type { Layout } from "../layout/layout.js";
import { fieldAt, fieldRun, ownStruct } from "../layout/class.js";
import { scalarLiteral } from "../layout/shape.js";
import { Argument, Attribute, Deprecation } from "../tree/attribute.js";
import { packedTypes } from "./packed.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { CSharpOptions } from "./options.js";

function build(program: Program, options: CSharpOptions, row: Request, index: uint32 | null): Attribute | null {
    const core = row.core;
    let name = row.marker;
    if (core === null) {
        const owner = options.markers.get(row.marker);
        if (owner === null) {
            return null;
        }
        const target = qualified(owner);
        if (target === null) {
            return null;
        }
        name = target;
        if (row.place.same(attrConstructor)) {
            return null;
        }
        if (row.place.same(attrClass) && (options.sites[row.marker] & 8) === 0) {
            return null;
        }
    } else {
        if (!core.same(attrInline) && !core.same(attrDeprecated)) {
            return null;
        }
        name = core.name;
    }
    let result = new Attribute(index, name);
    for (let i: uint32 = 0; i < row.count; i += 1) {
        const argument = program.attributes.argument(row, i);
        if (!argument.name.isEmpty() && !identifier(argument.name)) {
            return null;
        }
        const value = argument.value;
        if (is<string>(value)) {
            result.arguments.push(new Argument(argument.name, value));
        } else {
            const literal = scalarLiteral(value);
            if (literal === null || literal.type.small()) {
                return null;
            }
            result.arguments.push(new Argument(argument.name, literal));
        }
    }
    return move(result);
}

function scalarAbi(name: string): boolean {
    return (
        name === "bool" ||
        name === "sbyte" ||
        name === "byte" ||
        name === "short" ||
        name === "ushort" ||
        name === "int" ||
        name === "uint" ||
        name === "long" ||
        name === "ulong" ||
        name === "float" ||
        name === "double"
    );
}

// Only a selected library entry survives a NativeAOT library publish.
// A C caller has neither an exception channel nor a dispatcher.
function symbol(program: Program, layout: mut<Layout>, row: Request, method: mut<Routine>): boolean {
    if (program.main !== null || method.symbol !== null) {
        return false;
    }
    const facts: borrow<Facts> = layout.shapes.selected.facts;
    let entry = false;
    for (let i: uint32 = 0; i < rowCount(facts.entries); i += 1) {
        if (facts.bodies.instance(rowAt(facts.entries, i).instance) === method.method) {
            entry = true;
            break;
        }
    }
    const body = layout.shapes.selected.body(method.method, new Host());
    if (
        !entry ||
        !method.executor.isEmpty() ||
        facts.needsProgramThread(method.method) ||
        method.fallible ||
        !is<Ordinary>(body.form)
    ) {
        return false;
    }
    if (method.result.keyword !== "void" && !scalarAbi(method.result.keyword)) {
        return false;
    }
    for (const slot of method.inputs) {
        const input = method.variables[slot];
        if (input.mode === "ref " || !scalarAbi(input.type.keyword)) {
            return false;
        }
    }
    const text = program.attributes.text(row);
    if (!layout.symbols.insert(text)) {
        return false;
    }
    method.symbol = text;
    return true;
}

export function methodAttributes(
    program: Program,
    options: CSharpOptions,
    layout: mut<Layout>,
    method: mut<Routine>,
): Refusal | null {
    if (method.method >= program.instances()) {
        return null;
    }
    const instance = program.instance(new Id<InstanceKey>(method.method));
    const count = rowCount(layout.shapes.selected.facts.attributes);
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = rowAt(layout.shapes.selected.facts.attributes, i);
        const row = program.attributes.at(id);
        if (!instance.origin.node.same(row.subject.node)) {
            continue;
        }
        const core = row.core;
        if (core !== null && core.same(attrCname)) {
            if (!layout.named.contains(id) && symbol(program, layout, row, method)) {
                layout.named.insert(id);
            }
            continue;
        }
        if (
            row.place.same(attrClass) ||
            row.place.same(attrRecord) ||
            row.place.same(attrField) ||
            (core !== null && core.same(attrDeprecated) && row.place.same(attrParameter))
        ) {
            continue;
        }
        let index = row.parameter;
        // Only a suspending method lists its receiver among the inputs.
        const receiver = method.receiver;
        if (index !== null && receiver !== null && method.inputs.len() !== 0 && method.inputs[0] === receiver) {
            index += 1;
        }
        const result = build(program, options, row, index);
        if (result === null) {
            return new Refusal(
                "CSHARP_ATTRIBUTE",
                `${row.label} has no compatible CLR ${row.place.name} for ${row.marker}.`,
                siteOf(program, row.site),
            );
        }
        method.attributes.push(move(result));
    }
    return null;
}

// Sequential CLR fields force at least their own alignment on an
// inline product and its stride. Never infer stronger alignment from size.
function aligned(type: Struct, bytes: uint32): boolean {
    if (bytes === 1) {
        return true;
    }
    if (bytes > 8) {
        return false;
    }
    if (type.type.separate) {
        return true;
    }
    for (const field of type.fields) {
        if (field.address || field.indirect) {
            return true;
        }
        const name = field.keyword;
        if (name === "long" || name === "ulong" || name === "double") {
            return true;
        }
        if (bytes <= 4 && (name === "int" || name === "uint" || name === "float")) {
            return true;
        }
        if (bytes === 2 && (name === "short" || name === "ushort" || field.small())) {
            return true;
        }
    }
    return false;
}

function declarations(
    program: Program,
    options: CSharpOptions,
    row: Request,
    layout: Layout,
    types: mut<Struct[]>,
): boolean {
    for (let i: uint32 = 0; i < layout.structs.len(); i += 1) {
        const type = layout.structs[i];
        const source: borrow<ClassLayout | null> = program.classLayout(type);
        if (source === null) {
            continue;
        }
        let index: uint32 | null = null;
        if (row.place.same(attrField)) {
            const fields = fieldRun(program, type);
            for (let f: uint32 = 0; f < fields.count; f += 1) {
                const origin = fieldAt(program, type, f).origin;
                if (origin !== null && origin.node.same(row.subject.node)) {
                    index = f;
                }
            }
            if (index === null) {
                continue;
            }
            if (row.library && !options.sites.containsKey(row.marker)) {
                return false;
            }
            if (row.library && (options.sites[row.marker] & 128) === 0) {
                if (types[i].properties.contains(index)) {
                    return false;
                }
                types[i].fieldsOnly.insert(index);
            }
            if (row.library && (options.sites[row.marker] & 256) === 0) {
                if (types[i].fieldsOnly.contains(index)) {
                    return false;
                }
                if (types[i].type.separate) {
                    return false;
                }
                {
                    const physical = types[i].fields[index];
                    if (physical.storage() || physical.address || needsAddress(layout, type, index)) {
                        return false;
                    }
                }
                types[i].properties.insert(index);
            }
        } else if (!source.origin.node.same(row.subject.node)) {
            continue;
        }
        const marker = row.core;
        if (marker !== null && marker.same(attrPacked)) {
            if (program.packed(type) === null) {
                return false;
            }
            continue;
        }
        if (marker !== null && marker.same(attrAlign)) {
            if (program.packed(type) !== null) {
                continue;
            }
            const bytes = program.attributes.alignment(row);
            if (!source.form.reference && !aligned(types[i], bytes)) {
                if (bytes > 8) {
                    return false;
                }
                types[i].alignment = bytes;
            }
            continue;
        }
        const result = build(program, options, row, index);
        if (result === null) {
            return false;
        }
        types[i].attributes.push(move(result));
    }
    return true;
}

// A type argument can be present in the program even when no body
// produces a value of its type, for example the element of an empty list.
function argumentProperties(layout: Layout, tree: Tree, types: mut<Struct[]>): void {
    let direct = new Set<string>();
    for (const method of tree.methods) {
        const receiver = method.receiver;
        if (method.constructs && receiver !== null) {
            direct.insert(method.variables[receiver].type.keyword);
        }
        for (const expression of method.expressions) {
            if (is<Aggregate>(expression)) {
                direct.insert(expression.type.keyword);
            }
        }
    }
    for (const constant of tree.constants) {
        direct.insert(constant.type.keyword);
    }
    for (let i: uint32 = 0; i < types.len(); i += 1) {
        const type = layout.structs[i];
        const item: borrow<Struct> = types[i];
        if (
            direct.contains(item.type.keyword) ||
            item.duplicate ||
            item.definition !== item.type.keyword ||
            item.tags.len() !== 0 ||
            item.attributes.len() !== 0 ||
            item.alignment > 1 ||
            item.type.separate ||
            item.type.indirect ||
            item.placement !== null ||
            layout.shapes.table.addressed.inline.contains(type.position) ||
            layout.shapes.table.addressed.elements.contains(type.position)
        ) {
            continue;
        }
        for (let j: uint32 = 0; j < types[i].fields.len(); j += 1) {
            const part = types[i].fields[j];
            if (j < fieldRun(layout.shapes.program, type).count) {
                const field = fieldAt(layout.shapes.program, type, j);
                if (field.content.owned() && layout.releasing.has(field.type)) {
                    continue;
                }
            }
            if (
                (part.scalar ||
                    part.keyword === "global::Tsonic.Runtime.Managed" ||
                    (!part.borrowed &&
                        !part.separate &&
                        part.listForm.isEmpty() &&
                        j < fieldRun(layout.shapes.program, type).count &&
                        ownStruct(layout.shapes.program, fieldAt(layout.shapes.program, type, j).type))) &&
                !part.cell &&
                !part.address &&
                !part.storage() &&
                !types[i].fieldsOnly.contains(j) &&
                !needsAddress(layout, type, j)
            ) {
                types[i].properties.insert(j);
            }
        }
    }
}

export function applyAttributes(
    program: Program,
    options: CSharpOptions,
    layout: Layout,
    tree: mut<Tree>,
    types: mut<Struct[]>,
): Refusal | null {
    const requests: borrow<List<uint32>> = layout.shapes.selected.facts.attributes;
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const row = program.attributes.at(rowAt(requests, i));
        const core = row.core;
        if (core !== null && core.same(attrCname)) {
            if (layout.named.contains(rowAt(requests, i))) {
                continue;
            }
            return new Refusal(
                "CSHARP_ATTRIBUTE",
                `cname on ${row.label} needs a selected nonfailing synchronous library function with C scalar parameters and a scalar or void result. Text has no C length or ownership contract. Export a scalar bridge.`,
                siteOf(program, row.site),
            );
        }
        if (core !== null && core.same(attrAlign)) {
            const bytes = program.attributes.alignment(row);
            if (bytes === 1) {
                continue;
            }
            if (bytes > 8) {
                return new Refusal(
                    "CSHARP_ATTRIBUTE",
                    `The CLR cannot guarantee ${bytes}-byte alignment for managed storage of ${row.label}.`,
                    siteOf(program, row.site),
                );
            }
        }
        const member = row.place.same(attrField) && !row.member.isEmpty();
        if (
            core !== null &&
            core.same(attrDeprecated) &&
            (member || row.place.same(attrRecord) || row.place.same(attrParameter))
        ) {
            const label = row.member.isEmpty() ? row.label : row.label + "." + row.member;
            tree.notes.push(new Deprecation(label, program.attributes.text(row)));
            continue;
        }
        if (member) {
            return new Refusal(
                "CSHARP_ATTRIBUTE",
                `${row.label}.${row.member} shares its CLR field with structurally equal records. Put ${row.marker} on a field of a named class.`,
                siteOf(program, row.site),
            );
        }
        const shape = row.place.same(attrClass) || row.place.same(attrField);
        const ok = shape ? declarations(program, options, row, layout, types) : !row.place.same(attrRecord);
        if (!ok) {
            const why = row.place.same(attrRecord)
                ? "has no distinct CLR type"
                : "has no compatible CLR " + row.place.name;
            return new Refusal(
                "CSHARP_ATTRIBUTE",
                `${row.label} ${why} for ${row.marker}. Use a named class and a supported attribute target.`,
                siteOf(program, row.site),
            );
        }
    }
    const problem = packedTypes(program, layout, types);
    if (problem === null) {
        argumentProperties(layout, tree, types);
    }
    return problem;
}
