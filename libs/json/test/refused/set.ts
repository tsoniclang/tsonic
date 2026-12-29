import { Set } from "common:collections";
import { parse } from "@tsonic/json";

export function main(): void { parse<Set<int32>>("[1,2]"); }
