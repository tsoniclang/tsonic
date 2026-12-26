import type { Field } from "../core/storage/layout.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import { kindArray, kindUnion, kindAbsence } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { Layouts } from "./layout.js";
import { bits, narrow, scalar } from "./numbers.js";
import type { Profile } from "./profile.js";
import { Tree } from "./tree.js";

export class Types {
    readonly program: borrow<Program, program>;
    readonly profile: borrow<Profile, profile>;
    layouts: Layouts;
    declarations: Tree;
    constructor(program: Program, profile: Profile) {
        this.program = program;
        this.profile = profile;
        this.layouts = new Layouts();
        this.declarations = new Tree(profile.budget);
    }

    name(type: TypeId): string | null {
        const native = this.profile.find(type);
        if (native !== null) return native.name;
        const kind = this.program.types.kind(type);
        const simple = scalar(kind);
        if (simple !== null) return simple;
        if (kind.same(kindAbsence)) return "u32";
        if (kind.same(kindArray)) {
            const size = this.program.types.size(this.program.types.extent(type));
            if (size === null || size === 0) return null;
            const part = this.name(this.program.types.argument(type, 0));
            return part === null ? null : `array<${part}, ${size}>`;
        }
        if (kind.same(kindUnion) || this.program.rows.fieldsOf(type) !== null) return `T${type.position}`;
        return null;
    }

    register(this: mut<Types>, type: TypeId): string | null {
        const first = rowCount(this.layouts.rows);
        if (this.layouts.layout(this.program, type) === null) return null;
        for (let i = first; i < rowCount(this.layouts.rows); i += 1) {
            const row = rowAt(this.layouts.rows, i);
            if (row.encoding !== "record" && row.encoding !== "union") continue;
            let fields = row.encoding === "union" ? "tag:u32," : "";
            for (let j: uint32 = 0; j < rowCount(row.members); j += 1) {
                const item = rowAt(this.layouts.rows, rowAt(row.members, j).layout);
                const name = this.name(item.type);
                if (name === null) return null;
                fields += `f${j}:${name},`;
            }
            if (fields === "") fields = "empty:u32,";
            this.declarations.line(null, `struct T${row.type.position} { ${fields} }`);
        }
        return this.name(type);
    }

    field(type: TypeId, position: uint32): TypeId | null {
        const fields = this.program.rows.fieldsOf(type);
        if (fields === null || position >= fields.count) return null;
        return this.program.rows.fields.at(this.program.rows.pool.at<Field>(fields, position)).type;
    }

    // Each decoder receives a byte offset, including unaligned narrow elements.
    decoder(this: mut<Types>, id: uint32): boolean {
        const row = rowAt(this.layouts.rows, id);
        const name = this.name(row.type);
        if (name === null) return false;
        const native = this.profile.find(row.type);
        let code = `fn decode${id}(p:u32) -> ${name} {\n`;
        if (native !== null) {
            if (native.decoder === "") return false;
            code += native.decoder + "\n";
        } else if (row.encoding === "bits" || row.encoding === "boolean") {
            const mask = row.size === 1 ? "255u" : row.size === 2 ? "65535u" : "4294967295u";
            const value = `read_captures(p, ${mask})`;
            const cast = name === "bool" ? `(${value} != 0u)` : `bitcast<${name}>(${value})`;
            code += "return " + narrow(name, bits(this.program.types.kind(row.type)), cast) + ";";
        } else if (row.encoding === "absent") code += "return 0u;";
        else {
            code += `var value: ${name};\n`;
            if (row.encoding === "union") code += "value.tag = read_captures(p, 4294967295u);\n";
            for (let j: uint32 = 0; j < rowCount(row.members); j += 1) {
                const child = rowAt(row.members, j);
                const read = `decode${child.layout}(p + ${child.offset}u)`;
                if (row.encoding === "array") {
                    code += `for(var i = 0u; i < ${row.count}u; i++) { value[i] = decode${child.layout}(p + i * ${row.stride}u); }\n`;
                } else if (row.encoding === "union") code += `if (value.tag == ${j}u) { value.f${j} = ${read}; }\n`;
                else code += `value.f${j} = ${read};\n`;
            }
            code += "return value;";
        }
        this.declarations.line(null, code + "\n}");
        return true;
    }
}
