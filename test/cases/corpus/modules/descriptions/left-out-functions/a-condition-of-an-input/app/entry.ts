export declare function a(x: boolean): void;
export declare function b(): void;
export function f(): void { unsafe(() => a(true)); b(); }