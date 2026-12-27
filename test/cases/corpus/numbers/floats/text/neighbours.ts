function show(x: float64): string { return `${x}`; }
const c0: string = show(0.1);
const c1: string = show(0.10000000000000002);
const c2: string = show(0.30000000000000004);
const c3: string = show(9007199254740991.0);
const c4: string = show(9007199254740993.0);
const c5: string = show(1.7976931348623157e308);
const c6: string = show(1.7976931348623155e308);
const c7: string = show(5e-324);
const c8: string = show(1e-323);
const c9: string = show(2.2250738585072014e-308);
const c10: string = show(2.225073858507201e-308);
export function run(): string[] { return [c0 === show(0.1) ? show(0.1) : "different", c1 === show(0.10000000000000002) ? show(0.10000000000000002) : "different", c2 === show(0.30000000000000004) ? show(0.30000000000000004) : "different", c3 === show(9007199254740991.0) ? show(9007199254740991.0) : "different", c4 === show(9007199254740993.0) ? show(9007199254740993.0) : "different", c5 === show(1.7976931348623157e308) ? show(1.7976931348623157e308) : "different", c6 === show(1.7976931348623155e308) ? show(1.7976931348623155e308) : "different", c7 === show(5e-324) ? show(5e-324) : "different", c8 === show(1e-323) ? show(1e-323) : "different", c9 === show(2.2250738585072014e-308) ? show(2.2250738585072014e-308) : "different", c10 === show(2.225073858507201e-308) ? show(2.225073858507201e-308) : "different"]; }