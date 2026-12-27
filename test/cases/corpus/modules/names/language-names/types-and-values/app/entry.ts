import { LanguageTask, give, Size } from "./own.js";
class Task {}
class Box { constructor() {} }
export async function run(n: Size): LanguageTask<Size> { return Size(n); }
export function pass(box: owned<Box>): Box { return give(box); }