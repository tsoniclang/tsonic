type type = boolean;
function check(type: type): type { return type; }
function as(as: boolean): boolean { return as; }
export function run(): int32 { return as(check(true)) ? 7 : 9; }