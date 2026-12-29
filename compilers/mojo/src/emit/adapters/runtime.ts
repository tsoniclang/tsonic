// Lowering §22. Only shared, checked runtime roles arrive here.
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, type mut } from "@platform/core";
import { faultFile } from "../../runtime/files.js";
import { type Expression, Member } from "../../tree/expression.js";
import { TruthName, type Type } from "../../tree/type.js";
import { valueType } from "../types/typing.js";
import { intrinsicInt, intrinsicUntracked } from "../../tree/intrinsic.js";
import { plainType } from "../../layout/shape.js";
import {
    type ExpressionId,
    invoke,
    invoke0,
    invoke1,
    load,
    member,
    method0,
    method1,
    reference,
    typeValue,
} from "../frame/expression.js";
import { localCall } from "./local.js";
import type { Link } from "../frame/link.js";

// Lowering §23.2. A damaged installation is outside the catchable failure route.
export function damaged(link: mut<Link>, message: ExpressionId): ExpressionId {
    const abort = link.library("std.os", "abort");
    const callee = reference(link.tree, abort);
    return invoke1(link.tree, callee, message);
}

// §22.1.2. The span already starts at the caller's offset. The raw
// carrier is common to both modes. A read address stays read only.
function spanAddress(link: mut<Link>, view: ExpressionId, change: boolean): ExpressionId {
    let pointer = method0(link.tree, view, "unsafe_ptr");
    if (!change) {
        let mode = new IdList<Type>();
        mode.append(link.plain(new TruthName(true)));
        const set = link.tree.types.run(mode);
        const cast = link.tree.expressions.add(new Member(pointer, "unsafe_mut_cast", set));
        pointer = invoke0(link.tree, cast);
    }
    let origins = new IdList<Type>();
    origins.append(link.plain(intrinsicUntracked));
    const types = link.tree.types.run(origins);
    const untracked = link.tree.expressions.add(new Member(pointer, "unsafe_origin_cast", types));
    return invoke0(link.tree, untracked);
}

export function runtimeExpression(
    link: mut<Link>,
    loop: ExpressionId | null,
    id: ExternalId,
    role: string,
    given: IdList<Expression>,
    place: ExpressionId,
): ExpressionId {
    if (role === "failure.host") {
        const name = link.library(faultFile, "raiseHost");
        const callee = reference(link.tree, name);
        return invoke(link.tree, callee, given);
    }
    if (role === "failure.detail") {
        const detail = member(link.tree, given.at(0), "detail");
        return method0(link.tree, detail, "copy");
    }
    if (role === "failure.damaged") {
        return damaged(link, given.at(0));
    }
    if (role === "target.linux") {
        const target = link.library("std.sys.info", "CompilationTarget");
        const name = reference(link.tree, target);
        return method0(link.tree, name, "is_linux");
    }
    if (
        role === "task.suspend" ||
        role === "task.spawn" ||
        role === "task.background" ||
        role === "thread.spawn" ||
        role === "thread.join" ||
        role === "failure.claim" ||
        role === "loop.idle" ||
        role === "diagnostics.stack" ||
        role === "pointer.heapAllocate" ||
        role === "pointer.freeBlock" ||
        role === "pointer.copyPrefix"
    ) {
        return localCall(link, loop, id, role, given, place);
    }
    const signature = link.program.external(id).signature;
    if (role === "pointer.address") {
        const span = link.program.input(link.program.at(signature.inputs, 0));
        return spanAddress(link, given.at(0), span.content.mutable());
    }
    if (role === "pointer.cast") {
        // §22.1.1. The closed return type fixes the new element. The native operation
        // changes neither address nor origin and makes no access to the pointee.
        const element = link.program.types.argument(signature.result, 0);
        let argumentsList = new IdList<Type>();
        argumentsList.append(valueType(link, element));
        const types = link.tree.types.run(argumentsList);
        const method = link.tree.expressions.add(new Member(given.at(0), "unsafe_bitcast", types));
        return invoke0(link.tree, method);
    }
    if (role === "pointer.read") {
        const element = load(link.tree, given.at(0), false);
        if (plainType(link.program, signature.result)) {
            return element;
        }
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
