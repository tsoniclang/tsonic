import { scalarCode8, scalarCode16, scalarFromCode, type ScalarMethod } from "../../core/operations/machine.js";
import type { Join } from "../../core/operations/build.js";
import type { Taken } from "../../core/storage/place.js";
import type { Verified } from "../../core/bodies/verified.js";
import { domainUInt8, domainUInt16, domainUInt32, type NumericDomain } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { unitLength } from "../../platform/strings.js";
import { appendScalar, appendText, createText, finishText } from "../../platform/unicode.js";
import { kindChar, numeric } from "../../types/domains/domains.js";
import { type Fault, faultConversionRange } from "../../types/domains/operators.js";
import { Scalar, scalarValue } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { numberText } from "./digits.js";
import { give, type Instruction, takeFlat, inputOf, resultOf } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { plainCell, TextValue, type Value } from "../state/value.js";

export function scalarUnit(
    machine: mut<Machine>,
    source: Source,
    site: Instruction,
    action: ScalarMethod,
): Fault | null {
    const code: borrow<Verified> = site.code;
    const value = takeFlat(machine, source, code, inputOf(code, site.call, 0));
    if (!is<Scalar>(value)) {
        throw new Error("Expected a scalar");
    }
    const unit = value.bits.word3;
    const result = resultOf(site.call);
    if (scalarFromCode.same(action)) {
        if (!scalarValue(unit)) {
            return faultConversionRange;
        }
        give(machine, result, plainCell(Scalar.character(unit)));
    } else {
        if ((scalarCode8.same(action) && unit > 127) || (scalarCode16.same(action) && unit > 65535)) {
            return faultConversionRange;
        }
        const domain = scalarCode8.same(action) ? domainUInt8 : scalarCode16.same(action) ? domainUInt16 : domainUInt32;
        give(machine, result, plainCell(numberOf(unit, domain)));
    }
    return null;
}

function numberOf(value: uint32, domain: NumericDomain): Scalar {
    return Scalar.number(domain, new NumericBits(0, 0, 0, value));
}
// What `${x}` gives for the value.
export function scalarText(value: Scalar): string {
    if (value.kind.same(kindChar)) {
        let output = createText();
        appendScalar(output, value.bits.word3);
        return finishText(output);
    }
    const domain = numeric(value.kind);
    if (domain !== null) {
        return numberText(value.bits, domain);
    }
    const holds = value.booleanValue();
    if (holds === null) {
        return "null";
    }
    return holds ? "true" : "false";
}

// A template part is a text, character, number or truth value.
function shown(value: Value): string {
    if (is<TextValue>(value)) {
        return value.text;
    }
    if (!is<Scalar>(value)) {
        throw new Error("Expected a text, a character, a number or a truth value");
    }
    return scalarText(value);
}

export function join(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Join,
): null {
    let output = createText();
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const taken: Taken = code.body.rows.taken.at(code.body.rows.pool.at(operation.parts, position));
        const text = shown(takeFlat(machine, source, code, taken));
        if (!account.takeText(unitLength(text))) {
            return null;
        }
        appendText(output, text);
    }
    give(machine, operation.result, plainCell(new TextValue(finishText(output))));
    return null;
}
