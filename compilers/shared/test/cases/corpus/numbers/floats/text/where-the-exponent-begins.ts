function show(x: float64): string { return `${x}`; }
const c0: string = show(100000000000000000000.0);
const c1: string = show(999999999999999900000.0);
const c2: string = show(1e21);
const c3: string = show(0.000001);
const c4: string = show(0.0000001);
const c5: string = show(0.00000099);
const c6: string = show(123e-20);
const c7: string = show(-1e21);
const c8: string = show(-0.0000001);
export function run(): string[] { return [c0 === show(100000000000000000000.0) ? show(100000000000000000000.0) : "different", c1 === show(999999999999999900000.0) ? show(999999999999999900000.0) : "different", c2 === show(1e21) ? show(1e21) : "different", c3 === show(0.000001) ? show(0.000001) : "different", c4 === show(0.0000001) ? show(0.0000001) : "different", c5 === show(0.00000099) ? show(0.00000099) : "different", c6 === show(123e-20) ? show(123e-20) : "different", c7 === show(-1e21) ? show(-1e21) : "different", c8 === show(-0.0000001) ? show(-0.0000001) : "different"]; }