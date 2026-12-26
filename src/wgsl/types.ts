import { BodyList } from "../program/rows/body-list.js";
import type { Body } from "../core/bodies/body.js";
import type { SlotId } from "../core/storage/slot.js";
import { type Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { concat, decimal } from "./tree.js";
import type { Field } from "../core/storage/layout.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import { kindVoid, kindArray, kindUnion, kindAbsence } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { Layouts } from "./layout.js";
import { bits, narrow, scalar } from "./numbers.js";
import type { Profile } from "./profile.js";
import { Tree } from "./tree.js";

export class Types {
    readonly program: borrow<Program, program>;
    readonly profile: borrow<Profile, profile>;
    layouts: Layouts;
    environments: Uint32Vector;
    bodies: BodyList;
    declarations: Tree;
    constructor(program: Program, profile: Profile) {
        this.program = program;
        this.profile = profile;
        this.environments = zeros(rowCount(program.kernels.functions));
        this.bodies = new BodyList(program);
        this.layouts = new Layouts();
        this.declarations = new Tree(profile.budget);
    }

    slot(this: mut<Types>, instance: uint32, id: SlotId, type: TypeId, program: Program): string | null {
        const fixed = rowAt(this.program.kernels.devices, instance).values.lookup(id.position, 0);
        return fixed === null ? this.register(type) : this.environment(fixed, program);
    }

    private environment(this: mut<Types>, fixed: uint32, program: Program): string | null {
        const name = concat("Env", decimal(fixed));
        if (this.environments.at(fixed) === 2) return name;
        if (this.environments.at(fixed) === 1) return null;
        this.environments.replace(fixed, 1);
        const fn = rowAt(program.kernels.functions, fixed);
        const body: borrow<Body> = this.bodies.code(program, fn.body).body;
        let fields = "";
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const slot = body.rows.pool.at(body.captures, i);
            const nested = program.kernels.fixed(fn.bindings, slot);
            const type = nested === null ? this.register(body.rows.slots.at(slot).type) : this.environment(nested, program);
            if (type === null) return null;
            fields = concat(fields, concat(concat(concat("f", decimal(i)), ":"), concat(type, ",")));
        }
        if (fields === "") fields = "empty:u32,";
        this.declarations.line(null, concat(concat("struct ", name), concat(" { ", concat(fields, " }"))));
        this.environments.replace(fixed, 2);
        return name;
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
            return part === null ? null : concat(concat(concat(concat("array<", part), ", "), decimal(size)), ">");
        }
        if (kind.same(kindUnion) || this.program.rows.fieldsOf(type) !== null) return concat("T", decimal(type.position));
        return null;
    }

    register(this: mut<Types>, type: TypeId): string | null {
        if (this.program.types.kind(type).same(kindVoid)) return "";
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
                fields = concat(fields, concat(concat(concat(concat("f", decimal(j)), ":"), name), ","));
            }
            if (fields === "") fields = "empty:u32,";
            this.declarations.line(null, concat(concat(concat(concat("struct T", decimal(row.type.position)), " { "), fields), " }"));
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
        let code = concat(concat(concat(concat("fn decode", decimal(id)), "(p:u32) -> "), name), " {\n");
        if (native !== null) {
            if (native.decoder === "") return false;
            code = concat(code, concat(native.decoder, "\n"));
        } else if (row.encoding === "bits" || row.encoding === "boolean") {
            const mask = row.size === 1 ? "255u" : row.size === 2 ? "65535u" : "4294967295u";
            const value = concat(concat("read_captures(p, ", mask), ")");
            const cast = name === "bool" ? concat(concat("(", value), " != 0u)") : concat(concat(concat(concat("bitcast<", name), ">("), value), ")");
            code = concat(code, concat(concat("return ", narrow(name, bits(this.program.types.kind(row.type)), cast)), ";"));
        } else if (row.encoding === "absent") code = concat(code, "return 0u;");
        else {
            code = concat(code, concat(concat("var value: ", name), ";\n"));
            if (row.encoding === "union") code = concat(code, "value.tag = read_captures(p, 4294967295u);\n");
            for (let j: uint32 = 0; j < rowCount(row.members); j += 1) {
                const child = rowAt(row.members, j);
                const read = concat(concat(concat(concat("decode", decimal(child.layout)), "(p + "), decimal(child.offset)), "u)");
                if (row.encoding === "array") {
                    code = concat(code, concat(concat(concat(concat(concat(concat("for(var i = 0u; i < ", decimal(row.count)), "u; i++) { value[i] = decode"), decimal(child.layout)), "(p + i * "), decimal(row.stride)), "u); }\n"));
                } else if (row.encoding === "union") code = concat(code, concat(concat(concat(concat(concat(concat("if (value.tag == ", decimal(j)), "u) { value.f"), decimal(j)), " = "), read), "; }\n"));
                else code = concat(code, concat(concat(concat(concat("value.f", decimal(j)), " = "), read), ";\n"));
            }
            code = concat(code, "return value;");
        }
        this.declarations.line(null, concat(code, "\n}"));
        return true;
    }
}
