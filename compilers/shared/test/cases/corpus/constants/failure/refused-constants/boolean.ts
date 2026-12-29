function b<B extends comptime<boolean>>(): boolean { return B; }
export function run(): uint32 { const m: boolean = 1; return b<m>() ? 1 : 0; }