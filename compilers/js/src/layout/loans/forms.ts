import type { Types } from "@types/formation/formation";
import { readMode } from "@types/rows/origins";
import { Host } from "@program/targets/control/bodies";
import { rowAt } from "@platform/list";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { BindingRef } from "@core/bodies/structure";
import type { Selection } from "@program/targets/publication/select";
import {
    type Shapes,
    ArrayShape,
    FunctionShape,
    ListShape,
    NumberShape,
    ObjectShape,
    PlainShape,
    UnionShape,
    replaceable,
} from "../model/shape.js";
import { is, type uint32 } from "@platform/core";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";

export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    const input = program.input(program.at(signature.inputs, position));
    return replaceable(program.types, input.type, input.content.local());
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
    if (is<PlainShape | NumberShape | UnionShape>(shape)) {
        return !formal.storage.escapes && !formal.storage.requiresBacking;
    }
    return is<ObjectShape | ListShape | ArrayShape | FunctionShape>(shape);
}

function formalAt(body: SelectedBody, position: uint32): BindingRef {
    const receiver = body.signature.receiver;
    return position === 0 && receiver !== null
        ? receiver
        : rowAt(body.signature.parameters, receiver === null ? position : position - 1);
}

export function readOnlyArgument(selection: Selection, id: InstanceId, position: uint32): boolean {
    const number = selection.facts.bodies.instance(id);
    if (!selection.facts.index.body(number)) {
        return false;
    }
    const body = selection.body(number, new Host());
    return body.binding(formalAt(body, position)).storage.readOnlyInput;
}

export function directArgument(shapes: Shapes, selection: Selection, id: InstanceId, position: uint32): boolean {
    const number = selection.facts.bodies.instance(id);
    if (!selection.facts.index.body(number)) {
        return false;
    }
    const body = selection.body(number, new Host());
    const formal = formalAt(body, position);
    return direct(shapes, selection, body, formal);
}

export function cell(types: Types, binding: Binding): boolean {
    return (
        binding.mode.owned() &&
        (binding.storage.addressRequired || binding.storage.sharedCell || replaceable(types, binding.type, readMode))
    );
}
