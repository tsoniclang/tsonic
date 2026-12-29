import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { scalarAt } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { definitionName, spelling } from "../declarations/declaration.js";
import { parameters } from "./inputs.js";

const space: uint32 = 0x20;
const tab: uint32 = 0x09;
const lineFeed: uint32 = 0x0a;
const carriageReturn: uint32 = 0x0d;

// Without blanks, so that `f(int32, string)` and `f( int32,string )` are the same.
function appendCompact(output: mut<TextPieces>, text: string): void {
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            return;
        }
        if (scalar !== space && scalar !== tab && scalar !== lineFeed && scalar !== carriageReturn) {
            appendScalar(output, scalar);
        }
        offset += unitWidth(scalar);
    }
}

export function compact(text: string): string {
    let output = createText();
    appendCompact(output, text);
    return finishText(output);
}

// The name of a function with the types of its inputs, as they are written.
export function written(syntax: Syntax, node: NodeId): string {
    let output = createText();
    appendText(output, spelling(syntax, definitionName(syntax, node)));
    appendText(output, "(");
    const inputs = parameters(syntax, node);
    if (inputs === null) {
        throw new Error("Expected a function");
    }
    const source = syntax.fileOf(node).parsed.unit().text();
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const input = syntax.child(node, inputs.first + slot);
        const data = syntax.production(input);
        if (!is<Parameter>(data) || data.annotation === null) {
            throw new Error("Expected the type of an input");
        }
        const span = syntax.span(data.annotation.of(input));
        const text = source.slice(span.start(), span.end());
        if (slot !== 0) {
            appendText(output, ",");
        }
        if (text !== null) {
            appendCompact(output, text);
        }
    }
    appendText(output, ")");
    return finishText(output);
}
