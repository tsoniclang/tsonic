function nonFailing(a: int32): int32 { try { return a / 2; } catch (e) { } }
function failing(a: int32): int32 { try { return 100 / a; } catch (e) { return 0; } }
export function run(a: int32): int32 { return nonFailing(a) + failing(a); }