import { ClassType, RecordType } from "@types/rows/type-rows";
import { kindList, kindArray, kindError } from "@types/domains/domains";
import { Host } from "@program/targets/control/bodies";
import { rowAt } from "@platform/list";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { BindingRef } from "@core/bodies/structure";
import type { Selection } from "@program/targets/control/select";
import { type Shapes, ArrayShape, FunctionShape, ListShape, ObjectShape, replaceable } from "../model/shape.js";
import { is, type uint32 } from "@platform/core";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";

export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    const input = program.input(program.at(signature.inputs, position));
    return replaceable(program.types, input.type, input.content.local());
}

// The native provider changes the object itself. A union, including an
// optional object, may change which value occupies the caller's location.
export function nativePlace(program: Program, signature: CallSignature, position: uint32): boolean {
    const input = program.input(program.at(signature.inputs, position));
    if (input.content.mutable()) {
        const row = program.types.at(input.type);
        const kind = program.types.kind(input.type);
        if (
            is<ClassType | RecordType>(row.shape) ||
            kind.same(kindError) ||
            kind.same(kindList) ||
            kind.same(kindArray)
        ) {
            return false;
        }
    }
    return takesPlace(program, signature, position);
}

export function returnsPlace(program: Program, signature: CallSignature): boolean {
    return replaceable(program.types, signature.result, signature.content.local());
}

export function direct(shapes: Shapes, selection: Selection, body: SelectedBody, input: BindingRef): boolean {
    const id = body.id;
    if (!is<Id<InstanceKey>>(id) || selection.facts.index.entry(id) || selection.facts.indirectCaller(body.number)) {
        return false;
    }
    const formal = body.binding(input);
    if (
        !formal.mode.mutable() ||
        formal.storage.replacesInput ||
        formal.storage.addressRequired ||
        formal.storage.sharedCell
    ) {
        return false;
    }
    const shape = shapes.at(formal.type);
    return is<ObjectShape>(shape) || is<ListShape>(shape) || is<ArrayShape>(shape) || is<FunctionShape>(shape);
}

export function directArgument(shapes: Shapes, selection: Selection, id: InstanceId, position: uint32): boolean {
    const number = selection.facts.bodies.instance(id);
    if (!selection.facts.index.body(number)) {
        return false;
    }
    const body = selection.body(number, new Host());
    const receiver = body.signature.receiver;
    const formal =
        position === 0 && receiver !== null
            ? receiver
            : rowAt(body.signature.parameters, receiver === null ? position : position - 1);
    return direct(shapes, selection, body, formal);
}

export function cell(binding: Binding): boolean {
    return binding.mode.owned() && (binding.storage.addressRequired || binding.storage.sharedCell);
}
