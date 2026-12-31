import { Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { SourceText } from "../../../src/platform/text.js";
import { arrayBytes, PackedProjection } from "../../../src/core/storage/packed.js";
import { domainInt128, domainUInt128, domainFloat64, domainFloat32 } from "../../../src/names/declarations/standard.js";
import type { Program } from "../../../src/program/rows/program.js";
import { byteLimit } from "../../../src/program/assembly/packed-layouts.js";
import { NumericOperation, modeWrapping } from "../../../src/types/domains/operators.js";
import { Calculation } from "../../../src/types/domains/arithmetic.js";
import { whole } from "../../../src/types/domains/integers.js";
import { numberIn } from "../../../src/types/domains/numbers.js";
import { zeroBits } from "../../../src/types/domains/value.js";
import { opAdd, opDivide, opRemainder, opShiftRightUnsigned } from "../../../src/syntax/tokens/operators.js";

export function spelling128(value: string, signed: boolean): string | null {
    const domain = signed ? domainInt128 : domainUInt128;
    const result = numberIn(new SourceText(value, 0), domain);
    return result === null ? null : whole(result, domain);
}

export function boundary128(): boolean {
    let calc = new Calculation();
    const least = new NumericBits(0x8000_0000, 0, 0, 0);
    const last = new NumericBits(0xffff_ffff, 0xffff_ffff, 0xffff_ffff, 0xffff_ffff);
    const one = new NumericBits(0, 0, 0, 1);
    const sum = calc.calculate(new NumericOperation(opAdd, domainUInt128, modeWrapping), last, one);
    if (!is<NumericBits>(sum) || !sum.same(zeroBits)) {
        return false;
    }
    const quotient = calc.calculate(new NumericOperation(opDivide, domainInt128, modeWrapping), least, last);
    if (!is<NumericBits>(quotient) || !quotient.same(least)) {
        return false;
    }
    const rest = calc.calculate(new NumericOperation(opRemainder, domainInt128, modeWrapping), least, last);
    if (!is<NumericBits>(rest) || !rest.same(zeroBits)) {
        return false;
    }
    const shift = calc.calculate(
        new NumericOperation(opShiftRightUnsigned, domainInt128, modeWrapping),
        least,
        zeroBits,
    );
    if (!is<NumericBits>(shift) || !shift.same(least)) {
        return false;
    }
    const rounded = calc.convert(new NumericBits(0, 1, 0, 2049), domainUInt128, domainFloat64);
    if (rounded === null || !rounded.same(new NumericBits(0, 0, 0x43f0_0000, 1))) {
        return false;
    }
    const infinity = calc.convert(last, domainUInt128, domainFloat32);
    if (infinity === null || !infinity.same(new NumericBits(0, 0, 0, 0x7f80_0000))) {
        return false;
    }
    return calc.calculate(new NumericOperation(opDivide, domainInt128, modeWrapping), least, zeroBits) === null;
}

export function packedFacts(program: Program, input: uint32): List<uint32> {
    const inputs = program.instance(program.entry(0).instance).signature.inputs;
    const type = program.input(program.at(inputs, input)).type;
    const plan = program.packed(type);
    if (plan === null) {
        throw new Error("Expected a packed placement");
    }
    const size = plan.size();
    const stride = plan.stride();
    if (size === null || stride === null) {
        throw new Error("Unrepresentable packed size");
    }
    let facts = createList<uint32>();
    appendRow(facts, size.word3);
    appendRow(facts, stride.word3);
    appendRow(facts, plan.alignment());
    for (let i: uint32 = 0; i < plan.count(); i += 1) {
        const logical = plan.at(i).logical;
        appendRow(facts, logical);
        appendRow(facts, plan.field(logical).offset.word3);
    }
    return move(facts);
}

export function nestedProjection(): boolean {
    const one = new NumericBits(0, 0, 0, 1);
    const three = new NumericBits(0, 0, 0, 3);
    const at = new PackedProjection(8, one);
    const varying = at.index(three, null, byteLimit);
    const exact = at.index(three, one, byteLimit);
    if (exact === null || !exact.aligned(4) || varying === null || varying.aligned(4)) {
        return false;
    }
    return arrayBytes(byteLimit, three, byteLimit) === null && at.project(byteLimit, byteLimit) === null;
}
