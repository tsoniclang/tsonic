import { toLowercase, toUppercase } from "common:text";
const text: string = "Straße ŉ ǰ İ ΟΔΟΣ ΑΣ.Α ʕΣ 𖺠Σ 𖺻Σ᫏Σ ꟒ꟓ꟱Σ";
const upper: string = text.toUppercase();
const lower: string = text.toLowercase();
function same(value: string): boolean { return value.toUppercase() === upper && value.toLowercase() === lower; }
export function run(): string { return same(text) ? upper + lower : "different"; }
export function agree(): boolean { return run() === upper + lower; }