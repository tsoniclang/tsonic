function widen(x: mut<string>): mut<string | null, x> { return x; }
export function run():string{let x="a";return widen(x)??"none";}