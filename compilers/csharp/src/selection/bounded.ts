import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { ClassLayout } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import { kindCallable, kindVoid } from "@types/domains/domains";
import { boundFresh, boundReceiver } from "@source/external";
import { optionalPayload } from "@program/types/type-contents";
import { armTag } from "../layout/union.js";
import { Name, constructed, close, clrField } from "./signature.js";
import { callback as delegate } from "./delegate.js";
import { errorInput, metadata, transport } from "./arguments.js";
import { resultType } from "../layout/loan.js";
import { clrHandle, platformOwner, storedHandle } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { qualified } from "../layout/platform.js";
import { Adapter, Transport } from "../tree/binding.js";
import type { Supplier } from "./names.js";
import { structOwner } from "../layout/shape.js";

export function providerCall(program: Program, row: External, link: Supplier): boolean {
    for (const form of link.forms) {
        if (form === "Fresh" || form === "Receiver") {
            return true;
        }
    }
    for (let i: uint32 = 0; i < row.signature.inputs.count; i += 1) {
        if (platformOwner(program, program.input(program.at(row.signature.inputs, i)).type)) {
            return true;
        }
    }
    // A job for a worker or for a scope has its own native form, also without a platform type beside it.
    for (let i: uint32 = 0; i < row.rules.parameterCount(); i += 1) {
        if (row.rules.parameter(i).executor !== null) {
            return true;
        }
    }
    const owner = row.application.owner;
    if (
        row.rules.effects.needsExecutor ||
        platformOwner(program, optionalPayload(program, row.signature.result) ?? row.signature.result) ||
        (row.signature.content.read() && clrHandle(program, row.signature.result))
    ) {
        return true;
    }
    return owner !== null && platformOwner(program, owner);
}

function definition(program: Program, layout: Layout, id: TypeId): string | null {
    if (!platformOwner(program, id) && !storedHandle(program, id) && !clrHandle(program, id)) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null) {
        return null;
    }
    const key = row.form.external;
    return key === null ? null : layout.shapes.declarations.get(key);
}

// The hidden reference borrows the selected driver class. Only a source
// value has the Foreign wrapper that owns disposal.
export function executorClass(program: Program, layout: Layout): string | null {
    const id = layout.shapes.selected.facts.driver.executor;
    if (id === null || program.types.argumentCount(id) !== 0) {
        return null;
    }
    const raw = definition(program, layout, id);
    const name = raw === null ? null : qualified(raw);
    return name === null ? null : "global::" + name;
}

// Close both the inspected signature and the emitted call with the
// physical types stored by the supplier, including non-CLR records.
function argumentsOf(program: Program, layout: mut<Layout>, row: External, owner: TypeId | null): Name[] | null {
    let names: Name[] = [];
    const actuals = row.application.actuals;
    const count = owner === null ? actuals.count : program.types.argumentCount(owner);
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = owner === null ? program.at(actuals, i) : program.types.argument(owner, i);
        const part = layout.select(program, id);
        if (part === null || part.view || part.address || part.keyword === "void") {
            return null;
        }
        const scalar = transport(program, id);
        const token = scalar === null || !scalar.scalar ? part.keyword : metadata(scalar);
        names.push(new Name(token, part.keyword));
    }
    return move(names);
}

function instanceName(program: Program, layout: mut<Layout>, row: External, id: TypeId): Name | null {
    const name = definition(program, layout, id);
    if (name === null) {
        return null;
    }
    const args = argumentsOf(program, layout, row, id);
    return args === null ? null : constructed(name, args);
}

function callback(
    program: Program,
    layout: mut<Layout>,
    row: External,
    i: uint32,
    slot: mut<Transport>,
): string | null {
    const input = program.input(program.at(row.signature.inputs, i));
    const id = input.type;
    const bound = row.rules.input(i).bound;
    if (
        bound === null ||
        !program.types.kind(id).same(kindCallable) ||
        !program.types.kind(program.types.resultType(id)).same(kindVoid)
    ) {
        return null;
    }
    slot.callback = id.position;
    if (slot.conversion === "Receiver") {
        if (
            !bound.same(boundReceiver) ||
            !input.content.owned() ||
            !row.signature.receiver ||
            program.types.parameterCount(id) !== 0
        ) {
            return null;
        }
        return "Tsonic.Native.BoundedJob";
    }
    if (
        !bound.same(boundFresh) ||
        !input.content.read() ||
        program.types.parameterCount(id) !== 1 ||
        !program.types.parameterAccess(id, 0).read()
    ) {
        return null;
    }
    const token = program.types.parameterType(id, 0);
    const name = definition(program, layout, token);
    if (name === null || program.types.argumentCount(token) !== 0) {
        return null;
    }
    const spelling = instanceName(program, layout, row, token);
    if (spelling === null) {
        return null;
    }
    slot.native = spelling.spelling;
    slot.mode = "in ";
    return "Tsonic.Native.ScopeBody\u00601<" + name + ">";
}

function action(program: Program, layout: mut<Layout>, row: External, i: uint32, adapter: mut<Adapter>): string | null {
    const input = program.input(program.at(row.signature.inputs, i));
    const id = input.type;
    const rule = row.rules.input(i);
    if (
        !input.content.owned() ||
        program.types.parameterCount(id) !== 0 ||
        !program.types.kind(program.types.resultType(id)).same(kindVoid)
    ) {
        return null;
    }
    let slot = delegate(program, layout, id, input.content, rule);
    if (slot === null) {
        return null;
    }
    const entry = rule.executor;
    let name = "System.Action";
    if (entry !== null && !entry.fresh) {
        const owner = row.application.owner;
        const executor = layout.shapes.selected.facts.driver.executor;
        if (executor === null) {
            return null;
        }
        // A kept action gets the executor from the scope that retires it, an entry from its receiver.
        if (!slot.retained && (!row.signature.receiver || owner === null || !owner.same(executor))) {
            return null;
        }
        const caller = definition(program, layout, executor);
        if (caller === null) {
            return null;
        }
        name += "\u00601<" + caller + ">";
    }
    adapter.inputs.push(move(slot));
    return name;
}

function parameter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    i: uint32,
    adapter: mut<Adapter>,
): string | null {
    const input = program.input(program.at(row.signature.inputs, i));
    const id = input.type;
    if (program.types.kind(id).same(kindCallable)) {
        return action(program, layout, row, i, adapter);
    }
    const isReceiver = i === 0 && row.signature.receiver;
    const error = isReceiver ? null : errorInput(program, layout, id, input.content);
    if (error !== null) {
        const token = error.native;
        adapter.inputs.push(error);
        return token;
    }
    if (clrHandle(program, id)) {
        const handle = clrField(program, layout, id, input.content);
        if (handle === null || input.content.mutable()) {
            return null;
        }
        const token = handle.native;
        adapter.inputs.push(handle);
        return token;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    let slot = new Transport(type, type, 0, type.keyword);
    const owner = instanceName(program, layout, row, id);
    if (owner !== null) {
        const receiver = row.application.owner;
        if (isReceiver && (receiver === null || !receiver.same(id))) {
            return null;
        }
        slot.native = owner.spelling;
        slot.mode = input.content.read() ? "in " : input.content.mutable() ? "ref " : "";
        adapter.inputs.push(move(slot));
        // A lent struct needs a parameter by reference. By value the callee would hold a second owner.
        return (type.foreignValue && !input.content.owned() ? "&" : "") + owner.signature;
    }
    const scalar = transport(program, id);
    if (isReceiver || input.content.mutable() || scalar === null || !scalar.scalar) {
        return null;
    }
    adapter.inputs.push(move(slot));
    return metadata(scalar);
}

function resultOf(program: Program, layout: mut<Layout>, row: External): Transport | null {
    const sig = row.signature;
    const id = sig.result;
    if (!sig.content.owned()) {
        const origins = program.types.binding(sig.origins);
        if (!sig.content.read() || origins.count() !== 1 || !clrHandle(program, id)) {
            return null;
        }
        const origin = origins.at(0).parameter;
        if (origin === null && !sig.receiver) {
            return null;
        }
        const position: uint32 = origin === null ? 0 : sig.receiver ? origin + 1 : origin;
        if (position >= sig.inputs.count) {
            return null;
        }
        const source = program.input(program.at(sig.inputs, position));
        if (!source.content.read() || !platformOwner(program, source.type) || structOwner(layout.shapes, source.type)) {
            return null;
        }
        const handle = clrField(program, layout, id, sig.content);
        if (handle === null) {
            return null;
        }
        const address = resultType(handle.type, true, false, true);
        return new Transport(address, handle.scalar, 0, "readonly&" + handle.native);
    }
    if (clrHandle(program, id)) {
        return clrField(program, layout, id, sig.content);
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    const part = optionalPayload(program, id) ?? id;
    if (transport(program, part) !== null) {
        return clrField(program, layout, id, sig.content);
    }
    const owner = instanceName(program, layout, row, part);
    const value = layout.select(program, part);
    if (owner === null || value === null) {
        return null;
    }
    return new Transport(type, value, part.same(id) ? 0 : armTag(program, part), owner.signature);
}

// A method that is not readonly changes the struct in its place.
function exclusiveOwner(program: Program, layout: Layout, row: External, owner: TypeId | null): boolean {
    const inputs = row.signature.inputs;
    return (
        owner !== null &&
        structOwner(layout.shapes, owner) &&
        row.signature.receiver &&
        inputs.count !== 0 &&
        program.input(program.at(inputs, 0)).content.mutable()
    );
}

export function providerAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    const signature = link.signature;
    const ctor = link.access === "constructor";
    if (
        signature === null ||
        link.id !== row.rules.id ||
        (link.access !== "method" && !ctor) ||
        row.constructs() !== ctor ||
        link.omitted !== 0 ||
        link.fixed.len() !== 0 ||
        link.outputs.len() !== 0
    ) {
        return null;
    }
    const owner = ctor ? row.signature.result : row.application.owner;
    if (link.exclusive && !exclusiveOwner(program, layout, row, owner)) {
        return null;
    }
    const declared = owner === null ? null : definition(program, layout, owner);
    if ((link.instance || ctor) && (declared === null || declared !== link.owner)) {
        return null;
    }
    const result = resultOf(program, layout, row);
    const args = argumentsOf(program, layout, row, null);
    const owners: Name[] | null = owner === null ? [] : argumentsOf(program, layout, row, owner);
    if (args === null || owners === null || result === null) {
        return null;
    }
    const home = constructed(link.owner, owners);
    if (home === null) {
        return null;
    }
    let name = ctor ? "new " + home.spelling : link.instance ? link.name : home.spelling + "." + link.name;
    if (args.len() !== 0) {
        let names: string[] = [];
        for (const arg of args) {
            names.push(arg.spelling);
        }
        name += "<" + names.join(", ") + ">";
    }
    const output = ctor ? "System.Void" : result.native;
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail, row.rules.effects.executionMayFail);
    adapter.access = link.instance ? "instance:method" : "method";
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < row.signature.inputs.count; i += 1) {
        const form = i < link.forms.len() ? link.forms[i] : "";
        if (form === "Fresh" || form === "Receiver") {
            const input = program.input(program.at(row.signature.inputs, i));
            const type = layout.select(program, input.type);
            if (type === null) {
                return null;
            }
            let slot = new Transport(type, type, 0, type.keyword);
            slot.conversion = form;
            const bounded = callback(program, layout, row, i, slot);
            if (bounded === null) {
                return null;
            }
            adapter.inputs.push(move(slot));
            inputs.push(bounded);
            continue;
        }
        const token = parameter(program, layout, row, i, adapter);
        if (token === null) {
            return null;
        }
        if (!link.instance || i !== 0) {
            inputs.push(token);
        }
    }
    if (row.rules.effects.needsExecutor) {
        const executor = layout.shapes.selected.facts.driver.executor;
        const caller = executor === null ? null : definition(program, layout, executor);
        if (caller === null) {
            return null;
        }
        inputs.push(caller);
    }
    const convention: int32 = (link.instance || ctor ? 32 : 0) + (args.len() === 0 ? 0 : 16);
    const expected = `${convention}/${args.len()}(${inputs.join(",")}):${output}`;
    if (close(signature, args, owners) !== expected) {
        return null;
    }
    return move(adapter);
}
