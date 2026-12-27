function f(k: mut<() => void>): void { const j = (): void => k(); }
export function main(): void {}