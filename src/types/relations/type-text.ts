import { appendNumber } from "../../base/text/digits.js";
import { compareScalars } from "../../base/text/text-order.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { NumericDomain, Library } from "../../names/declarations/standard.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { kindAbsence, kindArray, kindBoolean, kindCallable, kindInterface, kindList, kindNever, kindNominal, kindStaticValue,
    kindString, kindRecord, kindUnion, kindVariable, kindVoid, kindEntry } from "../domains/domains.js";
import type { Types } from "../formation/formation.js";
import { signedInteger, widthOf } from "../domains/numbers.js";
import { typeName } from "../rows/type-names.js";
import { StaticCalculation, ConstructorType, type PassingMode, type TypeId, type Variable } from "../rows/type-rows.js";
import type { Scalar } from "../domains/value.js";

// A type can have a text that is much longer than the program, so only this many types are written.
export const longestText: uint32 = 64;

// Where the text of a type gets its rows and names from.
export interface TypeSource {
    types(): borrow<Types, this>;
    nameOf(declaration: DeclarationId): string;
    nameOfParameter(variable: Variable): string;
}

// How many of the texts come before this one. Of equal ones the first does.
function textsBefore(texts: List<string>, position: uint32): uint32 {
    let count: uint32 = 0;
    for (let other: uint32 = 0; other < rowCount(texts); other += 1) {
        const order = compareScalars(rowAt(texts, other), rowAt(texts, position));
        if (order < 0 || (order === 0 && other < position)) count += 1;
    }
    return count;
}

export class TypeWriter<S extends TypeSource> {
    private output: TextPieces;
    private left: uint32;
    // Whether the members of a union stand in the order of their texts, so that the text of a type does not depend on what the
    // compiler has met first.
    private readonly settled: boolean;

    constructor(longest: uint32, settled: boolean) {
        this.output = createText();
        this.left = longest;
        this.settled = settled;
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

    // With `null` at the end, as programs write it.
    private union(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        if (this.settled) {
            this.members(source, type);
            return;
        }
        let absent = false;
        let first = true;
        for (let arm: uint32 = 0; arm < source.types().alternativeCount(type); arm += 1) {
            const alternative = source.types().alternative(type, arm);
            if (source.types().kind(alternative).same(kindAbsence)) {
                absent = true;
                continue;
            }
            const grouped = source.types().kind(alternative).same(kindCallable);
            if (!first) this.text(" | ");
            first = false;
            if (grouped) this.text("(");
            this.type(source, alternative);
            if (grouped) this.text(")");
        }
        if (absent) this.text(" | null");
    }

    // Each member can have the same part of what is left, whatever the order.
    private members(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const types: borrow<Types> = source.types();
        const count = types.alternativeCount(type);
        const share = (this.left - this.left % count) / count;
        let texts = createList<string>();
        let absent = false;
        for (let arm: uint32 = 0; arm < count; arm += 1) {
            const alternative = types.alternative(type, arm);
            if (types.kind(alternative).same(kindAbsence)) {
                absent = true;
                continue;
            }
            const grouped = types.kind(alternative).same(kindCallable);
            let member = new TypeWriter<S>(share, true);
            if (grouped) member.text("(");
            member.type(source, alternative);
            if (grouped) member.text(")");
            this.left -= share - member.left;
            appendRow(texts, member.result());
        }
        for (let place: uint32 = 0; place < rowCount(texts); place += 1) {
            if (place !== 0) this.text(" | ");
            for (let position: uint32 = 0; position < rowCount(texts); position += 1) {
                if (textsBefore(texts, position) === place) this.text(rowAt(texts, position));
            }
        }
        if (absent) this.text(" | null");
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
        else if (is<StaticCalculation>(shape)) {
            const member = source.types().calculations.declaration(shape.site);
            if (member === null || shape.parameter !== null) this.text("local constant");
            else {
                this.text(source.nameOf(shape.declaration));
                this.text(".");
                this.text(source.nameOf(member));
            }
        }
        else if (kind.same(kindStaticValue)) this.value(source.types().staticValue(type));
        else if (kind.same(kindBoolean)) this.text("boolean");
        else if (kind.same(kindString)) this.text("string");
        else if (kind.same(kindAbsence)) this.text("null");
        else if (kind.same(kindNever)) this.text("never");
        else if (kind.same(kindEntry)) this.text("entry");
        else if (kind.same(kindVoid)) this.text("void");
        else if (kind.same(kindVariable)) this.text(source.nameOfParameter(source.types().variable(type)));
        else this.text(typeName(kind));
    }
}

// The type as a program writes it, for people. It is no identity: two classes of different modules can have the same text.
export function writtenType<S extends TypeSource>(source: S, type: TypeId): string {
    let writer = new TypeWriter<S>(longestText, false);
    writer.type(source, type);
    return writer.result();
}

// The same text for every order of the files and of what is in them.
export function settledType<S extends TypeSource>(source: S, type: TypeId): string {
    let writer = new TypeWriter<S>(longestText, true);
    writer.type(source, type);
    return writer.result();
}
