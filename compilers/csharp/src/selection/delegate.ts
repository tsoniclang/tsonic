import { type Field, type ClassLayout, Cleanup, type InterfaceLayout } from "@core/storage/layout";
import { nullablePayload } from "../layout/union.js";
import { fieldAt, ownStruct } from "../layout/class.js";
import type { Program } from "@program/rows/program";
import type { ParameterRule, InputRules } from "@source/external";
import type { TypeId, PassingMode } from "@types/rows/type-rows";
import { kindCallable, kindList, kindString } from "@types/domains/domains";
import type { Layout } from "../layout/layout.js";
import type { Shapes } from "../layout/size.js";
import { armType } from "../layout/typing.js";
import { bindingType } from "../tree/type.js";
import { DelegateCall, Transport } from "../tree/binding.js";
import { transport } from "./arguments.js";

function name(args: string[], output: string): string {
    const action = output === "void";
    let fields: string[] = [];
    for (const arg of args) {
        fields.push(arg);
    }
    if (!action) {
        fields.push(output);
    }
    const suffix = fields.len() === 0 ? "" : `<${fields.join(", ")}>`;
    return "global::System." + (action ? "Action" : "Func") + suffix;
}

// Immediate and transferred callbacks use the same call target. The
// shared signature supplies argument mode and the program supplies
// exactly the same callable alternatives as an ordinary invocation.
export function delegateName(program: Program, id: TypeId): string | null {
    if (!program.types.kind(id).same(kindCallable) || program.types.parameterCount(id) > 16) {
        return null;
    }
    const result = transport(program, program.types.resultType(id));
    if (result === null || !program.types.resultBinding(id).access.value()) {
        return null;
    }
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.parameterCount(id); i += 1) {
        const parameterType = program.types.parameterType(id, i);
        const parameterAccess = program.types.parameterAccess(id, i);
        const payload = nullablePayload(program, parameterType);
        if (parameterAccess.read() && payload !== null && program.types.kind(payload).same(kindString)) {
            args.push("string?");
            continue;
        }
        const part = transport(program, parameterType);
        if (part === null || parameterAccess.mutable() || part.keyword === "void") {
            return null;
        }
        args.push(part.keyword);
    }
    return name(args, result.keyword);
}

function exported(shapes: Shapes, id: TypeId, mode: PassingMode, later: boolean): Transport | null {
    const program: borrow<Program> = shapes.program;
    const native = delegateName(program, id);
    if (native === null || (later && !mode.owned())) {
        return null;
    }
    let type = armType(shapes, id);
    type.borrowed = mode.read();
    let slot = new Transport(type, type, 0, native);
    slot.callback = id.position;
    slot.mode = mode.mutable() ? "ref " : "";
    slot.retained = later;
    return slot;
}

function singleMethod(program: Program, id: TypeId, consuming: boolean): Transport | null {
    const row: borrow<InterfaceLayout | null> = program.interfaceLayout(id);
    if (row === null || row.requirements.count !== 1) {
        return null;
    }
    const sig = program.requirement(program.requirementAt(id, 0)).signature;
    if (sig.inputs.count > 17) {
        return null;
    }
    const result = transport(program, sig.result);
    if (result === null || !sig.content.owned()) {
        return null;
    }
    let args: string[] = [];
    for (let j: uint32 = 0; j < sig.inputs.count; j += 1) {
        const input = program.input(program.at(sig.inputs, j));
        if (input.content.mutable()) {
            return null;
        }
        if (j === 0) {
            if (consuming ? !input.content.owned() : !input.content.read()) {
                return null;
            }
            continue;
        }
        const part = transport(program, input.type);
        if (part === null || part.keyword === "void") {
            return null;
        }
        args.push(part.keyword);
    }
    let type = bindingType();
    type.borrowed = true;
    let slot = new Transport(type, type, 0, name(args, result.keyword));
    slot.callback = id.position;
    slot.conversion = "Method";
    return slot;
}

// Public delegates enter the same dispatch table as provider delegates.
export function hostInput(shapes: Shapes, id: TypeId, mode: PassingMode): Transport | null {
    const program: borrow<Program> = shapes.program;
    if (mode.mutable()) {
        return null;
    }
    const method = program.interfaceLayout(id) !== null;
    if ((method && !mode.owned()) || (!method && !mode.read())) {
        return null;
    }
    const selected = method ? singleMethod(program, id, true) : exported(shapes, id, mode, false);
    if (selected === null) {
        return null;
    }
    const value = method ? bindingType() : armType(shapes, id);
    let slot = new Transport(value, value, 0, selected.native);
    slot.callback = id.position;
    slot.conversion = method ? "Delegate" : "LentDelegate";
    return slot;
}

function member(program: Program, id: TypeId): TypeId | null {
    const value: borrow<ClassLayout | null> = program.classLayout(id);
    const release = program.cleanup(id);
    if (
        value === null ||
        value.fields.count !== 1 ||
        !ownStruct(program, id) ||
        (is<Cleanup>(release) && release.hook !== null)
    ) {
        return null;
    }
    const field: Field = fieldAt(program, id, 0);
    return field.content.owned() && program.types.kind(field.type).same(kindCallable) ? field.type : null;
}

function record(layout: mut<Layout>, program: Program, id: TypeId, slot: Transport | null): Transport | null {
    if (slot === null) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null || type.indirect || type.separate) {
        return null;
    }
    let value = new Transport(type, slot.scalar, 0, slot.native);
    value.conversion = "DelegateRecord";
    value.callback = slot.callback;
    return value;
}

export function callback(
    program: Program,
    layout: mut<Layout>,
    id: TypeId,
    mode: PassingMode,
    rules: ParameterRule,
): Transport | null {
    if (!rules.calls.stated || rules.calls.refusal !== null) {
        return null;
    }
    if (rules.calls.later && !rules.retained) {
        return null;
    }
    if (mode.read() && !rules.calls.later && program.interfaceLayout(id) !== null) {
        return singleMethod(program, id, false);
    }
    const field = member(program, id);
    if (field !== null && mode.owned() && !rules.calls.later) {
        return record(layout, program, id, exported(layout.shapes, field, mode, false));
    }
    if (!program.types.kind(id).same(kindList)) {
        return exported(layout.shapes, id, mode, rules.calls.later);
    }
    if (!mode.owned() || !rules.calls.later) {
        return null;
    }
    const item = program.types.argument(id, 0);
    const native = delegateName(program, item);
    if (native === null) {
        return null;
    }
    const block = layout.select(program, id);
    if (block === null) {
        return null;
    }
    let slot = new Transport(block, armType(layout.shapes, item), 0, native);
    slot.callback = item.position;
    slot.retained = rules.calls.later;
    slot.conversion = "Delegates";
    return slot;
}

export class Results {
    active: Set<uint32>;
    position: uint32;
    calls: DelegateCall[];

    constructor() {
        this.active = new Set<uint32>();
        this.position = 0;
        this.calls = [];
    }

    result(this: mut<Results>, shapes: Shapes, id: TypeId, rules: InputRules): Transport | null {
        const program: borrow<Program> = shapes.program;
        if (!program.types.kind(id).same(kindCallable)) {
            const part = transport(program, id);
            return part === null ? null : new Transport(part, part, 0, part.keyword);
        }
        if (!this.active.insert(id.position) || !program.types.resultBinding(id).access.value()) {
            return null;
        }
        let args: string[] = [];
        let inputs: Transport[] = [];
        for (let i: uint32 = 0; i < program.types.parameterCount(id); i += 1) {
            const parameterType = program.types.parameterType(id, i);
            const parameterAccess = program.types.parameterAccess(id, i);
            const rule = rules.place(this.position);
            this.position += 1;
            if (parameterAccess.mutable()) {
                return null;
            }
            const part = transport(program, parameterType);
            if (part !== null) {
                if (part.keyword === "void") {
                    return null;
                }
                let scalar = new Transport(part, part, 0, part.keyword);
                if (parameterAccess.read()) {
                    scalar.mode = "in ";
                }
                args.push(scalar.native);
                inputs.push(scalar);
            } else {
                if (!rule.stated || rule.refusal !== null) {
                    return null;
                }
                const slot = exported(shapes, parameterType, parameterAccess, rule.later);
                if (slot === null) {
                    return null;
                }
                args.push(slot.native);
                inputs.push(slot);
            }
        }
        const output = this.result(shapes, program.types.resultType(id), rules);
        if (output === null) {
            return null;
        }
        if (args.len() > 16) {
            return null;
        }
        const native = name(args, output.native);
        let call = new DelegateCall(id.position, native, output);
        call.inputs = move(inputs);
        this.calls.push(move(call));
        const type = armType(shapes, id);
        let value = new Transport(type, type, 0, native);
        value.conversion = "Delegate";
        value.callback = id.position;
        return value;
    }
}

export function delegateResult(
    program: Program,
    layout: mut<Layout>,
    id: TypeId,
    rules: InputRules,
    search: mut<Results>,
): Transport | null {
    const field = member(program, id);
    if (layout.select(program, field ?? id) === null) {
        return null;
    }
    if (field === null && !program.types.kind(id).same(kindCallable)) {
        return null;
    }
    const value = search.result(layout.shapes, field ?? id, rules);
    return field === null ? value : record(layout, program, id, value);
}
