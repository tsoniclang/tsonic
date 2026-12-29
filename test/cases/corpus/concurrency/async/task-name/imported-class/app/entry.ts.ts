import { WorkJob } from "./own.ts";
export function run(): int32 { const own: WorkJob = new WorkJob(11); return own.value; }