function f(): void { let j = (): void => {}; const k = (): void => { j(); }; k(); }
export function main(): void {}