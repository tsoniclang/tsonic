import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import type { BindingRef } from "@core/bodies/structure";
import type { Selection } from "@program/targets/control/select";
import { replaceable } from "../model/shape.js";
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

export function direct(program: Program, selection: Selection, body: SelectedBody, input: BindingRef): boolean {
    const id = body.id;
    if (!is<Id<InstanceKey>>(id) || selection.facts.index.entry(id) || selection.facts.indirectCaller(body.number)) {
        return false;
    }
    const formal = body.binding(input);
    return (
        formal.mode.mutable() &&
        !formal.storage.replacesInput &&
        !formal.storage.addressRequired &&
        !formal.storage.sharedCell &&
        program.classLayout(formal.type) !== null
    );
}

export function cell(binding: Binding): boolean {
    return binding.mode.owned() && (binding.storage.addressRequired || binding.storage.sharedCell);
}
