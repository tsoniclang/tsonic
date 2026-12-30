// A text from bytes. `false` says that they are no UTF-8, and `true` that they are too many.
import { fromBytes } from "common:text";
import { Choice } from "./choice.js";
import type { InputBytes } from "./input.js";
import { SourceText } from "@platform/text";

function refused(tooMany: boolean): Choice<SourceText, boolean> {
    let choice = new Choice<SourceText, boolean>();
    choice.right = tooMany;
    return move(choice);
}

export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean> {
    const count = bytes.content.len();
    if (count > byteLimit) {
        return refused(true);
    }
    const text = fromBytes(bytes.content);
    if (text === null) {
        return refused(false);
    }
    let choice = new Choice<SourceText, boolean>();
    choice.left = new SourceText(text, count);
    return move(choice);
}
