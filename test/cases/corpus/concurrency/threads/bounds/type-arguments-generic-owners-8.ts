class B<T extends Sendable> { constructor() {} }
function g(): void { const b: B<() => void> | null = null; }
export function main(): void {}