// Lowering §22. Only shared, checked runtime roles arrive here.
import type { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, type mut } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { plainType } from "../../layout/shape.js";
import { type ExpressionId, invoke1, load, method0, method1, reference, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function runtimeExpression(link: mut<Link>, id: ExternalId, role: string, given: IdList<Expression>): ExpressionId {
    if (role === "target.linux") {
        const target = link.library("std.sys.info", "CompilationTarget");
        const name = reference(link.tree, target);
        return method0(link.tree, name, "is_linux");
    }
    const signature = link.program.external(id).signature;
    if (role === "pointer.read") {
        const element = load(link.tree, given.at(0), false);
        if (plainType(link.program, signature.result)) return element;
        return method0(link.tree, element, "copy");
    }
    if (role === "pointer.write") {
        const type = link.program.input(link.program.at(signature.inputs, 1)).type;
        const input = given.at(1);
        const value = plainType(link.program, type) ? input : method0(link.tree, input, "copy");
        return method1(link.tree, given.at(0), "write", value);
    }
    if (role === "pointer.offset") {
        // Part 30 requires a signed representable displacement within the live block or one past it.
        const width = link.plain(intrinsicInt);
        const cast = typeValue(link.tree, width);
        const count = invoke1(link.tree, cast, given.at(1));
        return method1(link.tree, given.at(0), "unsafe_offset", count);
    }
    throw new Error("No expression for a selected runtime operation");
}
