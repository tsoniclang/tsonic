import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { uint32 } from "@platform/core";
import { replaceable } from "../model/shape.js";

// Internal and exported functions have the same calling convention.
export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    const input = program.input(program.at(signature.inputs, position));
    return replaceable(program.types, input.type, input.content.mutable());
}

export function returnsPlace(program: Program, signature: CallSignature): boolean {
    return replaceable(program.types, signature.result, signature.content.mutable());
}
