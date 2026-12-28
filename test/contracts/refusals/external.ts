import { attr, native } from "lang:attributes";
import { Send } from "lang:capabilities";

attr(native({ category: "owner", release: "platform" }));
declare class Device implements Send {}

export function main(): void {}
