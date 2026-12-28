// The checked signature, independent of the application's reached instances.
import type { Types } from "@types/formation/formation";
import type { ResultBinding } from "@types/rows/origins";
import { rowAt, rowCount } from "@platform/list";
import { AllowedText, AllowedNumber } from "@source/facts";
import { quoted } from "@command/output/json";
import type { Plan } from "@command/project/plan";
import type { ModuleRequest } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindAbsence, kindBoolean, kindCallable, kindError, kindList, kindNever, kindNominal, kindSlice,
    kindString, kindTask, kindUnion, kindUnknown, kindVoid } from "@types/domains/domains";
import { Reader } from "./reader";

function callable(program: Program, row: ModuleRequest, type: TypeId): string {
    const types: borrow<Types> = program.types;
    let inputs: string[] = [];
    const binding: borrow<ResultBinding> = types.resultBinding(type);
    if (!binding.access.value()) return "null";
    for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
        const mode = types.parameterAccess(type, i);
        if (mode.mutable()) return "null";
        const value = projected(program, row, types.parameterType(type, i));
        inputs.add("[" + quoted(mode.owned() ? "owned" : "read") + "," + value + "]");
    }
    let origins: string[] = [];
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const origin = binding.at(i);
        const source = origin.parameter;
        if (source === null || origin.fieldCount() !== 0 || origin.inputDepth !== null || !origin.access.value()) return "null";
        origins.add(`[${source},${origin.carried}]`);
    }
    const result = projected(program, row, types.resultType(type));
    return '["call",[' + inputs.join(",") + "]," + result + ",[" + origins.join(",") + "]]";
}

function projected(program: Program, row: ModuleRequest, type: TypeId): string {
    const types: borrow<Types> = program.types;
    const slot = row.parameter(types, type);
    if (slot !== null) return `["slot",${slot}]`;
    const kind = types.kind(type);
    const number = kind.domain();
    if (number !== null) return quoted(number.name());
    if (kind.same(kindString)) return '"string"';
    if (kind.same(kindBoolean)) return '"boolean"';
    if (kind.same(kindAbsence)) return '"null"';
    if (kind.same(kindVoid)) return '"void"';
    if (kind.same(kindNever)) return '"never"';
    if (kind.same(kindError)) return '"Error"';
    if (kind.same(kindUnknown)) return '"Unknown"';
    if (kind.same(kindCallable)) return callable(program, row, type);
    if (kind.same(kindSlice) || kind.same(kindList) || kind.same(kindTask)) {
        const name = kind.same(kindList) ? "list" : kind.same(kindSlice) ? "slice" : "task";
        return "[" + quoted(name) + "," + projected(program, row, types.argument(type, 0)) + "]";
    }
    if (kind.same(kindUnion)) {
        let items: string[] = [];
        for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
            items.add(projected(program, row, types.alternative(type, i)));
        }
        return '["union",[' + items.join(",") + "]]";
    }
    if (kind.same(kindNominal)) {
        const form = program.classForm(type);
        if (form === null || form.external === null) return "null";
        let actuals: string[] = [];
        for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
            actuals.add(projected(program, row, types.argument(type, i)));
        }
        return '["class",' + quoted(form.external) + ",[" + actuals.join(",") + "]]";
    }
    return "null";
}

function choices(row: ModuleRequest): string {
    let args: string[] = [];
    for (let i: uint32 = 0; i < rowCount(row.rules.inputs.parameters); i += 1) {
        const rule = rowAt(row.rules.inputs.parameters, i);
        if (!rule.limited()) {
            args.add("null");
            continue;
        }
        let list: string[] = [];
        for (let k: uint32 = 0; k < rule.valueCount(); k += 1) {
            const one = rule.value(k);
            if (one === null) throw new Error("Missing allowed value");
            if (is<AllowedText>(one)) list.add(quoted(one.text));
            else if (is<AllowedNumber>(one)) list.add(one.value);
            else list.add(one.value ? "true" : "false");
        }
        args.add("[" + list.join(",") + "]");
    }
    return "[" + args.join(",") + "]";
}

export function bindings(program: Program, plan: Plan, reader: mut<Reader>): void {
    for (let i: uint32 = 0; i < program.moduleRequests(); i += 1) {
        const row: borrow<ModuleRequest> = program.moduleRequest(i);
        const link = row.rules.effects.foreignModule;
        if (link === null) throw new Error("Missing platform module request");
        const owner = program.module(row.module).packageInstance;
        const shape = projected(program, row, row.signature);
        reader.bind(row.rules.id, plan.folder, plan.packageFolder(owner), link.module, link.name, `[${row.arity},${shape},${choices(row)}]`);
    }
}
