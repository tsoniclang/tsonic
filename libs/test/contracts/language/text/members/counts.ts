import { byteCount, characterCount, isEmpty } from "common:text";
export function run(text: string): string { return `${text.isEmpty()} ${text.byteCount()} ${text.characterCount()}`; }