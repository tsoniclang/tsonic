import {domainBFloat16,domainFloat16,domainFloat32} from "@names/declarations/standard";
import { floating,kindBoolean,numeric } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeTextof16,runtimeTextof32,runtimeTextof64 } from "../../runtime/catalog.js";
import { Choice } from "../../tree/expression.js";
import { intrinsicString } from "../../tree/intrinsic.js";
import { invoke,typeValue,text } from "../frame/expression.js";
import { runtimeCall } from "../adapters/apply.js";
import { typed } from "./number.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function join(frame: mut<Frame>, parts: IdList<Expression>): ExpressionId {
    const type=frame.link.plain(intrinsicString);
const callee=typeValue(frame.link.tree,type);
return invoke(frame.link.tree,callee,parts);
}

export function showPart(frame:mut<Frame>,type:TypeId,given:ExpressionId):ExpressionId{
 const kind=frame.link.program.types.kind(type);
 if(kind.same(kindBoolean)){
        const yes = text(frame.link.tree, "true");
        const no = text(frame.link.tree, "false");
        return frame.link.tree.expressions.add(new Choice(given, yes, no));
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
