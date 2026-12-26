import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import { CallableConstant } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { type BuiltIn, builtDivide, builtGroup, builtGroupEnd, builtGroupStart, builtMatch, builtMatchEnd,
    builtMatches, builtMatchStart, builtMatchText, builtNamed, builtNamedEnd, builtNamedStart,
    builtRegExp, builtRewrite, builtRewriteAll, builtSwap, builtSwapAll, builtTest } from "@types/builtins/operations";
import { storage } from "../../layout/shape.js";
import { tagged } from "../../layout/union.js";
import { MemberCall, Reference, TextCall } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { whole } from "../slots/operand.js";

function operation(built: BuiltIn): string | null {
    if (built.same(builtRegExp)) return "Create";
    if (built.same(builtTest)) return "Test";
    if (built.same(builtMatch)) return "Find";
    if (built.same(builtMatches)) return "FindAll";
    if (built.same(builtSwap)) return "Swap";
    if (built.same(builtSwapAll)) return "SwapAll";
    if (built.same(builtRewrite)) return "Rewrite";
    if (built.same(builtRewriteAll)) return "RewriteAll";
    if (built.same(builtDivide)) return "Divide";
    return null;
}

function member(built: BuiltIn): string | null {
    if (built.same(builtMatchText)) return "Value";
    if (built.same(builtMatchStart)) return "Start";
    if (built.same(builtMatchEnd)) return "EndPosition";
    if (built.same(builtGroup) || built.same(builtNamed)) return "Group";
    if (built.same(builtGroupStart) || built.same(builtNamedStart)) return "First";
    if (built.same(builtGroupEnd) || built.same(builtNamedEnd)) return "Last";
    return null;
}

function createCall(program: Program, rows: BodyRows, row: Call, built: BuiltIn): TextCall | MemberCall | null {
    const name = operation(built);
    if (name === null) {
        const property = member(built);
        if (property === null) return null;
        const hit = rows.taken.at(rows.pool.at(row.inputs, 0));
        if (!is<Id<Slot>>(hit)) return null;
        return new MemberCall(new Reference(hit.position), property);
    }
    let call = new TextCall(name);
    call.owner = "Pattern";
    if (built.same(builtRewrite) || built.same(builtRewriteAll)) {
        const target = rows.taken.at(rows.pool.at(row.inputs, 2));
        if (is<Id<Slot>>(target)) call.callback = rows.slots.at(target).type.position;
        else {
            const input = program.rows.constants.at(target);
            if (!is<CallableConstant>(input)) return null;
            call.callback = input.type.position;
        }
    }
    return move(call);
}

export function patternCall(shapes: Shapes, rows: BodyRows, row: Call, built: BuiltIn): Assign | null {
    const program: borrow<Program> = shapes.program;
    let call = createCall(program, rows, row, built);
    const slot = row.result;
    if (call === null || slot === null) return null;
    for (let i: uint32 = is<MemberCall>(call) ? 1 : 0; i < row.inputs.count; i += 1) {
        const value = whole(shapes, rows.taken.at(rows.pool.at(row.inputs, i)));
        if (value === null) return null;
        if (is<MemberCall>(call)) call.arguments.add(move(value));
        else call.arguments.add(move(value));
    }
    const result = rows.slots.at(slot).type;
    if (tagged(program, result)) {
        const optional = new Type(`T${result.position}`);
        if (is<MemberCall>(call)) call.optional = optional;
        else call.optional = optional;
    }
    let assign = new Assign(slot.position, move(call));
    assign.install = storage(shapes, result);
    return move(assign);
}
