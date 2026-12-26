import { build } from "@tsonic/host/build";
import { target } from "./target.mjs";

await build({ ...target, types: new URL("../compiler/target.d.ts", import.meta.url) });
