import { readSource } from "./expressions.tsonic.js";
import { IdList } from "../../../src/base/identity/list.js";
import type { Reports } from "../../../src/diagnostics/reports.js";
import type { Bindings } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type mut, type owned } from "../../../src/platform/core.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { ModuleConstant } from "../../../src/syntax/nodes/declaration.js";
import type { Syntax } from "../../../src/syntax/tree/tree.js";
import { ArrowBodies } from "../../../src/typing/bodies/check.js";
import { Trials } from "../../../src/typing/context/trials.js";
import { kindInt8, kindInt16, kindInt32, kindUInt8 } from "../../../src/types/domains/domains.js";
import { Types } from "../../../src/types/formation/formation.js";
import { typeName } from "../../../src/types/rows/type-names.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import { Context, preparePrimitives, Unit } from "../../../src/typing/context/context.js";
import { OpenNumber } from "../../../src/types/builtins/open-numbers.js";
import { fitNumber, Unfit } from "../../../src/typing/values/literals.js";

function destination(name: string, syntax: Syntax, types: mut<Types>, reports: mut<Reports>): TypeId | null {
    if (name === "default") {
        return null;
    }
    if (name === "int8") {
        return types.existingPrimitive(kindInt8);
    }
    if (name === "uint8") {
        return types.existingPrimitive(kindUInt8);
    }
    let arms = new IdList<TypeRow>();
    arms.append(types.existingPrimitive(kindInt8));
    arms.append(types.existingPrimitive(name === "preferred" ? kindInt32 : kindInt16));
    return types.union(arms, reports, syntax.span(syntax.definition(0)));
}

export function sample(bytes: owned<InputBytes>, name: string): string {
    let source = readSource(move(bytes));
    return inspect(source.bindings, name, source.reports);
}

function inspect(bindings: Bindings, name: string, reports: mut<Reports>): string {
    const syntax = bindings.syntax();
    const node = syntax.definition(0);
    const data = syntax.production(node);
    if (!is<ModuleConstant>(data)) {
        throw new Error("Expected a module constant");
    }
    let tasks = resolveHeaders(bindings, reports);
    if (tasks === null) {
        throw new Error("Expected literal headers");
    }
    preparePrimitives(tasks.editTypes());
    const type = destination(name, syntax, tasks.editTypes(), reports);
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(reports);
    const arrows = new ArrowBodies();
    let trials = new Trials();
    const context = new Context(bindings, headers, arrows, trials, new Unit(bindings.declarationAt(0), null, null));
    const types = context.headers.types();
    const count = types.count();
    const value = fitNumber(context, data.value.of(node), type, reports, false);
    if (value === null) {
        return reports.latestCode().name;
    }
    if (is<OpenNumber>(value)) {
        throw new Error("Expected a closed type");
    }
    if (is<Unfit>(value)) {
        return value.code.diagnostic.name;
    }
    const identity = types.existingPrimitive(value.kind);
    if (count !== types.count()) {
        throw new Error("Type allocated after publication");
    }
    return typeName(types.kind(identity));
}
