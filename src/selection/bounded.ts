import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { ClassLayout } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import { kindCallable, kindGuard, kindMutex, kindVoid } from "@types/domains/domains";
import { boundExclusiveGuard, boundFresh, boundReceiver } from "@source/external";
import { platformOwner } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { qualified } from "../layout/platform.js";
import { Adapter, Transport } from "../tree/binding.js";
import type { Supplier } from "./names.js";

export function providerCall(program: Program, row: External, link: Supplier): boolean {
    for (const form of link.forms) {
        if (form === "Fresh" || form === "Receiver" || form === "Mutex" || form === "ExclusiveGuard") return true;
    }
    const owner = row.application.owner;
    return link.instance && owner !== null && platformOwner(program, owner);
}

function definition(program: Program, layout: Layout, id: TypeId): string | null {
    if (!platformOwner(program, id)) return null;
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null) return null;
    const key = row.form.external;
    return key === null ? null : layout.shapes.declarations.get(key);
}

// These generic arguments describe storage, not marshalled CLR values.
// Use the same closed representation on the factory and the instance.
function instanceName(program: Program, layout: mut<Layout>, id: TypeId, owner: string): string | null {
    const parts = owner.split("\u0060");
    const name = qualified(parts[0]);
    if (name === null) return null;
    const count = program.types.argumentCount(id);
    if (count === 0 && parts.count === 1) return "global::" + name;
    if (count !== 1 || parts.count !== 2 || parts[1] !== "1") return null;
    const part = layout.select(program, program.types.argument(id, 0));
    return part === null ? null : `global::${name}<${part.keyword}>`;
}

function callback(program: Program, layout: mut<Layout>, row: External, i: uint32, slot: mut<Transport>): string | null {
    const input = program.input(program.at(row.signature.inputs, i));
    const id = input.type;
    const bound = row.rules.input(i).bound;
    if (bound === null || !program.types.kind(id).same(kindCallable) ||
        !program.types.kind(program.types.resultType(id)).same(kindVoid)) return null;
    slot.callback = id.position;
    if (slot.conversion === "Receiver") {
        if (!bound.same(boundReceiver) || !input.content.owned() || !row.signature.receiver ||
            program.types.parameterCount(id) !== 0) return null;
        return "Tsonic.Native.BoundedJob";
    }
    if (!bound.same(boundFresh) || !input.content.read() || program.types.parameterCount(id) !== 1 ||
        !program.types.parameterAccess(id, 0).read()) return null;
    const token = program.types.parameterType(id, 0);
    const name = definition(program, layout, token);
    if (name === null || program.types.argumentCount(token) !== 0) return null;
    const spelling = instanceName(program, layout, token, name);
    if (spelling === null) return null;
    slot.native = spelling;
    slot.mode = "in ";
    return "Tsonic.Native.ScopeBody\u00601<" + name + ">";
}

function parameter(program: Program, layout: mut<Layout>, row: External, i: uint32, slot: mut<Transport>): string | null {
    if (slot.conversion === "Fresh" || slot.conversion === "Receiver") return callback(program, layout, row, i, slot);
    const input = program.input(program.at(row.signature.inputs, i));
    const kind = program.types.kind(input.type);
    const bound = row.rules.input(i).bound;
    if (slot.conversion === "Mutex" && kind.same(kindMutex) && input.content.read() && bound === null) {
        const args = row.application.actuals;
        if (args.count !== 1 || !program.at(args, 0).same(program.types.argument(input.type, 0))) return null;
        slot.mode = "in ";
        return "Tsonic.Native.Mutex\u00601<M0>";
    }
    if (slot.conversion === "ExclusiveGuard" && kind.same(kindGuard) && input.content.mutable() &&
        bound !== null && bound.same(boundExclusiveGuard)) {
        const owner = row.application.owner;
        if (owner === null || program.types.argumentCount(owner) !== 1 ||
            !program.types.argument(owner, 0).same(program.types.argument(input.type, 0))) return null;
        slot.mode = "ref ";
        return "Tsonic.Native.Guard\u00601<T0>";
    }
    return null;
}

function inputs(program: Program, layout: mut<Layout>, row: External, link: Supplier, adapter: mut<Adapter>): string | null {
    const sig = row.signature;
    if (sig.inputs.count !== link.forms.count) return null;
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const type = layout.select(program, input.type);
        if (type === null) return null;
        let slot = new Transport(type, type, 0, type.keyword);
        slot.conversion = link.forms[i];
        if (i === 0 && link.instance) {
            const owner = definition(program, layout, input.type);
            if (!input.content.read() || owner === null || owner !== link.owner) return null;
            const name = instanceName(program, layout, input.type, link.owner);
            if (name === null) return null;
            slot.native = name;
            slot.mode = "in ";
        } else {
            const token = parameter(program, layout, row, i, slot);
            if (token === null) return null;
            types.add(token);
        }
        adapter.inputs.add(slot);
    }
    return types.join(",");
}

export function providerAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32, link: Supplier): Adapter | null {
    const signature = link.signature;
    if (signature === null || link.id !== row.rules.id || link.access !== "method" || link.exclusive || link.omitted !== 0 ||
        link.fixed.count !== 0 || link.outputs.count !== 0) return null;
    const result = row.signature.result;
    const type = layout.select(program, result);
    if (type === null) return null;
    const args = row.application.actuals;
    let returns = "System.Void";
    let name = link.name;
    let convention = link.instance ? "32/0" : "0/0";
    if (!link.instance) {
        const owner = qualified(link.owner);
        if (owner === null) return null;
        name = "global::" + owner + "." + name;
    }
    if (args.count !== 0) {
        if (link.resultForm !== "owner" || link.instance || args.count !== 1 || program.types.argumentCount(result) !== 1 ||
            !program.types.argument(result, 0).same(program.at(args, 0))) return null;
        const payload = layout.select(program, program.at(args, 0));
        const owner = definition(program, layout, result);
        if (payload === null || owner === null) return null;
        name += "<" + payload.keyword + ">";
        convention = "16/1";
        returns = owner + "<M0>";
    } else if (!program.types.kind(result).same(kindVoid)) return null;
    const output = new Transport(type, type, 0, type.keyword);
    let adapter = new Adapter(id, name, output, row.rules.effects.mayFail, row.rules.effects.executionMayFail);
    adapter.access = link.instance ? "instance:method" : "method";
    const types = inputs(program, layout, row, link, adapter);
    if (types === null || signature !== convention + "(" + types + "):" + returns) return null;
    return move(adapter);
}
