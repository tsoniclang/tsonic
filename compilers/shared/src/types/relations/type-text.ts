import { OrderedPositions } from "../../base/order/order.js";
import { compareScalars } from "../../base/text/text-order.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import { scalarAt } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { NumericConversion, NumericOperation } from "../domains/operators.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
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
    Equal,
    Claim,
    Capability,
    Fields,
    Either,
    Together,
    ScalarForm,
    SelectedCall,
    type TypeRange,
    StaticCalculation,
    Refinement,
    BaseSet,
    BaseProjection,
    BoundEntry,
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

    result(this: mut<TypeWriter<S>>): string {
        return finishText(this.output);
    }

    private hex(this: mut<TypeWriter<S>>, digit: uint32): void {
        appendScalar(this.output, digit < 10 ? digit + 48 : digit + 87);
    }

    private escaped(this: mut<TypeWriter<S>>, scalar: uint32, quote: uint32): void {
        if (scalar < 32 || scalar === 127) {
            this.text("\\u00");
            this.hex(scalar >> 4);
            this.hex(scalar & 15);
            return;
        }
        if (scalar === quote || scalar === 92) {
            appendScalar(this.output, 92);
        }
        appendScalar(this.output, scalar);
    }

    private value(this: mut<TypeWriter<S>>, value: Scalar | string): void {
        if (is<string>(value)) {
            this.text('"');
            let offset: uint32 = 0;
            let scalar = scalarAt(value, offset);
            while (scalar !== null) {
                this.escaped(scalar, 34);
                offset += unitWidth(scalar);
                scalar = scalarAt(value, offset);
            }
            this.text('"');
            return;
        }
        if (value.kind.same(kindChar)) {
            this.text("'");
            this.escaped(value.bits.word3, 39);
            this.text("'");
            return;
        }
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

    private terms(this: mut<TypeWriter<S>>, source: S, range: TypeRange, separator: string): void {
        for (let slot: uint32 = 0; slot < range.count; slot += 1) {
            if (slot !== 0) {
                this.text(separator);
            }
            this.type(source, source.types().argument(range, slot));
        }
    }

    private argumentsOf(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        const range = source.types().actuals(type);
        if (range.count !== 0) {
            this.text("<");
            this.terms(source, range, ", ");
            this.text(">");
        }
    }

    private expression(this: mut<TypeWriter<S>>, source: S, shape: StaticCalculation): void {
        const op = shape.operation;
        if (is<SelectedCall>(op)) {
            if (op.self !== null) {
                this.type(source, op.self);
                this.text(".");
            }
            this.text(source.nameOf(op.target));
            if (op.selection !== null) {
                this.text(op.selection);
                return;
            }
            if (op.actuals.count !== 0) {
                this.text("<");
                this.terms(source, op.actuals, ", ");
                this.text(">");
            }
        } else if (is<ScalarForm>(op)) {
            this.text(op.label);
        } else if (is<NumericOperation>(op)) {
            this.text(op.operator.label);
        } else if (is<NumericConversion>(op)) {
            this.text(op.to.name());
        } else {
            this.text("comptime");
        }
        this.text("(");
        this.terms(source, shape.operands, ", ");
        this.text(")");
    }

    private abstraction(this: mut<TypeWriter<S>>, source: S, head: ConstructorType): void {
        if (source.types().applied(head.template)) {
            this.type(source, head.template);
        } else {
            this.text(source.nameOf(head.declaration));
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
        if (is<BoundEntry>(shape)) {
            this.text("_");
            return;
        }
        if (is<ConstructorType>(shape)) {
            this.abstraction(source, shape);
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
        } else if (is<Refinement>(shape)) {
            this.type(source, shape.base);
            this.text(" & where<");
            this.text(source.nameOf(shape.call.target));
            for (let i: uint32 = 0; i < shape.inputs.count; i += 1) {
                this.text(", ");
                const input = source.types().argument(shape.inputs, i);
                if (input.same(shape.base)) {
                    this.text("_");
                } else {
                    this.type(source, input);
                }
            }
            this.text(">");
        } else if (is<BaseProjection>(shape)) {
            this.text("base(");
            this.type(source, shape.subject);
            this.text(")");
        } else if (is<BaseSet>(shape)) {
            this.text("base<");
            this.terms(source, shape.members, " | ");
            this.text(">");
        } else if (is<StaticCalculation>(shape)) {
            this.expression(source, shape);
        } else if (is<Equal>(shape)) {
            this.type(source, shape.expected);
        } else if (is<Claim>(shape)) {
            this.type(source, shape.contract);
        } else if (is<Fields>(shape)) {
            this.type(source, shape.record);
        } else if (is<Capability>(shape)) {
            this.text(shape.declaration.name);
        } else if (is<Together | Either>(shape)) {
            this.text("(");
            if (is<Either>(shape)) {
                this.terms(source, shape.terms, " | ");
            } else {
                this.terms(source, shape.terms, " & ");
            }
            this.text(")");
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
