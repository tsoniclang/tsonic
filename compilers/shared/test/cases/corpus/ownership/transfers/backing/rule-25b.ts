function take(xs: owned<string[]>): void {}
function fresh(): string[] { return ["new"]; }
class Bag { readonly a: string[]; b: int32; constructor() { this.a = fresh(); this.b = 1; } }
export function run(): void { let p = new Bag(); take(move(p.a)); const k = p.b; p.a = fresh(); }