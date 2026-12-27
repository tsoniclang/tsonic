const large: string = "Straße ŉ 𖺻".upper();
const small: string = "ΟΔΟΣ İ 𖺠".lower();
export function run(): string { return large + " " + small; }