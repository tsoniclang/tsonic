import { resolve } from "node:path";
import { pack } from "../bootstrap/archive.mjs";
if (process.argv.length !== 4) throw Error("Usage: node scripts/pack-bootstrap.mjs COMPILER NEW_ARCHIVE");
await pack(resolve(process.argv[2]), resolve(process.argv[3]));
