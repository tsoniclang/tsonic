// Part 26. The factory is a setting of the importing package, independent
// of automatic imports. The field positions belong to the interned records.
import { issueLINK07 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, nameId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { Parameter, Routine } from "../../syntax/nodes/declaration.js";
import { ordinaryParameter } from "../../syntax/tokens/declaration-roles.js";
import {
    kindAbsence,
    kindArray,
    kindBoolean,
    kindChar,
    kindList,
    kindNominal,
    kindRecord,
    kindString,
    kindUInt32,
    kindUnion,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader } from "../types/publication.js";

function problem(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindRecord) || types.argumentCount(type) !== 3) {
        return false;
    }
    const flags = types.fieldPosition(type, "flags");
    const offset = types.fieldPosition(type, "offset");
    const reason = types.fieldPosition(type, "reason");
    return (
        flags !== null &&
        offset !== null &&
        reason !== null &&
        types.kind(types.argument(type, flags)).same(kindBoolean) &&
        types.kind(types.argument(type, offset)).same(kindUInt32) &&
        types.kind(types.argument(type, reason)).same(kindString)
    );
}

function constantPayload(types: Types, type: TypeId): boolean {
    for (let n: uint32 = 0; n < types.memberCount(type); n += 1) {
        const kind = types.kind(types.member(type, n));
        if (
            !kind.numeric() &&
            !kind.same(kindBoolean) &&
            !kind.same(kindChar) &&
            !kind.same(kindString) &&
            !kind.same(kindNominal) &&
            !kind.same(kindRecord) &&
            !kind.same(kindArray) &&
            !kind.same(kindList)
        ) {
            return false;
        }
    }
    return true;
}

export function slashPayload(types: Types, result: TypeId): TypeId | null {
    if (types.open(result) || !types.kind(result).same(kindUnion) || types.alternativeCount(result) !== 2) {
        return null;
    }
    let payload: TypeId | null = null;
    for (let n: uint32 = 0; n < 2; n += 1) {
        const arm = types.alternative(result, n);
        if (!types.kind(arm).same(kindRecord) || types.argumentCount(arm) !== 2) {
            return null;
        }
        const value = types.fieldPosition(arm, "value");
        const error = types.fieldPosition(arm, "error");
        if (value === null || error === null) {
            return null;
        }
        const data = types.argument(arm, value);
        const fault = types.argument(arm, error);
        if (types.kind(fault).same(kindAbsence)) {
            if (payload !== null || !constantPayload(types, data)) {
                return null;
            }
            payload = data;
        } else if (!types.kind(data).same(kindAbsence) || !problem(types, fault)) {
            return null;
        }
    }
    return payload;
}

function factory(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const form = syntax.production(site);
    if (
        !is<Routine>(form) ||
        form.body === null ||
        form.parameters.inputs.count !== 2 ||
        bindings.typeCount(id) !== 0
    ) {
        return false;
    }
    const family = bindings.family(nameId(syntax, bindings.nameNode(id)));
    const row = headers.at(id);
    if (
        family === null ||
        family.count() !== 1 ||
        !is<CallableHeader>(row) ||
        row.receiver !== null ||
        row.external !== null ||
        row.suspension !== null
    ) {
        return false;
    }
    const types = headers.types();
    if (
        types.parameterCount(row.signature) !== 2 ||
        !types.binding(types.resultBindingId(row.signature)).access.value()
    ) {
        return false;
    }
    for (let n: uint32 = 0; n < 2; n += 1) {
        const parameter = syntax.production(syntax.child(site, form.parameters.inputs.first + n));
        if (!is<Parameter>(parameter) || !parameter.role.same(ordinaryParameter)) {
            return false;
        }
        const input = types.input(row.signature, n);
        if (!input.access.read() || !types.kind(input.type).same(kindString)) {
            return false;
        }
    }
    return slashPayload(types, row.bodyResult) !== null;
}

const signature =
    "Select one synchronous function taking two read strings and returning { value: P, error: null } | { value: null, error: { flags: boolean, offset: uint32, reason: string } }.";

export function bindSlash(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    let valid = true;
    for (let n: uint32 = 0; n < bindings.slashCount(); n += 1) {
        const row = bindings.slashAt(n);
        if (factory(bindings, headers, row.declaration)) {
            continue;
        }
        valid = false;
        if (!reports.report(Finding.unavailable(issueLINK07, row.nameSpan, "slash", signature))) {
            return false;
        }
    }
    return valid;
}
