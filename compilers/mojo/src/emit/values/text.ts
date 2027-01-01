import { operatorAdd } from "../../tree/operator.js";
import { domainBFloat16, domainFloat16, domainFloat32 } from "@names/declarations/standard";
import { floating, kindBoolean, kindChar, numeric } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeTextof16, runtimeTextof32, runtimeTextof64 } from "../../runtime/catalog.js";
import { Choice, type Expression, Take } from "../../tree/expression.js";
import { intrinsicChr, intrinsicInt, intrinsicString } from "../../tree/intrinsic.js";
import { binary, invoke, typeValue, text, type ExpressionId } from "../frame/expression.js";
import { plainInvoke } from "../adapters/view.js";
import { runtimeCall } from "../adapters/apply.js";
import { typed } from "./number.js";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";

// The constructor of String reads its parts. A transfer into it would have no effect.
export function join(frame: mut<Frame>, given: IdList<Expression>, texts: boolean): ExpressionId {
    const parts = readParts(frame, given);
    if (texts && parts.count() === 2) {
        return binary(frame.link.tree, operatorAdd, parts.at(0), parts.at(1));
    }
    const type = frame.link.plain(intrinsicString);
    const callee = typeValue(frame.link.tree, type);
    return invoke(frame.link.tree, callee, parts);
}

export function readParts(frame: mut<Frame>, given: IdList<Expression>): IdList<Expression> {
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < given.count(); i += 1) {
        const row = frame.link.tree.expressions.at(given.at(i));
        parts.append(is<Take>(row) ? row.place : given.at(i));
    }
    return move(parts);
}

export function showPart(frame: mut<Frame>, type: TypeId, given: ExpressionId): ExpressionId {
    const kind = frame.link.program.types.storageKind(type);
    if (kind.same(kindChar)) {
        const scalar = frame.link.tree.form(given).literal ? given : plainInvoke(frame.link, intrinsicInt, given);
        return plainInvoke(frame.link, intrinsicChr, scalar);
    }
    if (kind.same(kindBoolean)) {
        const yes = text(frame.link.tree, "true");
        const no = text(frame.link.tree, "false");
        return frame.link.tree.addExpression(new Choice(given, yes, no));
    }
    const domain = numeric(kind);
    if (domain === null) {
        return given;
    }
    const shown = typed(frame.link, domain, given);
    if (!floating(domain)) {
        return shown;
    }
    const small = domain.same(domainFloat16) || domain.same(domainBFloat16);
    return runtimeCall(
        frame.link,
        small ? runtimeTextof16 : domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64,
        shown,
    );
}
