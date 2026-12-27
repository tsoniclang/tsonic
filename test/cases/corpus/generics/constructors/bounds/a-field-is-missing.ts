class H<T extends { x: int32, y: int32 }> { }
type With<F extends typefn<[{ x: int32 }]>> = int32;
export function f(x: With<H>): void { }