import { later } from "g";
export function f(): () => string { return later(() => {}, () => {}); }