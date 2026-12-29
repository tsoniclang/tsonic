import { fromBytes } from "common:text";
const result = fromBytes([65, 195, 169, 226, 130, 172, 240, 159, 152, 128]);
export function run(): string | null { return result; }