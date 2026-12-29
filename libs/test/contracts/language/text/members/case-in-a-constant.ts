import { toLowercase, toUppercase } from "common:text";
const large: string = "Straße ŉ 𖺻".toUppercase();
const small: string = "ΟΔΟΣ İ 𖺠".toLowercase();
export function run(): string { return large + " " + small; }