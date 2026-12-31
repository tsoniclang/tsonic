import { replace } from "lang:storage";
import type { Field, ClassLayout } from "@core/storage/layout";
import { callback, delegateResult, Results } from "./delegate.js";
import type { TypeId } from "@types/rows/type-rows";
import { assemblyAdapter, productMatch, storageMatches, type Mismatch } from "./assembly.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter, OutputSlot, Transport } from "../tree/binding.js";
import type { Supplier } from "./names.js";
import {
    opaqueValue,
    fieldAt,
    ownStruct,
    inlineCount,
    nativeHandle,
    platformOwner,
    storedHandle,
} from "../layout/class.js";
import { className, qualified } from "../layout/platform.js";
import { produces, kindRecord, kindList, kindUInt8, kindString, kindSlice } from "@types/domains/domains";
import {
    storedArgument,
    storedInput,
    storedResult,
    unmanaged,
    arrayArguments,
    argumentsOf,
    bufferResult,
    range,
    direct,
} from "./generic.js";
import { errorInput, scalarLoan, mutableFields, outcome, passage } from "./arguments.js";
import { structOwner } from "../layout/shape.js";

export function plainAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    if (!link.supported) {
        return null;
    }
    const owner = row.application.owner;
    if (link.signature !== null) {
        if (owner !== null && storedHandle(program, owner)) {
            if (!storageMatches(program, layout, row, owner, link)) {
                return null;
            }
        } else if (productCall(program, row, link.signature)) {
            const adapter = sourceAdapter(program, layout, row, id, link);
            if (adapter === null) {
                return null;
            }
            const issue = productMatch(link, adapter);
            if (issue !== null) {
                return issue;
            }
            return move(adapter);
        } else {
            return assemblyAdapter(program, layout, row, id, link);
        }
    }
    return sourceAdapter(program, layout, row, id, link);
}

function productCall(program: Program, row: External, signature: string): boolean {
    const sig = row.signature;
    if (row.application.actuals.count !== 0) {
        return false;
    }
    const owner = row.application.owner;
    if (owner !== null && ownStruct(program, owner)) {
        return true;
    }
    if (ownStruct(program, sig.result) && program.classLayout(sig.result) !== null) {
        return true;
    }
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        if (
            (ownStruct(program, input.type) && program.classLayout(input.type) !== null) ||
            program.interfaceLayout(input.type) !== null
        ) {
            return true;
        }
        if (
            !sig.receiver &&
            input.content.read() &&
            ((program.types.kind(input.type).same(kindString) &&
                signature.contains("System.ReadOnlySpan\u00601<System.Char>")) ||
                (program.types.kind(input.type).same(kindList) &&
                    program.types.kind(program.types.argument(input.type, 0)).same(kindUInt8))) &&
            localLoan(program, row, i)
        ) {
            return true;
        }
    }
    return false;
}

function sourceMember(row: External, link: Supplier): string | null {
    if (row.signature.receiver) {
        return link.signature === null ? className(row.name) : link.name;
    }
    if (row.constructs() || link.signature === null) {
        return link.name;
    }
    const home = qualified(link.owner);
    return home === null ? null : "global::" + home + "." + link.name;
}

function sourceAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    const sig = row.signature;
    const owner = row.application.owner;
    const method = sig.receiver && owner !== null;
    if (sig.receiver && !method) {
        return null;
    }
    const width = owner === null ? null : inlineCount(program, owner);
    const construct = row.constructs();
    const fields = owner === null || width !== null ? null : mutableFields(program, layout, owner);
    if (
        fields === null &&
        method &&
        owner !== null &&
        width === null &&
        !nativeHandle(program, owner) &&
        !opaqueValue(program, owner) &&
        !platformOwner(program, owner)
    ) {
        return null;
    }

    const generic =
        width !== null ||
        row.application.actuals.count !== 0 ||
        (owner !== null && program.types.argumentCount(owner) !== 0);
    const stored = storedArgument(program, owner, sig.result);
    const textLoan =
        method &&
        owner !== null &&
        platformOwner(program, owner) &&
        !structOwner(layout.shapes, owner) &&
        sig.content.read() &&
        program.types.kind(sig.result).same(kindString);
    if (
        !sig.content.owned() &&
        !textLoan &&
        !stored &&
        !scalarLoan(program, row) &&
        !(generic && program.types.kind(sig.result).same(kindSlice))
    ) {
        return null;
    }
    let args = argumentsOf(program, layout, row);
    if (args === null) {
        return null;
    }
    const element =
        owner !== null && nativeHandle(program, owner) && program.types.argumentCount(owner) === 1
            ? program.types.argument(owner, 0)
            : null;
    let result = stored
        ? storedResult(program, layout, row)
        : element !== null && element.same(sig.result)
          ? direct(program, layout, sig.result, sig.content)
          : generic
            ? (bufferResult(program, layout, sig.result) ??
              range(program, layout, sig.result) ??
              outcome(program, layout, sig.result, sig.content) ??
              direct(program, layout, sig.result, sig.content))
            : (outcome(program, layout, sig.result, sig.content) ??
              (ownStruct(program, sig.result) ? direct(program, layout, sig.result, sig.content) : null));
    let callbacks = new Results();
    if (!stored && result === null && link.serialCallbacks) {
        result = delegateResult(program, layout, sig.result, row.rules.inputs, callbacks);
    }
    const tuple = stored ? null : valueResult(program, layout, sig.result);
    if (construct && fields !== null) {
        let record = fields;
        record.mode = "";
        record.conversion = "ConstructFields";
        result = record;
    } else if (tuple !== null) {
        result = tuple;
    }
    if (result === null || (result.type.block && result.conversion === "Range")) {
        return null;
    }
    if (textLoan) {
        let address = result.type;
        address.address = true;
        result = new Transport(address, result.scalar, 0, result.native);
        result.conversion = "TextLoan";
    }
    if (generic && !construct && (owner === null || !storedHandle(program, owner))) {
        arrayArguments(layout.shapes, row, element, args);
    }
    const target = width !== null ? result.type.keyword : result.native;
    const member = sourceMember(row, link);
    if (member === null) {
        return null;
    }
    const name = construct ? "new " + target : args.method(member);
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail, row.rules.effects.executionMayFail);
    if (
        (tuple !== null || result.conversion === "ConstructFields") &&
        !new Products(program, row, false, link.serialCallbacks).outputs(layout, adapter, callbacks)
    ) {
        return null;
    }
    adapter.delegates = replace(callbacks.calls, []);
    if (!method && !elementPolicy(program, layout, sig.result, adapter)) {
        return null;
    }
    if (width !== null) {
        adapter.values.push(width);
    }
    for (const value of args.values) {
        adapter.values.push(value);
    }
    adapter.access = construct ? "method" : method ? "instance" : link.access;
    return inputs(program, layout, row, adapter, link.serialCallbacks) ? move(adapter) : null;
}

function elementPolicy(program: Program, layout: mut<Layout>, result: TypeId, adapter: mut<Adapter>): boolean {
    if (!nativeHandle(program, result) || storedHandle(program, result) || program.types.argumentCount(result) !== 1) {
        return true;
    }
    const item = unmanaged(program, layout, program.types.argument(result, 0));
    if (item === null) {
        return false;
    }
    if (item.storage()) {
        adapter.elementPolicy = item.keyword;
    }
    return true;
}

function inputs(program: Program, layout: mut<Layout>, row: External, adapter: mut<Adapter>, serial: boolean): boolean {
    const sig = row.signature;
    const owner = row.application.owner;
    const method = sig.receiver;
    const generic =
        row.application.actuals.count !== 0 ||
        (owner !== null && (inlineCount(program, owner) !== null || program.types.argumentCount(owner) !== 0));
    const element =
        owner !== null && nativeHandle(program, owner) && program.types.argumentCount(owner) === 1
            ? program.types.argument(owner, 0)
            : null;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const stored = storedArgument(program, owner, input.type);
        const error = stored ? null : errorInput(program, layout, input.type, input.content);
        let field = stored
            ? storedInput(program, layout, input.type, input.content)
            : error !== null
              ? error
              : element !== null && element.same(input.type)
                ? direct(program, layout, input.type, input.content)
                : generic
                  ? (range(program, layout, input.type) ??
                    passage(program, layout, input.type, input.content) ??
                    direct(program, layout, input.type, input.content))
                  : (passage(program, layout, input.type, input.content) ??
                    (ownStruct(program, input.type) ? direct(program, layout, input.type, input.content) : null));
        if (i === 0 && method && owner !== null) {
            if (field !== null && opaqueValue(program, owner)) {
                field.conversion = "";
            }
            const fields = mutableFields(program, layout, owner);
            if (fields !== null) {
                let receiver = fields;
                receiver.mode = input.content.mutable() ? "ref " : input.content.read() ? "in " : "";
                field = receiver;
            }
        }
        if (
            !stored &&
            !input.content.mutable() &&
            (!method || i !== 0) &&
            valueResult(program, layout, input.type) !== null
        ) {
            let callbacks = new Results();
            let product = new Products(program, row, true, false).tuple(layout, input.type, adapter, callbacks);
            if (product === null) {
                return false;
            }
            if (input.content.read()) {
                product.mode = "in ";
            }
            field = product;
        }
        if (field === null && !method && input.content.mutable()) {
            field = mutableFields(program, layout, input.type);
        }
        if (field === null && !method && i < row.rules.parameterCount()) {
            const rule = row.rules.parameter(i);
            if (rule.calls.overlapping && !serial) {
                return false;
            }
            field = callback(program, layout, input.type, input.content, rule);
        }
        if (field === null || field.type.keyword === "void") {
            return false;
        }
        if (i === 0 && !adapter.result.type.refReturn.isEmpty()) {
            field.mode = "";
        }
        if (field.conversion === "Inline" && input.content.mutable()) {
            return false;
        }
        if (field.type.block && (field.conversion === "Range" || field.conversion === "Inline")) {
            if (input.content.mutable()) {
                field.mode = "ref ";
            } else if (input.content.read()) {
                field.mode = "in ";
            }
        }
        if ((!method || i !== 0) && input.content.read() && !produces(program.types.kind(sig.result))) {
            if (
                field.type.keyword === "global::Tsonic.Runtime.Text" &&
                program.types.kind(input.type).same(kindString) &&
                localLoan(program, row, i)
            ) {
                field.conversion = "TextInput";
            } else if (
                field.conversion === "Arrays" &&
                field.type.block &&
                field.type.inlineStorage.isEmpty() &&
                program.types.kind(input.type).same(kindList) &&
                program.types.kind(program.types.argument(input.type, 0)).same(kindUInt8) &&
                localLoan(program, row, i)
            ) {
                field.conversion = "ByteInput";
            }
        }
        adapter.inputs.push(field);
    }
    return true;
}

function valueResult(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    const fields = program.fieldsOf(id);
    if (fields === null || fields.count < 2 || fields.count > 7) {
        return null;
    }
    if (!program.types.kind(id).same(kindRecord)) {
        const row: borrow<ClassLayout | null> = program.classLayout(id);
        if (row === null) {
            return null;
        }
        const category = row.form.category;
        if (category === null || !category.called("value")) {
            return null;
        }
    }
    const type = layout.select(program, id);
    if (type === null || type.separate) {
        return null;
    }
    return new Transport(type, type, 0, "tuple");
}

// Children precede their containing product. The direction and the
// external declaration are fixed for the entire traversal.
class Products {
    readonly program: borrow<Program, program>;
    readonly row: borrow<External, row>;
    readonly input: boolean;
    readonly serial: boolean;

    constructor(program: Program, row: External, input: boolean, serial: boolean) {
        this.program = program;
        this.row = row;
        this.input = input;
        this.serial = serial;
    }

    tuple(layout: mut<Layout>, id: TypeId, adapter: mut<Adapter>, callbacks: mut<Results>): Transport | null {
        let tuple = valueResult(this.program, layout, id);
        const members = this.program.fieldsOf(id);
        if (tuple === null || members === null) {
            return null;
        }
        let fields: Transport[] = [];
        for (let i: uint32 = 0; i < members.count; i += 1) {
            const field: Field = fieldAt(this.program, id, i);
            const child = this.part(layout, field, adapter, callbacks);
            if (child === null || (this.input && child.scalar.foreign())) {
                return null;
            }
            fields.push(child);
        }
        tuple.product = adapter.products.len();
        adapter.products.push(move(fields));
        return tuple;
    }

    private part(layout: mut<Layout>, field: Field, adapter: mut<Adapter>, callbacks: mut<Results>): Transport | null {
        if (!field.content.owned()) {
            return null;
        }
        const directField = passage(this.program, layout, field.type, field.content);
        if (directField !== null) {
            return directField;
        }
        if (!this.input && this.serial) {
            const call = delegateResult(this.program, layout, field.type, this.row.rules.inputs, callbacks);
            if (call !== null) {
                return call;
            }
        }
        return this.tuple(layout, field.type, adapter, callbacks);
    }

    outputs(layout: mut<Layout>, adapter: mut<Adapter>, callbacks: mut<Results>): boolean {
        const id = this.row.signature.result;
        const fields = this.program.fieldsOf(id);
        if (fields === null) {
            return false;
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: Field = fieldAt(this.program, id, i);
            const part = this.part(layout, field, adapter, callbacks);
            if (part === null) {
                return false;
            }
            adapter.outputs.push(new OutputSlot(part, i + 1, i, true));
        }
        return true;
    }
}

function localLoan(program: Program, row: External, position: uint32): boolean {
    if (row.rules.input(position).retained) {
        return false;
    }
    const sources = program.types.binding(row.signature.origins);
    for (let i: uint32 = 0; i < sources.count(); i += 1) {
        const parameter = sources.at(i).parameter;
        if (parameter !== null && parameter === (row.signature.receiver ? position - 1 : position)) {
            return false;
        }
    }
    return true;
}
