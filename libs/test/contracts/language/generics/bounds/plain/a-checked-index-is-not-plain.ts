import { Index } from "common:index";
function need<T extends Plain>():void{}export function main():void{need<Index<4>>();}