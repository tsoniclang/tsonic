class Promise { value: int32; constructor(value: int32) { this.value = value; } }
export function run(): int32 { const own: Promise = new Promise(10); return own.value; }