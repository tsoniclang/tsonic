class Row { v: Unknown[]; constructor(v: Unknown) { this.v = [v]; } }
function g<T extends Shareable>(x: T): void {}
export function f(v: Unknown): void { g(new Row(v)); }