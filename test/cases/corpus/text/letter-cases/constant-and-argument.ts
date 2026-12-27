const text: string = "Straße ŉ ǰ İ ΟΔΟΣ ΑΣ.Α ʕΣ 𖺠Σ 𖺻Σ᫏Σ ꟒ꟓ꟱Σ";
const upper: string = text.upper();
const lower: string = text.lower();
function same(value: string): boolean { return value.upper() === upper && value.lower() === lower; }
export function run(): string { return same(text) ? upper + lower : "different"; }
export function agree(): boolean { return run() === upper + lower; }