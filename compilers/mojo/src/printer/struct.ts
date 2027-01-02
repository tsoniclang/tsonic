import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Binding } from "../tree/binding.js";
import type { Run } from "../tree/run.js";
import { identifier } from "./words.js";
import { ElementTrait, type StructField, type StructForm } from "../tree/item.js";
import { OriginName, originRead, readOrigin, type TypeParameter } from "../tree/type.js";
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
    const changes = form.changes;
    for (let i: uint32 = 0; changes !== null && i < changes.count; i += 1) {
        const name = text.tree.types.at(text.tree.types.item(changes, i)).name;
        if (!is<OriginName>(name)) {
            throw new Error("A change parameter requires a declared origin");
        }
        if (form.readOrigins !== 0 || i !== 0) {
            text.out.text(", ");
        }
        parameter(text, name);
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

// A trait of Mojo by its name, or one of the runtime.
function traitName(text: mut<TypePrinter>, trait: string | Id<Binding>): void {
    if (is<string>(trait)) {
        text.intrinsic(trait);
    } else {
        text.name(trait);
    }
}

// What a shared struct can do where the arguments in its fields can: Copyable where conforms_to(K, Copyable) and …
function conditional(text: mut<TypePrinter>, trait: string | Id<Binding>, held: Run<TypeParameter>): void {
    text.out.text(", ");
    traitName(text, trait);
    for (let i: uint32 = 0; i < held.count; i += 1) {
        const parameter = text.tree.typeParameters.at(text.tree.typeParameters.item(held, i));
        text.out.text(i === 0 ? " where " : " and ");
        text.intrinsic("conforms_to");
        text.out.text("(");
        text.name(parameter.binding);
        text.out.text(", ");
        traitName(text, trait);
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
    const depth = form.depth;
    if (depth !== null) {
        text.out.text(", ");
        text.name(depth.steps);
        text.out.text(", ");
        text.name(depth.trait);
        const boxed = depth.boxed;
        const held = depth.given;
        if (boxed !== null && held !== null) {
            conditional(text, boxed, held);
        } else if (boxed !== null) {
            text.out.text(", ");
            text.name(boxed);
        }
    }
    const given = end === null ? null : end.given;
    if (given !== null) {
        conditional(text, "Deinitable", given);
    }
    const copies = form.copies.trait;
    if (copies !== null) {
        text.out.text(", ");
        text.intrinsic(copies);
    }
    const copied = form.copied;
    if (copied !== null) {
        conditional(text, "Copyable", copied);
    }
    if (end !== null && given === null && !form.copies.bits) {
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
