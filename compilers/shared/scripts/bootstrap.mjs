import { resolve } from "node:path";
import { unpack } from "../bootstrap/archive.mjs";
import { runtime } from "../bootstrap/runtime.mjs";

const compiler = await unpack(resolve(".temp"));
await runtime(compiler);
console.log("Verified bootstrap compiler", compiler);
