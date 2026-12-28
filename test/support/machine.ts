import { Error, type uint32 } from "@platform/core";
import type { Carrier } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import {
    type Kind, kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32, kindInt64, kindUInt64
} from "@types/domains/domains";
import {
    machineFixture, fixtureCarrier, validFixture, validPair, refuseMalformed, validDriverAndConditions
} from "@../test/program/machine.tsonic";
import { Stated, Required, Unknown, None, Residual, coversCondition } from "@source/conditions";
import type { RuntimeFunction } from "../../src/runtime/catalog.js";
import { arrayKind, carrierOf, instruction } from "../../src/emit/operations/machine.js";

// The SA fixture has its own closed type table. Keep it out of the writer.
function carrier(type: TypeId): Carrier | null {
    const row = fixtureCarrier(type);
    return row === null ? null : carrierOf(row);
}

function element(width: uint32): Kind {
    if (width === 1) return kindInt8;
    if (width === 2) return kindUInt8;
    if (width === 3) return kindInt16;
    if (width === 4) return kindUInt16;
    if (width === 5) return kindInt32;
    if (width === 6) return kindUInt32;
    if (width === 7) return kindInt64;
    if (width === 8) return kindUInt64;
    if (width === 9) return kindBoolean;
    return kindInt32;
}

function select(index: uint32, specialized: boolean, width: uint32): RuntimeFunction {
    const fixture = machineFixture(index);
    if (fixture === null || !fixture.valid()) throw new Error("Invalid shared fixture");
    const target = fixture.target;
    return instruction(target, carrier(target.type), element(width), fixture.inputs.types().count(), specialized);
}

export function symbolFor(index: uint32, specialized: boolean, width: uint32): string {
    return select(index, specialized, width).name;
}

export function fileFor(index: uint32, specialized: boolean, width: uint32): string {
    return select(index, specialized, width).file.name;
}

export function blockKind(width: uint32): string { return arrayKind(element(width)); }

export function shape(index: uint32): boolean { return validFixture(index); }
export function pair(success: uint32, failure: uint32): boolean { return validPair(success, failure); }

export function delivery(): boolean {
    if (!refuseMalformed() || !validDriverAndConditions()) return false;
    const contract = new Stated(new Residual("one owner"));
    return coversCondition(contract, new Required()) && coversCondition(new Unknown(), new None())
        && !coversCondition(new Unknown(), new Required()) && !coversCondition(new None(), new Unknown())
        && !coversCondition(new Stated(new Residual("  ")), new Required());
}
