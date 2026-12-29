import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Error, type uint32 } from "@platform/core";
import {
    type Kind,
    kindBoolean,
    kindInt8,
    kindUInt8,
    kindInt16,
    kindUInt16,
    kindInt32,
    kindUInt32,
    kindInt64,
    kindUInt64,
} from "@types/domains/domains";
import {
    machineFixture,
    fixtureCarrier,
    validFixture,
    validPair,
    refuseMalformed,
    validDriverAndConditions,
} from "@../test/program/machine.tsonic";
import { Stated, Required, Unknown, None, Residual, coversCondition } from "@source/conditions";
import type { RuntimeFunction } from "../../src/runtime/catalog.js";
import { arrayKind, instruction } from "../../src/emit/operations/machine.js";

function element(width: uint32): Kind {
    if (width === 1) {
        return kindInt8;
    }
    if (width === 2) {
        return kindUInt8;
    }
    if (width === 3) {
        return kindInt16;
    }
    if (width === 4) {
        return kindUInt16;
    }
    if (width === 5) {
        return kindInt32;
    }
    if (width === 6) {
        return kindUInt32;
    }
    if (width === 7) {
        return kindInt64;
    }
    if (width === 8) {
        return kindUInt64;
    }
    if (width === 9) {
        return kindBoolean;
    }
    return kindInt32;
}

function select(index: uint32, specialized: boolean, width: uint32): RuntimeFunction {
    const fixture = machineFixture(index);
    if (fixture === null || !fixture.valid()) {
        throw new Error("Invalid shared fixture");
    }
    const target = fixture.target;
    return instruction(
        target,
        fixtureCarrier(target.type),
        element(width),
        fixture.inputs.types().count(),
        specialized,
    );
}

export function symbolFor(index: uint32, specialized: boolean, width: uint32): string {
    return select(index, specialized, width).name;
}

export function fileFor(index: uint32, specialized: boolean, width: uint32): string {
    return select(index, specialized, width).file.name;
}

export function blockKind(width: uint32): string {
    return arrayKind(element(width));
}

export function shape(index: uint32): boolean {
    return validFixture(index);
}
export function pair(success: uint32, failure: uint32): boolean {
    return validPair(success, failure);
}

export function delivery(): boolean {
    if (!refuseMalformed() || !validDriverAndConditions()) {
        return false;
    }
    const contract = new Stated(new Residual("one owner"));
    return (
        coversCondition(contract, new Required()) &&
        coversCondition(new Unknown(), new None()) &&
        !coversCondition(new Unknown(), new Required()) &&
        !coversCondition(new None(), new Unknown()) &&
        !coversCondition(new Stated(new Residual("  ")), new Required())
    );
}

export function otherBody(program: Program): InstanceId {
    const main = program.main;
    if (main === null || program.instances() !== 2) {
        throw new Error("Expected an application with one other body");
    }
    return new Id<InstanceKey>(main.position === 0 ? 1 : 0);
}
