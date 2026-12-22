import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Instance, ordinaryForm } from "../core/function.js";
import { Origin, roleWritten } from "../core/origin.js";
import { CallSignature, Definition, Input } from "../core/signature.js";
import type { Verified } from "../core/verified.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { CallableHeader, type Headers } from "../signatures/publication.js";
import type { ModuleKey } from "../source/project.js";
import { PassingMode } from "../types/type-rows.js";
import type { ProgramRows } from "./program.js";

function signature(headers: Headers, header: CallableHeader, rows: mut<ProgramRows>): CallSignature {
    const types = headers.types();
    const type = header.signature;
    const count = types.parameterCount(type);
    let inputs = new IdList<Input>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = types.input(type, i);
        inputs.append(rows.inputs.add(new Input(input.type, input.access)));
    }
    const mode = new PassingMode(types.resultBinding(type).access);
    return new CallSignature(rows.pool.run(inputs), types.resultType(type), mode, types.resultBindingId(type));
}

export function publish(bindings: Bindings, headers: Headers, id: DeclarationId, code: owned<Verified>,
    rows: mut<ProgramRows>): void {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const module = new Id<ModuleKey>(syntax.fileOf(site).position);
    const name = spelling(syntax, bindings.nameNode(id));
    const definition = new Definition(new Origin(site, roleWritten), module, name);
    const header = headers.at(id);
    if (!is<CallableHeader>(header)) throw new Error("Missing callable during publication");
    const contract = signature(headers, header, rows);
    rows.instances.append(new Instance(definition, ordinaryForm, contract, move(code)));
}
