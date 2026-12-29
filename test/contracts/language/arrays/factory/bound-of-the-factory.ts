import { Index } from "common:index";
export function inside(value:uint32):boolean{try { Index.from<4>(value); return true; } catch { return false; }}
export function none(value:uint32):boolean{try { Index.from<0>(value); return true; } catch { return false; }}