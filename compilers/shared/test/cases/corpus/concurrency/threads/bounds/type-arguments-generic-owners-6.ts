class B<T extends Send> { constructor() {} }
function g(): void { const b = new B<() => void>(); }
export function main(): void {}