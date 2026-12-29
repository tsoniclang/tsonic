// Only the two call signatures are intrinsic. The open names belong to the requesting module.
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import { appendRow, type List } from "../../platform/list.js";
import { appendText, type TextPieces } from "../../platform/unicode.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { DeclaredType } from "./symbol.js";

export const astName = "ast";

export function appendAstNames(names: mut<List<string>>): void {
    appendRow(names, astName);
}

export function appendAst(text: mut<TextPieces>): void {
    appendText(text, "export declare function ast<T>(): TypeAst;\n");
    appendText(text, "export declare function ast(reference: TypeReference): TypeAst;\n");
}

export class GraphNames implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly result: DeclaredType;
    readonly reference: DeclaredType;
    readonly arrow: DeclaredType;

    constructor(site: NodeId, result: DeclaredType, reference: DeclaredType, arrow: DeclaredType) {
        this.site = site;
        this.result = result;
        this.reference = reference;
        this.arrow = arrow;
    }

    same(other: GraphNames): boolean {
        return this.result.owner.same(other.result.owner) && this.reference.owner.same(other.reference.owner)
            && this.arrow.owner.same(other.arrow.owner);
    }
}
