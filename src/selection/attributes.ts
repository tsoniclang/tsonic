import { needsAddress } from "./properties.js";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import { type Attribute as Request, attrField, attrClass, attrRecord, attrParameter, attrConstructor, attrAlign, attrInline, attrDeprecated } from "@program/rows/attributes";
import { type Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { InstanceKey } from "@core/storage/key";
import type { Layout } from "../layout/layout.js";
import { fieldAt, fieldRun } from "../layout/class.js";
import { plainType } from "../layout/shape.js";
import { Argument, Attribute, Deprecation } from "../tree/attribute.js";
import { Literal } from "../tree/expression.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { CSharpOptions } from "./options.js";

// Never print an unvalidated metadata spelling as C# syntax.
function identifier(name: string): boolean {
    let first = true;
    for (const code of name) {
        if (code !== 95 && !(code >= 65 && code <= 90) && !(code >= 97 && code <= 122) &&
            (first || code < 48 || code > 57)) return false;
        first = false;
    }
    return !first;
}

function qualified(name: string): string | null {
    let pieces: string[] = [];
    for (const part of name.split(".")) {
        if (!identifier(part)) return null;
        pieces.add("@" + part);
    }
    return pieces.join(".");
}

function build(program: Program, options: CSharpOptions, row: Request, index: uint32 | null): Attribute | null {
    const core = row.core;
    let name = row.marker;
    if (core === null) {
        const owner = options.markers.get(row.marker);
        if (owner === null) return null;
        const target = qualified(owner);
        if (target === null) return null;
        name = target;
        if (row.place.same(attrConstructor)) return null;
        if (row.place.same(attrClass) && (options.sites[row.marker] & 8) === 0) return null;
    } else {
        if (!core.same(attrInline) && !core.same(attrDeprecated)) return null;
        name = core.name;
    }
    let result = new Attribute(index, name);
    for (let i: uint32 = 0; i < row.count; i += 1) {
        const argument = program.attributes.argument(row, i);
        if (!argument.name.isEmpty && !identifier(argument.name)) return null;
        const value = argument.value;
        if (is<string>(value)) result.arguments.add(new Argument(argument.name, value));
        else {
            const type = plainType(value.kind);
            if (type === null || type.small()) return null;
            result.arguments.add(new Argument(argument.name, new Literal(type, value.bits.high, value.bits.low)));
        }
    }
    return move(result);
}

function methods(program: Program, options: CSharpOptions, row: Request, tree: mut<Tree>): boolean {
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) {
        const method = tree.methods[i].method;
        if (method >= program.rows.instances.count()) continue;
        const source = program.rows.instances.at(new Id<InstanceKey>(method));
        if (!source.origin.node.same(row.subject.node)) continue;
        let index = row.parameter;
        if (index !== null && source.signature.receiver) index += 1;
        const result = build(program, options, row, index);
        if (result === null) return false;
        tree.methods[i].attributes.add(move(result));
    }
    return true;
}

class Subjects {
    readonly layout: borrow<Layout, layout>;
    readonly tree: borrow<Tree, tree>;

    constructor(layout: Layout, tree: Tree) {
        this.layout = layout;
        this.tree = tree;
    }
}

function declarations(program: Program, options: CSharpOptions, row: Request, subjects: Subjects, types: mut<Struct[]>): boolean {
    const layout: borrow<Layout> = subjects.layout;
    for (let i: uint32 = 0; i < layout.structs.count; i += 1) {
        const type = layout.structs[i];
        const source = program.rows.classLayout(type);
        if (source === null) continue;
        let index: uint32 | null = null;
        if (row.place.same(attrField)) {
            const fields = fieldRun(program, type);
            for (let f: uint32 = 0; f < fields.count; f += 1) {
                const origin = fieldAt(program, type, f).origin;
                if (origin !== null && origin.node.same(row.subject.node)) index = f;
            }
            if (index === null) continue;
            if (row.library && !options.sites.has(row.marker)) return false;
            if (row.library && (options.sites[row.marker] & 128) === 0) {
                if (types[i].properties.has(index)) return false;
                types[i].fieldsOnly.add(index);
            }
            if (row.library && (options.sites[row.marker] & 256) === 0) {
                if (types[i].fieldsOnly.has(index)) return false;
                const physical = types[i].fields[index];
                if (physical.storage() || physical.erased || physical.address || needsAddress(program, subjects.tree, type, index)) return false;
                types[i].properties.add(index);
            }
        } else if (!source.origin.node.same(row.subject.node)) continue;
        const result = build(program, options, row, index);
        if (result === null) return false;
        types[i].attributes.add(move(result));
    }
    return true;
}

export function applyAttributes(program: Program, options: CSharpOptions, layout: Layout, tree: mut<Tree>, types: mut<Struct[]>): Refusal | null {
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const row = program.attributes.at(i);
        const core = row.core;
        if (core !== null && core.same(attrAlign) && program.attributes.alignment(row) === 1) continue;
        const member = row.place.same(attrField) && !row.member.isEmpty;
        if (core !== null && core.same(attrDeprecated) && (member || row.place.same(attrRecord) || row.place.same(attrParameter))) {
            const label = row.member.isEmpty ? row.label : row.label + "." + row.member;
            tree.notes.add(new Deprecation(label, program.attributes.text(row)));
            continue;
        }
        if (member) {
            return unsupported("CSHARP", "attribute on a structural record member", siteOf(program, row.site));
        }
        const shape = row.place.same(attrClass) || row.place.same(attrField);
        const ok = shape ? declarations(program, options, row, new Subjects(layout, tree), types) :
            !row.place.same(attrRecord) && methods(program, options, row, tree);
        if (!ok) return unsupported("CSHARP", "attribute " + row.marker + " on " + row.place.name, siteOf(program, row.site));
    }
    return null;
}
