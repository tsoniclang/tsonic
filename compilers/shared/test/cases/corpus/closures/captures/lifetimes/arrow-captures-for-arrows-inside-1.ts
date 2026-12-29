function f(): void { let n = 1; let k = (): void => { let j = (): void => { n = 2; }; j(); }; n = 3; k(); }
export function main(): void {}