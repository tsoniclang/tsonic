const BIG: boolean = true;
function flag<B extends comptime<boolean>>(): boolean { return B; }
export function run(): boolean {
    const enabled = BIG ? true : false;
    return enabled;
}