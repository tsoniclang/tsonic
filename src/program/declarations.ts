import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Closure, Instance, ordinaryForm } from "../core/function.js";
import { Origin, roleWritten } from "../core/origin.js";
import { CallSignature, Definition, Input } from "../core/signature.js";
import type { Verified } from "../core/verified.js";
import { spelling, type DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import type { ModuleKey } from "../source/project.js";
import type { NodeId } from "../syntax/node.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import type { Selected } from "../typing/targets.js";
import type { ProgramRows } from "./program.js";

// The body has the receiver before the written inputs and the constructed value in its result slot.
function signature(headers: Headers, type: TypeId, body: Body, rows: mut<ProgramRows>): CallSignature {
    const types = headers.types();
    const count = body.inputs.count;
    let inputs = new IdList<Input>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = body.rows.slots.at(body.rows.pool.at(body.inputs, i));
        inputs.append(rows.inputs.add(new Input(input.type, input.content)));
    }
    const slot = body.result;
    const result = slot === null ? types.resultType(type) : body.rows.slots.at(slot).type;
    const mode = slot === null ? new PassingMode(types.resultBinding(type).access) : body.rows.slots.at(slot).content;
    return new CallSignature(rows.pool.run(inputs), result, mode, types.resultBindingId(type));
}

export function definition(bindings: Bindings, id: DeclarationId): Definition {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const module = new Id<ModuleKey>(syntax.fileOf(site).position);
    const name = spelling(syntax, bindings.nameNode(id));
    return new Definition(new Origin(site, roleWritten), module, name);
}

export function publish(bindings: Bindings, headers: Headers, target: Selected, code: owned<Verified>,
    rows: mut<ProgramRows>): void {
    const source = definition(bindings, target.declaration);
    const contract = signature(headers, target.header.signature, code.body, rows);
    rows.instances.append(new Instance(source, ordinaryForm, contract, move(code)));
}

// The captures are not inputs of the signature. They belong to the value.
export function publishClosure(headers: Headers, arrow: NodeId, type: TypeId, code: owned<Verified>, rows: mut<ProgramRows>): void {
    const contract = signature(headers, type, code.body, rows);
    rows.closures.append(new Closure(new Origin(arrow, roleWritten), ordinaryForm, contract, move(code)));
}
