import { Map } from "common:collections";
export function run():uint32{let m=new Map<string,int32[]>();m.set('a',[1,2]);const v=m.get('a');return v===null?0:v.len();}