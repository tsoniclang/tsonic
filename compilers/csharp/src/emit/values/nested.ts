// The `V | null` of a generic class whose V is a union or has a null of its own, such as the result of
// Map<string, int32 | string>.get. Source null is one state, so closed code has one level.
import { Id } from "@base/identity/id";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Written } from "../../layout/scopes.js";
import { itemType } from "../../layout/typing.js";
import { Reference, Syntax } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// The absent outer level holds the absent inner one.
export function flatten(frame: mut<Frame>, source: Source, type: TypeId, value: uint32): uint32 {
    const actual = frame.routine.expressionTypes[value];
    if (!actual.nestedOptional) {
        return value;
    }
    const outer = frame.type;
    const closed = actual.closed === null ? type : new Id<TypeRow>(actual.closed);
    const inside = itemType(source.layout.shapes, null, new Written(null, closed, 0));
    let result: uint32;
    if (actual.optional) {
        frame.type = inside;
        result = frame.add(new Syntax(["", ".Item"], [value]));
    } else {
        const place = is<Reference>(frame.routine.expressions[value]);
        const held = place ? value : frame.hold(value, "in ", null);
        frame.type = inside;
        const none = `) ? default(${inside.keyword}) : `;
        result = frame.add(new Syntax(["(global::Tsonic.Runtime.Absent.Is(in ", none, ")"], [held, held]));
    }
    frame.type = outer;
    return result;
}
