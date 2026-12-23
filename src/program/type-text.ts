import { appendNumber } from "../base/digits.js";
import type { InstanceId } from "../core/key.js";
import type { DeclarationId } from "../names/declaration.js";
import { NumericDomain, Library } from "../names/standard.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { appendText, createText, finishText, type TextPieces } from "../platform/unicode.js";
import { kindAbsence, kindArray, kindBoolean, kindCallable, kindInterface, kindList, kindNever, kindNominal, kindStaticValue,
    kindString, kindRecord, kindUnion, kindVoid, kindEntry } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { signedInteger, widthOf } from "../types/numbers.js";
import { ConstructorType, type PassingMode, type TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { Program } from "./program.js";

// A type can have a text that is much longer than the program, so only this many types are written.
const most: uint32 = 64;

// Where the text of a type gets its rows and names from.
export interface TypeSource {
    types(): borrow<Types, this>;
    nameOf(declaration: DeclarationId): string;
}

class ProgramSource implements TypeSource {
    private readonly program: borrow<Program, program>;

    constructor(program: Program) { this.program = program; }

    types(): borrow<Types> { return this.program.types; }
    nameOf(declaration: DeclarationId): string { return this.program.rows.nameOfDeclaration(declaration); }
}

class TypeWriter<S extends TypeSource> {
    private output: TextPieces;
    private left: uint32;

    constructor() {
        this.output = createText();
        this.left = most;
    }

    text(this: mut<TypeWriter<S>>, text: string): void { appendText(this.output, text); }

    result(): string { return finishText(this.output); }

    // A bit pattern that no short text describes is not shown.
    private value(this: mut<TypeWriter<S>>, value: Scalar): void {
        const logical = value.booleanValue();
        const domain = value.kind.subject;
        if (logical !== null) this.text(logical ? "true" : "false");
        else if (!is<NumericDomain>(domain) || widthOf(domain) > 32 || (signedInteger(domain) && value.bits.low >= 0x8000_0000)) this.text("…");
        else appendNumber(this.output, value.bits.low);
    }

    private passed(this: mut<TypeWriter<S>>, source: S, type: TypeId, mode: PassingMode): void {
        if (mode.read()) {
            this.type(source, type);
            return;
        }
        this.text(mode.mutable() ? "mut<" : "owned<");
        this.type(source, type);
        this.text(">");
    }

    private callable(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        this.text("(");
        for (let slot: uint32 = 0; slot < source.types().parameterCount(type); slot += 1) {
            if (slot !== 0) this.text(", ");
            this.passed(source, source.types().parameterType(type, slot), source.types().parameterAccess(type, slot));
        }
        this.text(") => ");
        const access = source.types().resultBinding(type).access;
        const result = source.types().resultType(type);
        if (access.value()) {
            this.type(source, result);
            return;
        }
        this.text(access.mutable() ? "mut<" : "borrow<");
        this.type(source, result);
        this.text(">");
    }

    private union(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        for (let arm: uint32 = 0; arm < source.types().alternativeCount(type); arm += 1) {
            const alternative = source.types().alternative(type, arm);
            const grouped = source.types().kind(alternative).same(kindCallable);
            if (arm !== 0) this.text(" | ");
            if (grouped) this.text("(");
            this.type(source, alternative);
            if (grouped) this.text(")");
        }
    }

    private record(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        this.text("{ ");
        for (let position: uint32 = 0; position < source.types().argumentCount(type); position += 1) {
            if (position !== 0) this.text(", ");
            this.text(source.types().fieldName(type, position));
            this.text(": ");
            this.type(source, source.types().argument(type, position));
        }
        this.text(" }");
    }

    private applied(this: mut<TypeWriter<S>>, source: S, name: string, type: TypeId): void {
        this.text(name);
        const count = source.types().argumentCount(type);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            this.text(slot === 0 ? "<" : ", ");
            this.type(source, source.types().argument(type, slot));
        }
        if (count !== 0) this.text(">");
    }

    // `int32[2][]` is an array of two lists. The outer brackets come first.
    private array(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const types: borrow<Types> = source.types();
        let element = type;
        while (types.kind(element).same(kindArray) || types.kind(element).same(kindList)) element = types.argument(element, 0);
        const kind = types.kind(element);
        const grouped = kind.same(kindCallable) || kind.same(kindUnion);
        if (grouped) this.text("(");
        this.type(source, element);
        if (grouped) this.text(")");
        let around = type;
        while (!around.same(element)) {
            this.text("[");
            if (types.kind(around).same(kindArray)) this.type(source, types.argument(around, 1));
            this.text("]");
            around = types.argument(around, 0);
        }
    }

    type(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        if (this.left === 0) {
            this.text("…");
            return;
        }
        this.left -= 1;
        const shape = source.types().at(type).shape;
        if (is<ConstructorType>(shape)) {
            this.text(source.nameOf(shape.declaration));
            return;
        }
        const kind = source.types().kind(type);
        const subject = kind.subject;
        if (is<NumericDomain>(subject)) this.text(subject.name);
        else if (kind.same(kindArray) || kind.same(kindList)) this.array(source, type);
        else if (is<Library>(subject)) this.applied(source, subject.name, type);
        else if (kind.same(kindNominal) || kind.same(kindInterface)) this.applied(source, source.nameOf(source.types().nominalOwner(type)), type);
        else if (kind.same(kindUnion)) this.union(source, type);
        else if (kind.same(kindRecord)) this.record(source, type);
        else if (kind.same(kindCallable)) this.callable(source, type);
        else if (kind.same(kindStaticValue)) this.value(source.types().staticValue(type));
        else if (kind.same(kindBoolean)) this.text("boolean");
        else if (kind.same(kindString)) this.text("string");
        else if (kind.same(kindAbsence)) this.text("null");
        else if (kind.same(kindNever)) this.text("never");
        else if (kind.same(kindEntry)) this.text("entry");
        else if (kind.same(kindVoid)) this.text("void");
        else throw new Error("Open type in a program");
    }
}

// The type as a program writes it, for people. It is no identity: two classes of different modules can have the same text.
export function writtenType<S extends TypeSource>(source: S, type: TypeId): string {
    let writer = new TypeWriter<S>();
    writer.type(source, type);
    return writer.result();
}

export function textOfType(program: Program, type: TypeId): string { return writtenType(new ProgramSource(program), type); }

// The name of a function with its closed arguments, for people: `combine<int32, Point>`, `Box<string>.get`.
export function textOfInstance(program: Program, id: InstanceId): string {
    const instance = program.rows.instances.at(id);
    const source = new ProgramSource(program);
    const owner = instance.application.owner;
    const actuals = instance.application.actuals;
    let writer = new TypeWriter<ProgramSource>();
    if (owner !== null) {
        writer.type(source, owner);
        writer.text(".");
    }
    writer.text(instance.name);
    for (let position: uint32 = 0; position < actuals.count; position += 1) {
        writer.text(position === 0 ? "<" : ", ");
        writer.type(source, program.rows.pool.at(actuals, position));
    }
    if (actuals.count !== 0) writer.text(">");
    return writer.result();
}
