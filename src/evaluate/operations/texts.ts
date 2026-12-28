import { Code8, Code16, FromCode, type ScalarUnitKind } from "../../core/operations/machine.js";
import { commonUnits, orderAt } from "../../base/text/text-order.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { toInside, toOutside } from "../../base/text/units.js";
import type { Join } from "../../core/operations/build.js";
import type { BuiltInTarget, Call } from "../../core/operations/call.js";
import type { Taken } from "../../core/storage/place.js";
import type { Verified } from "../../core/bodies/verified.js";
import { domainInt32, domainUInt8, domainUInt16, domainUInt32, type NumericDomain } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { findUnits, lastUnits, scalarAt, sliceUnits, unitLength } from "../../platform/strings.js";
import { SourceText, unitWidth, width8 } from "../../platform/text.js";
import { appendScalar, appendText, createText, finishText } from "../../platform/unicode.js";
import { kindAbsence, numeric, type Kind, kindString, kindUInt8 } from "../../types/domains/domains.js";
import { builtAfter, builtAt8, builtAt16, builtByteCount, builtCharacterCount, builtCode, builtCompare, builtContains,
    builtEnd, builtEndsWith, builtFind, builtFindLast, builtFromBytes, builtFromCode, builtIsEmpty, builtJoin, builtLower, builtNext,
    builtOffset8, builtOffset16, builtParse, builtPrevious, builtReplaceAll, builtSlice, builtSplit, builtStart, builtStartsWith, builtToBytes, builtTrim,
    builtUpper } from "../../types/builtins/operations.js";
import { type Fault, faultForeign, faultConversionRange, faultOrder, faultSeparator } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar, scalarValue, truth } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { isUnion, zeroOf } from "../state/constants.js";
import { numberIn } from "../../types/domains/numbers.js";
import { numberText } from "./digits.js";
import { before, lowerText, upperText } from "./letters.js";
import { give, type Instruction, present, takeFlat, takeLoan, elementAt, inputOf, resultOf } from "../state/location.js";
import { countAt, location } from "./lists.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { Cell, plainCell, PositionValue, TextValue, type Value, type Location } from "../state/value.js";

// Slice checks order and the text of both positions. Search and trim also stop at character boundaries.
function part(text: string, start: uint32, end: uint32): string {
    const result = sliceUnits(text, start, end);
    if (result === null) throw new Error("A position inside of a character");
    return result;
}

// Characters with the property White_Space.
function blank(scalar: uint32): boolean {
    return (scalar >= 9 && scalar <= 13) || scalar === 0x20 || scalar === 0x85 || scalar === 0xa0 || scalar === 0x1680
        || (scalar >= 0x2000 && scalar <= 0x200a) || scalar === 0x2028 || scalar === 0x2029 || scalar === 0x202f
        || scalar === 0x205f || scalar === 0x3000;
}

// The ends move by whole characters. An index strictly between them always gives a character.
function spaceAt(text: string, offset: uint32): uint32 {
    const scalar = scalarAt(text, offset);
    if (scalar === null) throw new Error("No character begins here");
    return blank(scalar) ? unitWidth(scalar) : 0;
}

function trimmed(text: string): string {
    let start: uint32 = 0;
    let end = unitLength(text);
    while (start < end) {
        const width = spaceAt(text, start);
        if (width === 0) break;
        start += width;
    }
    while (end > start) {
        const last = before(text, end);
        if (spaceAt(text, last) === 0) break;
        end = last;
    }
    return part(text, start, end);
}

// Characters, or bytes in UTF-8.
function counted(text: string, bytes: boolean): uint32 {
    let count: uint32 = 0;
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return count;
        if (bytes) count += width8(scalar);
        else count += 1;
        offset += unitWidth(scalar);
    }
}

// The bytes of a text in UTF-8.
function encoded(text: string): Uint32Vector {
    let bytes = new Uint32Vector(0xffff_ffff);
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return move(bytes);
        offset += unitWidth(scalar);
        const size = width8(scalar);
        if (size === 1) bytes.append(scalar);
        else if (size === 2) bytes.append(0xc0 | (scalar >> 6));
        else if (size === 3) bytes.append(0xe0 | (scalar >> 12));
        else bytes.append(0xf0 | (scalar >> 18));
        if (size > 3) bytes.append(0x80 | ((scalar >> 12) & 0x3f));
        if (size > 2) bytes.append(0x80 | ((scalar >> 6) & 0x3f));
        if (size > 1) bytes.append(0x80 | (scalar & 0x3f));
    }
}


// The text of bytes in UTF-8, or null if they are none.
function decoded(bytes: Uint32Vector): string | null {
    let output = createText();
    let position: uint32 = 0;
    while (position < bytes.count()) {
        const first = bytes.at(position);
        const size: uint32 = first < 0x80 ? 1 : first < 0xc0 ? 0 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : first < 0xf8 ? 4 : 0;
        if (size === 0 || size > bytes.count() - position) return null;
        let scalar = size === 1 ? first : size === 2 ? first & 0x1f : size === 3 ? first & 0xf : first & 7;
        for (let next: uint32 = 1; next < size; next += 1) {
            const byte = bytes.at(position + next);
            if ((byte & 0xc0) !== 0x80) return null;
            scalar = (scalar << 6) | (byte & 0x3f);
        }
        // Each character has exactly one form.
        if (!scalarValue(scalar) || width8(scalar) !== size) return null;
        appendScalar(output, scalar);
        position += size;
    }
    return finishText(output);
}

export function scalarUnit(machine: mut<Machine>, source: Source, site: Instruction, action: ScalarUnitKind): Fault | null {
    const code: borrow<Verified> = site.code;
    const value = takeFlat(machine, source, code, inputOf(code, site.call, 0));
    if (!is<Scalar>(value)) throw new Error("Expected a scalar");
    const unit = value.bits.word3;
    const result = resultOf(site.call);
    if (is<FromCode>(action)) {
        if (!scalarValue(unit)) return faultConversionRange;
        give(machine, result, plainCell(Scalar.character(unit)));
    } else {
        if (is<Code8>(action) && unit > 127 || is<Code16>(action) && unit > 65535) return faultConversionRange;
        const domain = is<Code8>(action) ? domainUInt8 : is<Code16>(action) ? domainUInt16 : domainUInt32;
        give(machine, result, plainCell(numberOf(unit, domain)));
    }
    return null;
}

function numberOf(value: uint32, domain: NumericDomain): Scalar { return Scalar.number(domain, new NumericBits(0, 0, 0, value)); }

// Reads the inputs of one operation and writes its result.
export class TextCall {
    private readonly code: borrow<Verified, code>;
    private readonly call: Call;
    private readonly target: BuiltInTarget;

    constructor(code: Verified, call: Call, target: BuiltInTarget) {
        this.code = code;
        this.call = call;
        this.target = target;
    }

    // These are the three flat input types of the checked text operations.
    private text(machine: mut<Machine>, source: Source, position: uint32): string {
        const value = takeFlat(machine, source, this.code, inputOf(this.code, this.call, position));
        if (!is<TextValue>(value)) throw new Error("Expected a text");
        return value.text;
    }

    private place(machine: mut<Machine>, source: Source, position: uint32): PositionValue {
        const value = takeFlat(machine, source, this.code, inputOf(this.code, this.call, position));
        if (!is<PositionValue>(value)) throw new Error("Expected a position");
        return value;
    }

    private number(machine: mut<Machine>, source: Source, position: uint32): uint32 {
        const value = takeFlat(machine, source, this.code, inputOf(this.code, this.call, position));
        if (!is<Scalar>(value)) throw new Error("Expected a number");
        return value.bits.word3;
    }

    // Null stands for the `null` of the result.
    private give(machine: mut<Machine>, source: Source, value: Value | null): null {
        const slot = resultOf(this.call);
        const type = this.code.body.rows.slots.at(slot).type;
        // Only operations with an optional result pass null.
        let cell = value === null ? zeroOf(source.types(), type) : plainCell(value);
        if (cell === null) throw new Error("Expected a type with null");
        if (value !== null && isUnion(source.types(), type)) cell = new Cell(value, this.present(source, type));
        give(machine, slot, cell);
        return null;
    }

    private present(source: Source, type: TypeId): TypeId {
        const types = source.types();
        const first = types.alternative(type, 0);
        return types.kind(first).same(kindAbsence) ? types.alternative(type, 1) : first;
    }

    private words(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): null {
        return account.takeText(unitLength(text)) ? this.give(machine, source, new TextValue(text)) : null;
    }

    private at(machine: mut<Machine>, source: Source, text: string, offset: uint32 | null): null {
        return this.give(machine, source, offset === null ? null : new PositionValue(text, offset));
    }

    private count(machine: mut<Machine>, source: Source, value: uint32): null {
        return this.give(machine, source, numberOf(value, domainUInt32));
    }

    private bytes(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): null {
        if (!account.takeRead(unitLength(text))) return null;
        const bytes = encoded(text);
        const count = bytes.count();
        if (!account.takeSteps(count) || !account.takeObject(count)) return null;
        const list = machine.memory.open(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            machine.memory.write(list, position, plainCell(numberOf(bytes.at(position), domainUInt8)));
        }
        return this.give(machine, source, list);
    }

    // The list or the slice that is the first input.
    private elements(machine: mut<Machine>, source: Source, account: mut<Account>): Location | null {
        const taken = inputOf(this.code, this.call, 0);
        const place = location(takeLoan(machine, this.code, taken));
        return account.takeSteps(countAt(machine, source, place)) ? place : null;
    }

    private element(machine: Machine, source: Source, place: Location, position: uint32, kind: Kind): Value {
        const type = source.types().existingPrimitive(kind);
        // fromBytes reads bytes and join reads texts. Neither element needs an object.
        const cell = present(machine, source, elementAt(machine, source, place, position, type), type);
        if (cell === null || cell.value === null) throw new Error("Expected a value without parts");
        return cell.value;
    }

    private fromBytes(machine: mut<Machine>, source: Source, account: mut<Account>): null {
        const list = this.elements(machine, source, account);
        if (list === null) return null;
        const count = countAt(machine, source, list);
        let bytes = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < count; position += 1) {
            const value = this.element(machine, source, list, position, kindUInt8);
            // fromBytes takes only a slice of uint8.
            if (!is<Scalar>(value)) throw new Error("Expected a byte");
            bytes.append(value.bits.word3);
        }
        const text = decoded(bytes);
        return text === null ? this.give(machine, source, null) : this.words(machine, source, account, text);
    }

    private split(machine: mut<Machine>, source: Source, account: mut<Account>, text: string, separator: string): Fault | null {
        const size = unitLength(separator);
        if (size === 0) return faultSeparator;
        const list = machine.memory.open(0);
        if (!account.takeObject(0)) return null;
        let start: uint32 = 0;
        while (true) {
            const found = findUnits(text, separator, start);
            const end = found ?? unitLength(text);
            if (!account.takeText(end - start) || !account.takeElements(1)) return null;
            machine.memory.push(list, plainCell(new TextValue(part(text, start, end))));
            if (found === null) return this.give(machine, source, list);
            start = found + size;
        }
    }

    private replaceAll(machine: mut<Machine>, source: Source, account: mut<Account>, text: string, searched: string): Fault | null {
        const by = this.text(machine, source, 2);
        const size = unitLength(searched);
        if (size === 0) return faultSeparator;
        let output = createText();
        let start: uint32 = 0;
        while (true) {
            const found = findUnits(text, searched, start);
            const end = found ?? unitLength(text);
            if (!account.takeText(end - start)) return null;
            appendText(output, part(text, start, end));
            if (found === null) return this.give(machine, source, new TextValue(finishText(output)));
            if (!account.takeText(unitLength(by))) return null;
            appendText(output, by);
            start = found + size;
        }
    }

    private together(machine: mut<Machine>, source: Source, account: mut<Account>): null {
        const list = this.elements(machine, source, account);
        const separator = this.text(machine, source, 1);
        if (list === null) return null;
        const count = countAt(machine, source, list);
        let output = createText();
        for (let position: uint32 = 0; position < count; position += 1) {
            const value = this.element(machine, source, list, position, kindString);
            // join is defined only on lists of text.
            if (!is<TextValue>(value)) throw new Error("Expected a text");
            const between = position === 0 ? "" : separator;
            if (!account.takeText(unitLength(between) + unitLength(value.text))) return null;
            appendText(output, between);
            appendText(output, value.text);
        }
        return this.give(machine, source, new TextValue(finishText(output)));
    }

    private slice(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): Fault | null {
        const from = this.place(machine, source, 1);
        const to = this.call.inputs.count === 3 ? this.place(machine, source, 2) : new PositionValue(text, unitLength(text));
        if (from.text !== text || to.text !== text) return faultForeign;
        return to.offset < from.offset ? faultOrder : this.words(machine, source, account, part(text, from.offset, to.offset));
    }

    // How many units both have in common from this place on, in whole characters. One more is charged if both texts go on.
    private common(account: mut<Account>, text: string, start: uint32, other: string): uint32 | null {
        const count = commonUnits(text, start, other);
        const ends = count === unitLength(other) || start + count === unitLength(text);
        return account.takeRead(ends ? count : count + 1) ? count : null;
    }

    // Where the searched text begins, behind the start or at it. Null also if the account does not have enough: nothing of the
    // evaluation goes on then.
    private first(account: mut<Account>, text: string, searched: string, start: uint32): uint32 | null {
        const found = searched === "" ? start : findUnits(text, searched, start);
        const end = found === null ? unitLength(text) : found + unitLength(searched);
        return account.takeRead(end - start) ? found : null;
    }

    private find(machine: mut<Machine>, source: Source, account: mut<Account>, text: string, searched: string): Fault | null {
        let start: uint32 = 0;
        if (this.call.inputs.count === 3) {
            const from = this.place(machine, source, 2);
            if (from.text !== text) return faultForeign;
            start = from.offset;
        }
        return this.at(machine, source, text, this.first(account, text, searched, start));
    }

    // Operations with two texts.
    private both(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): Fault | null {
        const operation = this.target.operation;
        const other = this.text(machine, source, 1);
        const size = unitLength(text);
        const length = unitLength(other);
        if (operation.same(builtFind)) return this.find(machine, source, account, text, other);
        if (operation.same(builtContains)) return this.give(machine, source, truth(this.first(account, text, other, 0) !== null));
        if (operation.same(builtSplit) || operation.same(builtFindLast) || operation.same(builtReplaceAll)) {
            if (!account.takeRead(size)) return null;
            if (operation.same(builtReplaceAll)) return this.replaceAll(machine, source, account, text, other);
            if (operation.same(builtSplit)) return this.split(machine, source, account, text, other);
            return this.at(machine, source, text, other === "" ? size : lastUnits(text, other));
        }
        const behind = operation.same(builtEndsWith);
        if (behind && length > size) return this.give(machine, source, truth(false));
        const common = this.common(account, text, behind ? size - length : 0, other);
        if (common === null) return null;
        if (!operation.same(builtCompare)) return this.give(machine, source, truth(common === length));
        const relation = orderAt(text, other, common);
        const sign = relation === 0 ? new NumericBits(0, 0, 0, 0) : relation > 0 ? new NumericBits(0, 0, 0, 1) : new NumericBits(0, 0, 0, 0xffff_ffff);
        return this.give(machine, source, Scalar.number(domainInt32, sign));
    }

    private position(machine: mut<Machine>, source: Source, account: mut<Account>): null {
        const operation = this.target.operation;
        const place = this.place(machine, source, 0);
        const text = place.text;
        const scalar = scalarAt(text, place.offset);
        if (operation.same(builtCode)) {
            return this.give(machine, source, scalar === null ? null : numberOf(scalar, domainUInt32));
        }
        if (operation.same(builtNext)) return this.at(machine, source, text, scalar === null ? null : place.offset + unitWidth(scalar));
        if (operation.same(builtPrevious)) return this.at(machine, source, text, place.offset === 0 ? null : before(text, place.offset));
        const other = this.text(machine, source, 1);
        const common = this.common(account, text, place.offset, other);
        if (common === null) return null;
        return this.at(machine, source, text, common === unitLength(other) ? place.offset + common : null);
    }

    private numbered(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): null {
        // Only a numeric type has parse. The target carries that type.
        const domain = numeric(source.types().kind(this.target.type));
        if (domain === null) throw new Error("Expected a number type");
        const units = unitLength(text);
        // The digits are read one by one as numbers of any size.
        if (!account.takeSteps(units)) return null;
        const bits = numberIn(new SourceText(text, 0), domain);
        return this.give(machine, source, bits === null ? null : Scalar.number(domain, bits));
    }

    // Operations that go through the whole text.
    private through(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): null {
        const operation = this.target.operation;
        if (operation.same(builtToBytes)) return this.bytes(machine, source, account, text);
        if (operation.same(builtParse)) return this.numbered(machine, source, account, text);
        if (!account.takeRead(unitLength(text))) return null;
        if (operation.same(builtByteCount)) return this.count(machine, source, counted(text, true));
        if (operation.same(builtCharacterCount)) return this.count(machine, source, counted(text, false));
        if (operation.same(builtTrim)) return this.words(machine, source, account, trimmed(text));
        if (operation.same(builtUpper)) return this.words(machine, source, account, upperText(text));
        if (operation.same(builtLower)) return this.words(machine, source, account, lowerText(text));
        // run selects exactly the operations above for a scan of one text.
        throw new Error("Unknown operation of a text");
    }

    // Operations that look at one place of the text.
    private single(machine: mut<Machine>, source: Source, account: mut<Account>, text: string): Fault | null {
        const operation = this.target.operation;
        const size = unitLength(text);
        if (operation.same(builtIsEmpty)) return this.give(machine, source, truth(size === 0));
        if (operation.same(builtStart)) return this.at(machine, source, text, 0);
        if (operation.same(builtEnd)) return this.at(machine, source, text, size);
        if (operation.same(builtSlice)) return this.slice(machine, source, account, text);
        if (operation.same(builtOffset8) || operation.same(builtOffset16)) {
            const place = this.place(machine, source, 1);
            if (place.text !== text) return faultForeign;
            const outside = toOutside(text, place.offset, operation.same(builtOffset16));
            if (!account.takeRead(outside.read)) return null;
            // Every position was made on a character boundary.
            if (outside.offset === null) throw new Error("No character begins here");
            return this.count(machine, source, outside.offset);
        }
        const number = this.number(machine, source, 1);
        if (!operation.same(builtAt8) && !operation.same(builtAt16)) throw new Error("Unknown operation of a text");
        const inside = toInside(text, number, operation.same(builtAt16));
        return account.takeRead(inside.read) ? this.at(machine, source, text, inside.offset) : null;
    }

    run(machine: mut<Machine>, source: Source, account: mut<Account>): Fault | null {
        const operation = this.target.operation;
        if (operation.same(builtJoin)) return this.together(machine, source, account);
        if (operation.same(builtFromBytes)) return this.fromBytes(machine, source, account);
        if (operation.same(builtFromCode)) {
            const scalar = this.number(machine, source, 0);
            if (!scalarValue(scalar)) return this.give(machine, source, null);
            let output = createText();
            appendScalar(output, scalar);
            return this.words(machine, source, account, finishText(output));
        }
        if (operation.same(builtAfter) || operation.same(builtNext) || operation.same(builtPrevious) || operation.same(builtCode)) {
            return this.position(machine, source, account);
        }
        const text = this.text(machine, source, 0);
        const pair = operation.same(builtSplit) || operation.same(builtReplaceAll) || operation.same(builtFind) || operation.same(builtFindLast) || operation.same(builtContains)
            || operation.same(builtStartsWith) || operation.same(builtEndsWith) || operation.same(builtCompare);
        if (pair) return this.both(machine, source, account, text);
        const all = operation.same(builtByteCount) || operation.same(builtCharacterCount) || operation.same(builtTrim) || operation.same(builtUpper)
            || operation.same(builtLower) || operation.same(builtToBytes) || operation.same(builtParse);
        return all ? this.through(machine, source, account, text) : this.single(machine, source, account, text);
    }
}

// What `${x}` gives for the value.
export function scalarText(value: Scalar): string {
    const domain = numeric(value.kind);
    if (domain !== null) return numberText(value.bits, domain);
    const holds = value.booleanValue();
    if (holds === null) return "null";
    return holds ? "true" : "false";
}

// A template part is a text, number or truth value.
function shown(value: Value): string {
    if (is<TextValue>(value)) return value.text;
    if (!is<Scalar>(value)) throw new Error("Expected a text, a number or a truth value");
    return scalarText(value);
}

export function join(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, operation: Join): null {
    let output = createText();
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const taken: Taken = code.body.rows.taken.at(code.body.rows.pool.at(operation.parts, position));
        const text = shown(takeFlat(machine, source, code, taken));
        if (!account.takeText(unitLength(text))) return null;
        appendText(output, text);
    }
    give(machine, operation.result, plainCell(new TextValue(finishText(output))));
    return null;
}
