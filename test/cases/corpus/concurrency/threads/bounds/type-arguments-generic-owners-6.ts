class B<T extends Sendable> { constructor() {} }
function g(): void { const b = new B<() => void>(); }
export function main(): void {}