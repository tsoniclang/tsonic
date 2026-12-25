import type { Body } from "../../../src/core/bodies/body.js";
import { Leave, ReturnExit } from "../../../src/core/operations/control.js";
import { is, type borrow, type uint32 } from "../../../src/platform/core.js";
import type { Program } from "../../../src/program/rows/program.js";
import { typeName } from "../../../src/types/rows/type-names.js";

export function instanceCount(program: Program): uint32 { return program.rows.instances.count(); }
export function constantCount(program: Program): uint32 { return program.rows.constants.count(); }
export function moduleConstantCount(program: Program): uint32 { return program.rows.moduleConstants.count(); }

export function returnPosition(program: Program): uint32 | null {
    const main = program.main;
    if (main === null) return null;
    const body: borrow<Body> = program.rows.instances.at(main).code.body;
    const block = body.root;
    const last = body.rows.operations.at(body.rows.operation(block, block.count - 1));
    const operation = last.operation;
    if (!is<Leave>(operation) || !is<ReturnExit>(operation.exit)) return null;
    return program.site(last.origin).start;
}

export function startResult(program: Program): string | null {
    const main = program.main;
    return main === null ? null : typeName(program.types.kind(program.rows.instances.at(main).signature.result));
}

export function classCount(program: Program): uint32 { return program.rows.classes.count(); }
export function cleanupCount(program: Program): uint32 { return program.rows.cleanups.count(); }
