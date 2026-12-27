class H<T extends { x: int32 }> { }
type With<F extends typefn<[{ x: string }]>> = int32;
export function f(x: With<H>): void { }