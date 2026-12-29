import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { OperationId } from "@core/operations/operation";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { UnpackList, Unpack } from "@core/operations/parts";
import type { Routine } from "../../tree/routine.js";

export function unpack(program: Program, rows: Body, operation: Unpack, routine: mut<Routine>): void {
    design();
}

export function unpackList(
    shapes: Shapes,
    rows: Body,
    row: UnpackList,
    id: OperationId,
    routine: mut<Routine>,
): boolean {
    design();
}
