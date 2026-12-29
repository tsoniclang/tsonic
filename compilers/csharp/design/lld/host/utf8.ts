import { design } from "../design.js";
import { Choice } from "./choice.js";
import type { InputBytes } from "./input.js";
import { SourceText } from "@platform/text";

export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean> {
    design();
}
