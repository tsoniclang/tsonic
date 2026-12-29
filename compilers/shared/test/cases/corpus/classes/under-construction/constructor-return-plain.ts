class C {
    n: int32;
    constructor() {
        const get = (): int32 => { return 3; };
        this.n = get();
        try { return; } finally { this.n += 1; }
    }
}
export function run(): int32 { return new C().n; }