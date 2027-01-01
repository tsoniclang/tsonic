import { is, type mut, type uint32 } from "@platform/core";
import { ElementTrait, type StructForm } from "../tree/item.js";
import { originChange, type OriginName, originRead, readOrigin } from "../tree/type.js";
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
    if (end !== null && !form.copies.bits) {
        text.out.text(", not ");
        text.intrinsic("Deinitable");
        text.out.text(' else "a defect of the compiler: a value that is not released"');
    }
    text.out.text("):");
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
    if (end === null || planned === null) {
        return;
    }
    text.out.depth += 1;
    text.out.line();
    text.out.text("comptime Error = ");
    const error = end.error;
    if (error === null) {
        text.intrinsic("Never");
    } else {
        text.type(error);
    }
    text.out.depth -= 1;
}
