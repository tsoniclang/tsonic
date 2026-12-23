import { appendNumber } from "../base/digits.js";
import type { InstanceId } from "../core/key.js";
import type { ClassLayout, InterfaceLayout } from "../core/layout.js";
import type { Run } from "../core/run.js";
import { NumericDomain, Library } from "../names/standard.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { appendText, createText, finishText, type TextPieces } from "../platform/unicode.js";
import { kindAbsence, kindArray, kindBoolean, kindCallable, kindInterface, kindList, kindNever, kindNominal, kindStaticValue,
    kindString, kindUnion, kindVoid, kindEntry } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { signedInteger, widthOf } from "../types/numbers.js";
import type { PassingMode, TypeId, TypeRow } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { Program } from "./program.js";

// A type can have a text that is much longer than the program, so only this many types are written.
const most: uint32 = 64;

class TypeWriter {
    private output: TextPieces;
    private left: uint32;

    constructor() {
        this.output = createText();
        this.left = most;
    }

    text(this: mut<TypeWriter>, text: string): void { appendText(this.output, text); }

    result(): string { return finishText(this.output); }

    // A bit pattern that no short text describes is not shown.
    private value(this: mut<TypeWriter>, value: Scalar): void {
        const logical = value.booleanValue();
        const domain = value.kind.subject;
        if (logical !== null) this.text(logical ? "true" : "false");
        else if (!is<NumericDomain>(domain) || widthOf(domain) > 32 || (signedInteger(domain) && value.bits.low >= 0x8000_0000)) this.text("…");
        else appendNumber(this.output, value.bits.low);
    }

    private passed(this: mut<TypeWriter>, program: Program, type: TypeId, mode: PassingMode): void {
        if (mode.read()) {
            this.type(program, type);
            return;
        }
        this.text(mode.mutable() ? "mut<" : "owned<");
        this.type(program, type);
        this.text(">");
    }

    private callable(this: mut<TypeWriter>, program: Program, type: TypeId): void {
        this.text("(");
        for (let slot: uint32 = 0; slot < program.types.parameterCount(type); slot += 1) {
            if (slot !== 0) this.text(", ");
            this.passed(program, program.types.parameterType(type, slot), program.types.parameterAccess(type, slot));
        }
        this.text(") => ");
        const access = program.types.resultBinding(type).access;
        const result = program.types.resultType(type);
        if (access.value()) {
            this.type(program, result);
            return;
        }
        this.text(access.mutable() ? "mut<" : "borrow<");
        this.type(program, result);
        this.text(">");
    }

    private union(this: mut<TypeWriter>, program: Program, type: TypeId): void {
        for (let arm: uint32 = 0; arm < program.types.alternativeCount(type); arm += 1) {
            const alternative = program.types.alternative(type, arm);
            const grouped = program.types.kind(alternative).same(kindCallable);
            if (arm !== 0) this.text(" | ");
            if (grouped) this.text("(");
            this.type(program, alternative);
            if (grouped) this.text(")");
        }
    }

    private applied(this: mut<TypeWriter>, program: Program, name: string, type: TypeId): void {
        this.text(name);
        const count = program.types.argumentCount(type);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            this.text(slot === 0 ? "<" : ", ");
            this.type(program, program.types.argument(type, slot));
        }
        if (count !== 0) this.text(">");
    }

    // `int32[2][]` is an array of two lists. The outer brackets come first.
    private array(this: mut<TypeWriter>, program: Program, type: TypeId): void {
        const types: borrow<Types> = program.types;
        let element = type;
        while (types.kind(element).same(kindArray) || types.kind(element).same(kindList)) element = types.argument(element, 0);
        const kind = types.kind(element);
        const grouped = kind.same(kindCallable) || kind.same(kindUnion);
        if (grouped) this.text("(");
        this.type(program, element);
        if (grouped) this.text(")");
        let around = type;
        while (!around.same(element)) {
            this.text("[");
            if (types.kind(around).same(kindArray)) this.type(program, types.argument(around, 1));
            this.text("]");
            around = types.argument(around, 0);
        }
    }

    type(this: mut<TypeWriter>, program: Program, type: TypeId): void {
        if (this.left === 0) {
            this.text("…");
            return;
        }
        this.left -= 1;
        const kind = program.types.kind(type);
        const subject = kind.subject;
        if (is<NumericDomain>(subject)) this.text(subject.name);
        else if (kind.same(kindArray) || kind.same(kindList)) this.array(program, type);
        else if (is<Library>(subject)) this.applied(program, subject.name, type);
        else if (kind.same(kindNominal) || kind.same(kindInterface)) this.applied(program, declared(program, type), type);
        else if (kind.same(kindUnion)) this.union(program, type);
        else if (kind.same(kindCallable)) this.callable(program, type);
        else if (kind.same(kindStaticValue)) this.value(program.types.staticValue(type));
        else if (kind.same(kindBoolean)) this.text("boolean");
        else if (kind.same(kindString)) this.text("string");
        else if (kind.same(kindAbsence)) this.text("null");
        else if (kind.same(kindNever)) this.text("never");
        else if (kind.same(kindEntry)) this.text("entry");
        else if (kind.same(kindVoid)) this.text("void");
        else throw new Error("Open type in a program");
    }

    list(this: mut<TypeWriter>, program: Program, types: Run<TypeRow>): void {
        for (let position: uint32 = 0; position < types.count; position += 1) {
            this.text(position === 0 ? "<" : ", ");
            this.type(program, program.rows.pool.at(types, position));
        }
        if (types.count !== 0) this.text(">");
    }
}

function declared(program: Program, type: TypeId): string {
    const layout: ClassLayout | InterfaceLayout | null = program.rows.classLayout(type) ?? program.rows.interfaceLayout(type);
    if (layout === null) return "…";
    if (is<ClassLayout>(layout)) return layout.name;
    return layout.name;
}

// The type as a program writes it, for people. It is no identity: two classes of different modules can have the same text.
export function textOfType(program: Program, type: TypeId): string {
    let writer = new TypeWriter();
    writer.type(program, type);
    return writer.result();
}

// The name of a function with its closed arguments, for people: `combine<int32, Point>`, `Box<string>.get`.
export function textOfInstance(program: Program, id: InstanceId): string {
    const instance = program.rows.instances.at(id);
    const owner = instance.application.owner;
    let writer = new TypeWriter();
    if (owner !== null) {
        writer.type(program, owner);
        writer.text(".");
    }
    writer.text(instance.name);
    writer.list(program, instance.application.actuals);
    return writer.result();
}
