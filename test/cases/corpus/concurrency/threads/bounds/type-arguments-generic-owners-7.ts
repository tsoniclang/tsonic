class B<T extends Sendable> { constructor() {} }
function g<X>(): void { const b = new B<X>(); }
export function main(): void {}