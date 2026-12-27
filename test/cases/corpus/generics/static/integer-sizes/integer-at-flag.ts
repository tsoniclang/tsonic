function flag<Enabled extends comptime<boolean>>(): boolean { return Enabled; }
export function read(): boolean { const wrong = 0; return flag<wrong>(); }