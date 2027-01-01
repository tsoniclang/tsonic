import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { runtimeForget, runtimeTakefrom } from "../../runtime/catalog.js";
import { Take } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { runtimeCall } from "../adapters/apply.js";
import { type ExpressionId, method0, take, temporaryName } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { kindVoid } from "@types/domains/domains";

// Whether Mojo follows what is in the place: a variable, a field of one, or one of the object that a constructor makes.
export function followed(tree: Tree, value: ExpressionId): boolean {
    return tree.form(value).place.followed;
}

// Whether Mojo can move the content out of the place with `^`. It moves nothing out of a place behind a `ref`.
export function movable(tree: Tree, value: ExpressionId): boolean {
    const form = tree.form(value);
    return form.place.followed && !form.place.lent;
}

// A type whose values Mojo copies like numbers, so that it knows no move of them.
export function still(program: Program, type: TypeId): boolean {
    return plainType(program, type) || program.types.kind(type).same(kindVoid);
}

// `x^`, or the value out of a place that Mojo does not follow. The moves of a few types are not written.
export function movedOut(link: mut<Link>, type: TypeId, place: ExpressionId): ExpressionId {
    const home = link.tree.keptIn(place);
    if (home !== null) {
        return method0(link.tree, home, "take");
    }
    if (still(link.program, type) && !link.tree.passes(place)) {
        return place;
    }
    const row = link.tree.expressions.at(place);
    if (is<Take>(row) || is<AbsentLiteral>(row)) {
        return place;
    }
    return movable(link.tree, place) ? take(link.tree, place) : runtimeCall(link, runtimeTakefrom, place);
}

// All fields have already gone to their new owners, including register values.
export function emptiedRecord(link: mut<Link>, type: TypeId, place: ExpressionId): Evaluate {
    const gone = movedOut(link, type, place);
    const end = runtimeCall(link, runtimeForget, gone);
    return new Evaluate(end, true);
}

// An open expression goes on to what takes it over. If it got a name on the way, this is the last use of it.
export function onward(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    return !still(link.program, type) && temporaryName(link.tree, value) ? take(link.tree, value) : value;
}
