class B<T extends Send> { constructor() {} }
function g<X>(): void { const b = new B<X>(); }
export function main(): void {}