import { attr, packed } from "lang:attributes";

attr(packed(1));
export type Header = { tag: uint8, length: uint32 };

export function main(): void {}
