class B<T extends Send> { constructor() {} }
function g(): void { const b: B<() => void> | null = null; }
export function main(): void {}