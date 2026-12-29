import { design } from "../../../design.js";
import { Background, type Control } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { type ImplicitlyCopyable, type mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { Routine, type RoutineForm } from "../../tree/routine.js";
import type { Projection } from "@program/targets/control/releases";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";

export class Written implements ImplicitlyCopyable {
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(form: RoutineForm, routine: Routine) {
        design();
    }
}

export function atEntry(link: mut<Link>, source: Source, routine: Routine): Routine {
    design();
}

export function waits(operation: Control): boolean {
    design();
}

export function start(frame: mut<Frame>, source: Source, projection: Projection, id: OperationId): void {
    design();
}

export function suspend(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId): void {
    design();
}

export function background(frame: mut<Frame>, source: Source, operation: Background): void {
    design();
}

export function request(frame: mut<Frame>, sequence: ExpressionId, waits: boolean): ExpressionId {
    design();
}

export function around(
    link: mut<Link>,
    source: Source,
    projection: Projection,
    routine: Routine,
    end: Block | null,
): Written {
    design();
}
