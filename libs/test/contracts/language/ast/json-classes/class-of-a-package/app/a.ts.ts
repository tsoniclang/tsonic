import { parse, stringify } from "./json.ts";
import { Point } from "models/point.js";
export function packageClass(): string { return stringify<Point>(parse<Point>('{"x":8}')); }