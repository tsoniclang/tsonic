class C { constructor() {} }
function f(...v: Slice<C>): void {}
export function run(): void { const c = new C(); f(c); }