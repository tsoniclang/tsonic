import { replaceAll } from "common:text";
const result = "a-b-".replaceAll("-", "$&");
export function run(): string { return result; }