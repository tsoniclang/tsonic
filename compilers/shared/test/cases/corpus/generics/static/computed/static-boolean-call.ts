function flag<B extends comptime<boolean>>(): uint32 { return B ? 1 : 0; }
function current(): boolean { return true; }
export function run(): uint32 { const selected = current(); return flag<selected>(); }