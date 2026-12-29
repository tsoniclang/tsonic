import { from as getFrom } from "./re.js";
import { value as getValue } from "./re.js";
export function run(): boolean { return getFrom() && !getValue(); }