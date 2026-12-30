import { OrderedPositions } from "../../base/order/order.js";
import { compareScalars } from "../../base/text/text-order.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import {
    kindChar,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindCallable,
    kindInterface,
    kindList,
    kindNever,
    kindNominal,
    kindStaticValue,
    kindString,
    kindRecord,
    kindUnion,
    kindVariable,
    kindVoid,
} from "../domains/domains.js";
import type { Types } from "../formation/formation.js";
import { whole } from "../domains/integers.js";
import { typeName } from "../rows/type-names.js";
import {
    Application,
    StaticCalculation,
    ConstructorType,
    type PassingMode,
    type TypeId,
    type Variable,
} from "../rows/type-rows.js";
import type { Scalar } from "../domains/value.js";

// A type can have a text that is much longer than the program, so only this many types are written.
export const longestText: uint32 = 64;

// Where the text of a type gets its rows and names from.
export interface TypeSource {
    types(): borrow<Types, this>;
    nameOf(declaration: DeclarationId): string;
    nameOfParameter(variable: Variable): string;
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

    text(this: mut<TypeWriter<S>>, text: string): void {
        appendText(this.output, text);
    }

    result(): string {
        return finishText(this.output);
    }

    private value(this: mut<TypeWriter<S>>, value: Scalar): void {
        const logical = value.booleanValue();
        const domain = value.kind.domain();
        if (logical !== null) {
            this.text(logical ? "true" : "false");
        } else if (domain !== null) {
            this.text(whole(value.bits, domain));
        } else {
            throw new Error("Expected a static argument");
        }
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
            if (slot !== 0) {
                this.text(", ");
            }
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
            if (!first) {
                this.text(" | ");
            }
            first = false;
            if (grouped) {
                this.text("(");
            }
            this.type(source, alternative);
            if (grouped) {
                this.text(")");
            }
        }
        if (absent) {
            this.text(" | null");
        }
    }

    // Each member can have the same part of what is left, whatever the order.
    private members(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const types: borrow<Types> = source.types();
        const count = types.alternativeCount(type);
        const share = (this.left - (this.left % count)) / count;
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
            if (grouped) {
                member.text("(");
            }
            member.type(source, alternative);
            if (grouped) {
                member.text(")");
            }
            this.left -= share - member.left;
            appendRow(texts, member.result());
        }
        const order = new OrderedPositions(rowCount(texts), (left, right) =>
            compareScalars(rowAt(texts, left), rowAt(texts, right)),
        );
        for (let place: uint32 = 0; place < order.count(); place += 1) {
            if (place !== 0) {
                this.text(" | ");
            }
            this.text(rowAt(texts, order.at(place)));
        }
        if (absent) {
            this.text(" | null");
        }
    }

    private record(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        this.text("{ ");
        for (let position: uint32 = 0; position < source.types().argumentCount(type); position += 1) {
            if (position !== 0) {
                this.text(", ");
            }
            this.text(source.types().fieldName(type, position));
            this.text(": ");
            const access = source.types().fieldAccess(type, position);
            if (!access.owned()) {
                this.text(access.mutable() ? "mut<" : "borrow<");
            }
            this.type(source, source.types().argument(type, position));
            if (!access.owned()) {
                this.text(">");
            }
        }
        this.text(" }");
    }

    private argumentsOf(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const count = source.types().argumentCount(type);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            this.text(slot === 0 ? "<" : ", ");
            this.type(source, source.types().argument(type, slot));
        }
        if (count !== 0) {
            this.text(">");
        }
    }

    // `int32[2][]` is an array of two lists. The outer brackets come first.
    private array(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const types: borrow<Types> = source.types();
        let element = type;
        while (types.kind(element).same(kindArray) || types.kind(element).same(kindList)) {
            element = types.argument(element, 0);
        }
        const kind = types.kind(element);
        const grouped = kind.same(kindCallable) || kind.same(kindUnion) || types.at(element).contract !== null;
        if (grouped) {
            this.text("(");
        }
        this.type(source, element);
        if (grouped) {
            this.text(")");
        }
        let around = type;
        while (!around.same(element)) {
            this.text("[");
            if (types.kind(around).same(kindArray)) {
                this.type(source, types.argument(around, 1));
            }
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
        const contract = source.types().at(type).contract;
        if (contract !== null) {
            const callable = source.types().kind(contract.base).same(kindCallable);
            if (contract.once) {
                this.text("once<");
            } else if (callable) {
                this.text("(");
            }
            this.type(source, contract.base);
            if (contract.once) {
                this.text(">");
            } else if (callable) {
                this.text(")");
            }
            if (contract.sends) {
                this.text(" & Send");
            }
            if (contract.shares) {
                this.text(" & Sync");
            }
            return;
        }
        const shape = source.types().at(type).shape;
        if (is<ConstructorType>(shape)) {
            this.text(source.nameOf(shape.declaration));
            return;
        }
        const kind = source.types().kind(type);
        const subject = kind.domain();
        if (subject !== null) {
            this.text(subject.name());
        } else if (kind.same(kindArray) || kind.same(kindList)) {
            this.array(source, type);
        } else if (kind.library()) {
            this.text(kind.family().name());
            this.argumentsOf(source, type);
        } else if (kind.same(kindNominal) || kind.same(kindInterface)) {
            this.text(source.nameOf(source.types().nominalOwner(type)));
            this.argumentsOf(source, type);
        } else if (is<Application>(shape)) {
            this.type(source, shape.head);
            this.argumentsOf(source, type);
        } else if (kind.same(kindUnion)) {
            this.union(source, type);
        } else if (kind.same(kindRecord)) {
            this.record(source, type);
        } else if (kind.same(kindCallable)) {
            this.callable(source, type);
        } else if (is<StaticCalculation>(shape)) {
            const member = source.types().calculations.declaration(shape.site);
            if (member === null || shape.parameter !== null) {
                this.text("local constant");
            } else {
                this.text(source.nameOf(shape.declaration));
                this.text(".");
                this.text(source.nameOf(member));
            }
        } else if (kind.same(kindStaticValue)) {
            this.value(source.types().staticValue(type));
        } else if (kind.same(kindBoolean)) {
            this.text("boolean");
        } else if (kind.same(kindChar)) {
            this.text("char");
        } else if (kind.same(kindString)) {
            this.text("string");
        } else if (kind.same(kindAbsence)) {
            this.text("null");
        } else if (kind.same(kindNever)) {
            this.text("never");
        } else if (kind.same(kindVoid)) {
            this.text("void");
        } else if (kind.same(kindVariable)) {
            this.text(source.nameOfParameter(source.types().variable(type)));
        } else {
            this.text(typeName(kind));
        }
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
