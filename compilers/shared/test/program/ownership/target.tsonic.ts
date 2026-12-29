import type { Program } from "@program/rows/program";
import type { uint32 } from "@platform/core";

export function sizeOfEntry(program: Program): uint32 {
    return program.instance(program.entry(0).instance).code.body.operationCount();
}
