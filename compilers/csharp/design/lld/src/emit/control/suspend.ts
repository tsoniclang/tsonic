import { design } from "../../../design.js";
import { type Verified } from "@core/bodies/verified";
import type { Shapes } from "../../layout/size.js";
import { Start, Yield, Background, Advance, Await } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import type { Routine } from "../../tree/routine.js";
import type { Frame } from "../frame/frame.js";

export function suspend(
    frame: Frame,
    id: OperationId,
    operation: Await | Background | Start | Yield,
    routine: mut<Routine>,
): boolean {
    design();
}

export function request(frame: Frame, id: OperationId, op: Advance, routine: mut<Routine>, guarded: boolean): void {
    design();
}

export function frameSlots(shapes: Shapes, code: Verified, row: mut<Routine>): void {
    design();
}

export function legalIterator(row: Routine): boolean {
    design();
}

export function directIterator(row: Routine): boolean {
    design();
}

export function nativeMoves(row: mut<Routine>): void {
    design();
}
