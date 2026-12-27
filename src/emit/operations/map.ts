import type { Shapes } from "../../layout/size.js";
import { absence } from "../../layout/union.js";
import { optionalTags } from "../values/union.js";
import type { Body } from "@core/bodies/body";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Find } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
import { type BuiltIn, builtClear, builtCount, builtExclude, builtFound, builtGet,
    builtInclude, builtMap, builtPut, builtReplace, builtReserve, builtSet, builtTake } from "@types/builtins/operations";
import { tableType, storage, movableOnly } from "../../layout/shape.js";
import { Binary, DefaultValue, Literal, MemberCall, Reference } from "../../tree/expression.js";
import { Type } from "../../tree/type.js";
import { Assign } from "../../tree/statement.js";
import { operand, whole } from "../slots/operand.js";
import { placeValue } from "../values/place.js";

function method(built: BuiltIn): string | null {
    if (built.same(builtGet)) return "Get";
    if (built.same(builtPut)) return "Put";
    if (built.same(builtReplace)) return "Replace";
    if (built.same(builtTake)) return "Remove";
    if (built.same(builtInclude)) return "Include";
    if (built.same(builtExclude)) return "Exclude";
    if (built.same(builtCount)) return "Count";
    if (built.same(builtReserve)) return "Reserve";
    if (built.same(builtClear)) return "Clear";
    return null;
}

export function mapCall(shapes: Shapes, rows: Body, row: Call, target: BuiltInTarget, lookups: mut<Set<uint32>>): Assign | null {
    const program: borrow<Program> = shapes.program;
    const built = target.operation;
    const slot = row.result;
    if (built.same(builtMap) || built.same(builtSet)) {
        if (slot === null) return null;
        let init = new Assign(slot.position, new DefaultValue());
        init.install = true;
        return move(init);
    }
    if (row.inputs.count === 0) return null;
    const receiver = whole(shapes, rows.taken(rows.at(row.inputs, 0)));
    if (!is<Reference>(receiver)) return null;
    if (built.same(builtFound)) {
        if (slot === null) return null;
        const zero = new Literal(new Type("uint"), 0, 0);
        return new Assign(slot.position, new Binary(move(receiver), "!=", zero, null));
    }
    const type = tableType(shapes, target.type);
    const name = method(built);
    if (type === null || name === null) return null;
    if (type.policy !== null && built.same(builtGet) && movableOnly(shapes, program.types.argument(target.type, 1))) return null;
    const discard = slot === null && (type.ownsElements() || type.policy !== null);
    let operation = name;
    if (discard && built.same(builtReplace)) operation = "Put";
    if (discard && built.same(builtTake)) operation = "Discard";
    if (discard && built.same(builtGet)) operation = "ReadAndEnd";
    let call = new MemberCall(move(receiver), operation);
    // One number per map type. It can come from another table or an
    // earlier iteration. Put checks it against the live entries.
    if (operation === "Get") lookups.add(target.type.position);
    if (operation === "Get" || (operation === "Put" && lookups.has(target.type.position))) call.lookup = target.type.position;
    const takes = built.same(builtPut) || built.same(builtReplace) || built.same(builtInclude);
    for (let i: uint32 = 1; i < row.inputs.count; i += 1) {
        let value = whole(shapes, rows.taken(rows.at(row.inputs, i)));
        if (value === null) return null;
        if (takes && ((i === 1 && type.textKey) || (i === 2 && type.ownsElements())) && is<Reference>(value)) value.take = true;
        call.arguments.add(move(value));
    }
    const optional = built.same(builtGet) || built.same(builtReplace) || built.same(builtTake);
    if (slot !== null && optional) {
        call.tags = optionalTags(program, program.types.argument(target.type, 1));
        call.optional = new Type(absence(program, rows.slot(slot).type) ? "byte" : `T${rows.slot(slot).type.position}`);
    }
    let result = new Assign(slot === null ? null : slot.position, move(call));
    result.install = optional && slot !== null && storage(shapes, rows.slot(slot).type);
    return move(result);
}

export function find(shapes: Shapes, rows: Body, row: Find): Assign | null {
    const map = placeValue(shapes, rows, row.map);
    const key = operand(shapes, rows, row.key);
    if (map === null || key === null) return null;
    let call = new MemberCall(move(map), row.fails ? "Require" : "Find");
    call.arguments.add(move(key));
    return new Assign(row.result.position, move(call));
}
