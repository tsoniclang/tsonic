class WorkJob { value: int32; constructor(value: int32) { this.value = value; } }
export function run(): int32 { const own: WorkJob = new WorkJob(10); return own.value; }