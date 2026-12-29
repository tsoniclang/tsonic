class At { constructor() {} barrier(): string { return "host"; } }
class Gpu { constructor() {} each(k: (i: At) => string): string { return k(new At()); } }
export function run(): string { const gpu = new Gpu(); const text = "!"; return gpu.each(at => at.barrier() + text); }