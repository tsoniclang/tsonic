import { twice } from "./tools";
import { twice as second } from "./tools.ts";
import * as tools from "./tools.js";
export function run(): int32 { return twice(1) + second(1) + tools.twice(1); }