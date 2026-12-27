function log(): void { }
function count<T>(xs: T[]): uint32 { return xs.count; }
export function run(): uint32 { return count([log()]); }