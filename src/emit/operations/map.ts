import { IdList } from "@base/identity/list";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Find } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { type BuiltIn, builtClear, builtCount, builtExclude, builtFound, builtGet, builtInclude, builtPut,
    builtReplace, builtReserve, builtTake } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, type mut } from "@platform/core";
import { MapShape } from "../../layout/model/shape.js";
import { runtimeEntry, runtimeGet, runtimeInclude, runtimePut, runtimeReplace, runtimeTake } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicMap, intrinsicSet } from "../../tree/intrinsic.js";
import { create, type ExpressionId, member, invokeMember } from "../frame/expression.js";
import { Closed } from "../frame/closed.js";
import type { Frame } from "../frame/frame.js";
import { copied } from "../adapters/helper.js";
import { operand, placeValue } from "../values/place.js";
import { releaser } from "../releases/release.js";
import { faultSite, type Source } from "../frame/source.js";
import { orNothing } from "../values/unknown.js";
import { emptied } from "../releases/unwind.js";

// new Map() or new Set()
export function newMap(frame: mut<Frame>, source: Source, type: TypeId): ExpressionId {
    const shape = source.layout.shapes.at(type);
    if (!is<MapShape>(shape)) throw new Error("Expected a map or a set");
    const callee = frame.link.tree.expressions.add(shape.value === null ? intrinsicSet : intrinsicMap);
    return create(frame.link.tree, callee, new IdList<Expression>());
}

// The entry of a key, or whether there is one. If `null` stands for a missing entry, it is the entry or `undefined`, and a
// condition takes both as they are.
export function findEntry(frame: mut<Frame>, source: Source, id: OperationId, operation: Find): ExpressionId {
    const map = placeValue(frame, source, operation.map);
    const key = operand(frame, source, operation.key);
    let inputs = new IdList<Expression>();
    if (!operation.fails) {
        inputs.append(key);
        return invokeMember(frame.link.tree, map, operation.misses ? "get" : "has", inputs);
    }
    inputs.append(map);
    inputs.append(key);
    frame.locate(inputs, faultSite(source, id, "Index"));
    return frame.link.invoke(runtimeEntry, inputs);
}

// An independent value, or null if the map has no such key.
function get(frame: mut<Frame>, source: Source, operation: Call, element: TypeId, inputs: IdList<Expression>): ExpressionId {
    const found = frame.link.invoke(runtimeGet, inputs);
    const value = orNothing(frame, source, element, found);
    const result = operation.result;
    return result === null ? value : copied(frame.link, source.layout, source.slot(result).type, value);
}

function clear(frame: mut<Frame>, source: Source, type: TypeId, shape: MapShape, map: ExpressionId): ExpressionId {
    if (source.layout.releasing.has(type)) {
        const types = new Closed(source.program, source.layout);
        return emptied(frame.link, types, shape, map);
    }
    return invokeMember(frame.link.tree, map, "clear", new IdList<Expression>());
}

// The call of an operation of a map or a set of this type, or null if nothing is left to do.
export function mapCall(frame: mut<Frame>, source: Source, operation: Call, target: BuiltInTarget, inputs: mut<IdList<Expression>>, used: boolean): ExpressionId | null {
    const wanted: BuiltIn = target.operation;
    const map = inputs.at(0);
    if (wanted.same(builtFound)) return map;
    if (wanted.same(builtCount)) return member(frame.link.tree, map, "size");
    if (wanted.same(builtInclude)) {
        if (used) return frame.link.invoke(runtimeInclude, inputs);
        let key = new IdList<Expression>();
        key.append(inputs.at(1));
        return invokeMember(frame.link.tree, map, "add", key);
    }
    if (wanted.same(builtExclude)) {
        let key = new IdList<Expression>();
        key.append(inputs.at(1));
        return invokeMember(frame.link.tree, map, "delete", key);
    }
    const shape = source.layout.shapes.at(target.type);
    if (!is<MapShape>(shape)) throw new Error("Expected a map or a set");
    if (wanted.same(builtClear)) return clear(frame, source, target.type, shape, map);
    const value = shape.value;
    if (wanted.same(builtPut) || wanted.same(builtGet) || wanted.same(builtReplace) || wanted.same(builtTake)) {
        if (value === null) throw new Error("Expected a map");
        if (source.layout.maps.plain(target.type) && (wanted.same(builtPut) || wanted.same(builtGet))) {
            let args = new IdList<Expression>();
            args.append(inputs.at(1));
            if (wanted.same(builtPut)) {
                args.append(inputs.at(2));
                return invokeMember(frame.link.tree, map, "set", args);
            }
            const found = invokeMember(frame.link.tree, map, "get", args);
            return orNothing(frame, source, value, found);
        }
        if (wanted.same(builtGet)) return get(frame, source, operation, value, inputs);
        if (!wanted.same(builtPut)) {
            const old = frame.link.invoke(wanted.same(builtTake) ? runtimeTake : runtimeReplace, inputs);
            return orNothing(frame, source, value, old);
        }
        inputs.append(releaser(frame.link, source.program, source.layout, value));
        return frame.link.invoke(runtimePut, inputs);
    }
    if (!wanted.same(builtReserve)) throw new Error("Unknown operation of a map");
    // JavaScript has no such operation. What computes the inputs still runs.
    frame.effect(map);
    frame.effect(inputs.at(1));
    return null;
}
