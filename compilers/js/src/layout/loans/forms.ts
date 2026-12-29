import { rowAt } from "@platform/list";
import { replaceable } from "../model/shape.js";
import type { uint32 } from "@platform/core";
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

export function direct(program: Program, body: SelectedBody, position: uint32): boolean {
    const formal = body.binding(rowAt(body.signature.parameters, position));
    return !replaceable(program.types, formal.type, formal.mode.local());
}

export function cell(binding: Binding): boolean {
    return binding.mode.owned() && (binding.storage.addressRequired || binding.storage.sharedCell || binding.storage.requiresBacking);
}
