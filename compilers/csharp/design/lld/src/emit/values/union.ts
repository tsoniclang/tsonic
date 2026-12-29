import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
import { Assign } from "../../tree/statement.js";

export function optionalTags(program: Program, element: TypeId): uint32[] {
    design();
}

export function test(shapes: Shapes, rows: Body, operation: Test): Assign | null {
    design();
}

export function widenValue(shapes: Shapes, code: Verified, id: OperationId, operation: Widen): Assign | null {
    design();
}
