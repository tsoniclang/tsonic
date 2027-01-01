import { is, type mut, type uint32 } from "@platform/core";
import type { Run } from "../tree/run.js";
import { identifier } from "./words.js";
import { ElementTrait, type StructField, type StructForm } from "../tree/item.js";
import { originChange, type OriginName, originRead, readOrigin, type TypeParameter } from "../tree/type.js";
import type { TypePrinter } from "./types.js";

function parameter(text: mut<TypePrinter>, origin: OriginName): void {
    text.out.text(origin.name);
    text.out.text(": ");
    text.intrinsic(origin.bound);
}

export function originParameters(text: mut<TypePrinter>, form: StructForm): void {
    if (form.readOrigins !== 0) {
        parameter(text, originRead);
    }
    if (form.readOrigins !== 0 && form.changes) {
        text.out.text(", ");
    }
    if (form.changes) {
        parameter(text, originChange);
    }
    for (let i: uint32 = 1; i < form.readOrigins; i += 1) {
        text.out.text(", ");
        parameter(text, readOrigin(i));
        text.out.text(" = ");
        text.out.text(originRead.name);
    }
}

// A planned release has its error as the first line.
export function associatedTypes(text: mut<TypePrinter>, entries: Run<StructField>, declaration: boolean): void {
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        const row = text.tree.fields.at(text.tree.fields.item(entries, i));
        text.out.line();
        text.out.text("comptime ");
        identifier(text.out, row.name);
        text.out.text(declaration ? ": " : " = ");
        text.type(row.type);
    }
}

// A shared struct has a copy where the arguments in its fields have one.
function copiedWhen(text: mut<TypePrinter>, copied: Run<TypeParameter> | null): void {
    if (copied === null) {
        return;
    }
    text.out.text(", ");
    text.intrinsic("Copyable");
    for (let i: uint32 = 0; i < copied.count; i += 1) {
        const parameter = text.tree.typeParameters.at(text.tree.typeParameters.item(copied, i));
        text.out.text(i === 0 ? " where " : " and ");
        text.intrinsic("conforms_to");
        text.out.text("(");
        text.name(parameter.binding);
        text.out.text(", ");
        text.intrinsic("Copyable");
        text.out.text(")");
    }
}

export function structHead(text: mut<TypePrinter>, form: StructForm): void {
    text.out.text("(");
    const end = form.end;
    const planned = end === null ? null : end.trait;
    const trait = planned ?? form.trait;
    if (trait === null) {
        text.intrinsic("Movable");
    } else {
        text.name(is<ElementTrait>(trait) ? trait.name : trait);
    }
    const leaves = end === null ? null : end.leaves;
    if (leaves !== null) {
        text.out.text(", ");
        text.name(leaves);
    }
    const contracts = form.contracts;
    if (contracts !== null) {
        for (let i: uint32 = 0; i < contracts.count; i += 1) {
            text.out.text(", ");
            const id = text.tree.types.item(contracts, i);
            text.type(id);
        }
    }
    const copies = form.copies.trait;
    if (copies !== null) {
        text.out.text(", ");
        text.intrinsic(copies);
    }
    copiedWhen(text, form.copied);
    if (end !== null && !form.copies.bits) {
        text.out.text(", not ");
        text.intrinsic("Deinitable");
        text.out.text(' else "a defect of the compiler: a value that is not released"');
    }
    text.out.text("):");
    const definitions = form.associated;
    if (definitions !== null) {
        text.out.depth += 1;
        associatedTypes(text, definitions, false);
        text.out.depth -= 1;
    }
    if (is<ElementTrait>(trait)) {
        text.out.depth += 1;
        text.out.line();
        text.out.text("comptime ");
        text.out.text(trait.associated);
        text.out.text(" = ");
        text.type(trait.element);
        const executor = trait.executor;
        if (executor !== null) {
            text.out.line();
            text.out.text("comptime Executor = ");
            text.type(executor);
        }
        text.out.depth -= 1;
    }
}
