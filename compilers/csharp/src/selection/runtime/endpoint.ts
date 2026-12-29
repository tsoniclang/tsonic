import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { ClassLayout } from "@core/storage/layout";
import { Refusal } from "@program/targets/refusal";
import type { Link } from "../names.js";
import type { Layout } from "../../layout/layout.js";
import { clrHandle } from "../../layout/class.js";
import { armTag, tagged } from "../../layout/union.js";
import { assemblyInstance } from "../../layout/platform.js";
import type { Adapter } from "../../tree/binding.js";

function firstInput(program: Program, row: External): TypeId {
    return program.input(program.at(row.signature.inputs, 0)).type;
}

function nativeType(program: Program, layout: Layout, id: TypeId): string {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null || !clrHandle(program, id)) {
        return "";
    }
    if (program.module(program.site(row.origin).module).packageInstance !== assemblyInstance) {
        return "";
    }
    const key = row.form.external;
    if (key === null) {
        return "";
    }
    return layout.shapes.declarations.get(key) ?? "";
}

const fileType = "Microsoft.Win32.SafeHandles.SafeFileHandle";
const socketType = "System.Net.Sockets.Socket";

export function endpointPayload(program: Program, layout: Layout, row: External, adapter: mut<Adapter>): boolean {
    const type = adapter.name === "io.file" ? row.signature.result : firstInput(program, row);
    if (!tagged(program, type)) {
        const name = nativeType(program, layout, type);
        return name === fileType || name === socketType;
    }
    let socket: uint32 = 0;
    let file: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const name = nativeType(program, layout, arm);
        if (name === socketType && socket === 0) {
            socket = armTag(program, arm);
        } else if (name === fileType && file === 0) {
            file = armTag(program, arm);
        } else {
            return false;
        }
    }
    if (socket === 0 || file === 0) {
        return false;
    }
    adapter.values.push(socket);
    adapter.values.push(file);
    return true;
}

function samePayload(table: mut<Map<uint32, TypeId>>, owner: TypeId, type: TypeId): boolean {
    const found = table.get(owner.position);
    if (found !== null) {
        return found.same(type);
    }
    table.set(owner.position, type);
    return true;
}

// Match typed loans before reducing all endpoints to the CLR handle carrier.
// Adoption and projection are free functions, linked through io.acquire.
export function endpointLinks(program: Program, layout: Layout, bindings: Link[]): Refusal | null {
    let inputs = new Map<uint32, TypeId>();
    let outputs = new Map<uint32, TypeId>();
    let standards = new Set<uint32>();
    for (const binding of bindings) {
        const row = program.external(binding.key);
        const key = row.rules.effects.runtime ?? "";
        if (key === "io.standard") {
            standards.insert(row.signature.result.position);
        }
        if (key === "io.adopt" && !samePayload(inputs, row.signature.result, firstInput(program, row))) {
            return new Refusal("CSHARP_LINK", "Endpoint adoption needs one closed resource type.", binding.site);
        }
        if (key === "io.file" && !samePayload(outputs, firstInput(program, row), row.signature.result)) {
            return new Refusal("CSHARP_LINK", "A lease must project one closed resource type.", binding.site);
        }
    }
    for (const binding of bindings) {
        const row = program.external(binding.key);
        const owner = row.application.owner;
        if ((row.rules.effects.runtime ?? "") !== "io.acquire" || owner === null) {
            continue;
        }
        const result = outputs.get(row.signature.result.position);
        if (result === null) {
            continue;
        }
        const input = inputs.get(owner.position);
        if (input !== null && !input.same(result)) {
            return new Refusal("CSHARP_LINK", "The leased resource differs from the adopted resource.", binding.site);
        }
        if (
            standards.contains(owner.position) &&
            !tagged(program, result) &&
            nativeType(program, layout, result) !== fileType
        ) {
            return new Refusal("CSHARP_LINK", "A standard endpoint must admit SafeFileHandle.", binding.site);
        }
    }
    return null;
}
