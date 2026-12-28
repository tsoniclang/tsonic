// Libraries §§17–17.1. Resolve the written signature once, before reachability.
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { Output } from "@command/output/output";
import type { ModuleRequest } from "@program/rows/boundary";
import { domainAt, numericTypes } from "@names/declarations/standard";
import { moduleValue } from "../src/selection/native";
import { numberType } from "../src/layout/shape";
import { Descriptions, NotFound, Reader, Resolved } from "../libraries/describe";
import { inputForm, Omission, resultForm } from "../libraries/forms";
import { typeText } from "../libraries/signatures";

// Use the same forms as ordinary imports, without parsing a declaration
// string. The modes belong to the declaration, even for a scalar.
function projected(program: Program, request: ModuleRequest, position: uint32, number: string): string {
    const signature = request.signature;
    const result = position === program.types.parameterCount(signature);
    const type = result ? program.types.resultType(signature) : program.types.parameterType(signature, position);
    if (result && !program.types.resultBinding(signature).access.value()) return "";
    const parameter = request.parameter(program.types, type);
    const name = parameter === null ? moduleValue(program, type) : number;
    if (name.isEmpty) return "";
    if (name.contains("#type#")) return result ? name : "";
    const node = typeText(name);
    if (node === null) return "";
    if (!result && node.name === "Span") {
        const span = inputForm(node, "imm", []);
        if (is<Omission>(span) || !program.types.parameterAccess(signature, position).read()) return "";
        return span.text;
    }
    const value = resultForm(node);
    if (is<Omission>(value) || value.conversion !== "") return "";
    if (result) return value.text;
    const access = program.types.parameterAccess(signature, position);
    if (access.read()) return value.text;
    return access.mutable() ? `mut<${value.text}>` : `owned<${value.text}>`;
}

function match(program: Program, request: ModuleRequest, number: string, rows: mut<Descriptions>, reader: mut<Reader>): Resolved | NotFound {
    const link = request.rules.effects.foreignModule;
    if (link === null) throw new Error("Missing checked module link");
    const count = program.types.parameterCount(request.signature);
    let forms: string[] = [];
    for (let position: uint32 = 0; position < count; position += 1) {
        const input = projected(program, request, position, number);
        if (input.isEmpty) return new NotFound(`the input at position ${position} has no matching module projection`);
        forms.add(input);
    }
    const result = projected(program, request, count, number);
    if (result.isEmpty) return new NotFound("the result or its loan has no matching module projection");
    return rows.match(link.module, link.name, forms.join(", "), result, request.rules.effects.mayFail, reader);
}

// §17.2. A numeric declaration must be one inferred SIMD family in every
// allowed domain. A collection of concrete overloads cannot stand in for it.
function resolve(program: Program, request: ModuleRequest, rows: mut<Descriptions>, reader: mut<Reader>): Resolved | NotFound {
    if (request.arity === 0) return match(program, request, "", rows, reader);
    if (request.arity !== 1) return new NotFound("no module projection with this generic arity");
    let first: Resolved | null = null;
    let family = "";
    let bound = false;
    for (let i: uint32 = 0; i < program.types.parameterCount(request.signature); i += 1) {
        const type = program.types.parameterType(request.signature, i);
        if (request.parameter(program.types, type) !== null) bound = true;
    }
    if (!bound) return new NotFound("no scalar input infers the type parameter");
    for (let i: uint32 = 0; i < numericTypes; i += 1) {
        const domain = domainAt(i);
        const admitted = request.number(program.types, 0, domain);
        if (admitted === null) return new NotFound("the declaration admits nonnumeric types");
        if (!admitted) continue;
        const found = match(program, request, numberType(domain).name, rows, reader);
        if (is<NotFound>(found)) return move(found);
        const identity = found.numeric;
        if (identity === null || (first !== null && identity !== family)) return new NotFound("the bound needs different native declarations");
        if (first === null) {
            first = found;
            family = identity;
        }
    }
    if (first === null) return new NotFound("empty numeric domain");
    return first;
}

export function moduleLinks(program: Program, rows: mut<Descriptions>, reader: mut<Reader>, output: mut<Output>): Map<string, string[]> {
    let links = new Map<string, string[]>();
    for (let i: uint32 = 0; i < program.moduleRequests(); i += 1) {
        const request: borrow<ModuleRequest> = program.moduleRequest(i);
        const link = request.rules.effects.foreignModule;
        if (link === null) throw new Error("Missing checked module link");
        const found = resolve(program, request, rows, reader);
        if (is<NotFound>(found)) {
            const at = siteOf(program, request.origin);
            output.refuseAt(at.instance, at.source, at.start, "MOJO_LINK", `Cannot link ${link.module}.${link.name}. ${found.reason}`);
            continue;
        }
        if (!links.has(found.id)) links.set(found.id, []);
        links[found.id].add(request.rules.id);
    }
    return move(links);
}
