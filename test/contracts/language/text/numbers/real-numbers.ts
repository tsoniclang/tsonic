import { parseFloat32, parseFloat64 } from "common:text";
export function run(text: string): string { return `${parseFloat64(text) ?? -1.0} ${parseFloat32(text) ?? -1.0}`; }