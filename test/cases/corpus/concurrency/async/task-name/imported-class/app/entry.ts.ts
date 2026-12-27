import { Promise } from "./own.ts";
export function run(): int32 { const own: Promise = new Promise(11); return own.value; }