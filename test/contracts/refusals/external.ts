import { attr, native } from "lang:attributes";
import { Sendable } from "lang:capabilities";

attr(native({ category: "owner", release: "platform" }));
declare class Device implements Sendable {}

export function main(): void {}
