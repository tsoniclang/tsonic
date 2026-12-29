import { joinParts } from "../values/build.js";
import { Forms } from "../types/typing.js";
import { Id } from "@base/identity/id";
import { Access, place } from "../values/place.js";
import type { Verified } from "@core/bodies/verified";
import type { Constant } from "@core/storage/constant";
import type { Operand, Taken } from "@core/storage/place";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { removeValue } from "./space.js";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { constant } from "../values/constant.js";

export function taken(tree: mut<Tree>, frame: Frame, program: Program, value: Taken): Id<Expression> | null {
    if (is<Id<Constant>>(value)) {
        return constant(tree, new Forms(program, frame.layout), value);
    }
    const name = frame.name(value);
    if (tree.bindings.at(name).parts !== null) {
        const forms = new Forms(program, frame.layout);
        return joinParts(
            tree,
            forms,
            name,
            frame.layout.selection.bodies.code(program, frame.uses.body).body.slot(value).type,
            true,
        );
    }
    const variable = tree.read(name);
    if (tree.bindings.at(name).manual) {
        return removeValue(tree, variable);
    }
    return variable;
}

export function operand(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    value: Operand,
): Id<Expression> | null {
    if (is<Id<Constant>>(value)) {
        return constant(tree, new Forms(program, frame.layout), value);
    }
    return place(tree, frame, program, code, new Access(value, false, false));
}
