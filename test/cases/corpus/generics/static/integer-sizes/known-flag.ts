function flag<Enabled extends comptime<boolean>>(): boolean { return Enabled; }
function yes(): boolean { return true; }
export function positive(): boolean { const b = yes(); return flag<b>(); }
export function negative(): boolean { const b = !yes(); return flag<b>(); }