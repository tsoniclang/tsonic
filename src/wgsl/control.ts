import { faultBounds } from "../types/domains/operators.js";
import type { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { Bound, Test } from "../core/operations/compute.js";
import { BreakExit, ContinueExit, type Leave, ReturnExit } from "../core/operations/control.js";
import type { Faults } from "./faults.js";
import { arm, type Values } from "./values.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { concat, decimal, Expression, type Location, type Tree } from "./tree.js";
import type { Types } from "./types.js";

export function closeLoop(tree: mut<Tree>, at: Location, loops: mut<Uint32Vector>): void {
    const depth = loops.count();
    loops.truncate(depth - 1);
    if (depth > 1) {
        const parent = decimal(loops.at(depth - 2) + 1);
        tree.line(at, "if (jump != 0u) {");
        tree.line(at, concat("if (jump != ", concat(parent, "u) { break; }")));
        tree.line(at, "jump = 0u; if (resumeLoop) { continue; } break; }");
    }
}

export function leave(tree: mut<Tree>, at: Location, op: Leave, loops: Uint32Vector): boolean {
    const exit = op.exit;
    if (is<ReturnExit>(exit)) {
        const value = exit.value;
        tree.line(at, value === null ? "return;" : concat(concat("return v", decimal(value.position)), ";"));
    } else if (is<BreakExit>(exit) || is<ContinueExit>(exit)) {
        const loop = is<BreakExit>(exit) ? exit.loop.position : exit.loop.position;
        if (loops.count() === 0) return false;
        if (loops.at(loops.count() - 1) === loop) {
            tree.line(at, is<BreakExit>(exit) ? "break;" : "continue;");
        } else {
            tree.line(at, concat("jump = ", concat(decimal(loop + 1), "u;")));
            tree.line(at, is<BreakExit>(exit) ? "resumeLoop = false; break;" : "resumeLoop = true; break;");
        }
    } else return false;
    return true;
}

export function test(tree: mut<Tree>, at: Location, op: Test, values: Values, types: Types): boolean {
    const place = values.place(op.place);
    if (place === null || place.valid !== "" || op.shape !== null) return false;
    const type = values.rows.places.at(op.place).type;
    let predicate = "false";
    for (let i: uint32 = 0; i < op.arms.count; i += 1) {
        const selected = values.rows.pool.at(op.arms, i);
        const index = arm(types.program, type, selected);
        if (index === null) return false;
        predicate = concat(predicate, concat(" || ", concat(place.text, concat(".tag == ", concat(decimal(index), "u")))));
    }
    tree.assign(at, concat("v", decimal(op.result.position)), new Expression("bool", predicate));
    return true;
}

export function bound(tree: mut<Tree>, at: Location, op: Bound, values: Values, faults: mut<Faults>): boolean {
    const index = values.operand(op.index);
    const length = values.operand(op.length);
    if (index === null || length === null) return false;
    const saved = concat("index", decimal(at.operation));
    tree.line(at, concat("let ", concat(saved, concat(" = ", concat(index, ";")))));
    if (!op.fails) {
        tree.line(at, concat("let ok", concat(decimal(at.operation), " = true;")));
        return true;
    }
    tree.line(at, concat(concat(concat(concat(concat(concat("let ok", decimal(at.operation)), " = "), saved), " < "), length), ";"));
    tree.line(at, concat(concat("if (!ok", decimal(at.operation)), ") {"));
    faults.note(tree, at, faultBounds);
    tree.line(at, "}");
    return true;
}
