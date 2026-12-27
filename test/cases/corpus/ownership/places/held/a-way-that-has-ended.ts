class Bag { xs: int32[]; constructor() { this.xs = [1, 2]; } }
function no(): uint32 { throw new Error("no"); }
export function run(): int32 { let bag = new Bag(); let p: mut<Bag> = bag; bag = new Bag(); try { return p.xs[no()]; } catch { return 1; } }