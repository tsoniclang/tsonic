function f(): void { let n = 1; let j = (): void => { n = 2; }; const k = (): void => { j(); }; }
export function main(): void {}