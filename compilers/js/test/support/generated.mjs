// Each driver chooses only the size and seed of its sample.
import { caseAPI, emit } from "./adapter.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));

export const engine = compiler(caseAPI, emit);
export const generated = name => import(new URL("generated/" + name + ".mjs", cases));
