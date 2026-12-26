import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { application } from "./project.mjs";

const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? resolve("src/runtime");
const caller = new URL("Caller.cs",import.meta.url);
const provider = readFileSync(new URL("CaseProvider.cs",import.meta.url),"utf8");
const profile = out => [...out.runtime].sort().join("/") + (out.files.some(f=>f.path==="generated/Messages.cs") ? ":messages" : "");

// Share only identical runtime closures. Each case has a child namespace.
// Rewrite generated declarations and qualifications, never source literals.
function scoped(text,space) {
    return text.replace(/^namespace Tsonic.Generated;/m,"namespace "+space+";");
}

function stage(cwd,row,space) {
    const local = space+".C"+row.id;
    const published = "Cases.C"+row.id;
    const owner = name => name.replace(/^Tsonic\.Exports\./,published+".");
    const out = row.output;
    const folder = join(cwd,"C"+row.id);
    mkdirSync(folder);
    for (const file of out.files) {
        if (file.path==="generated/Messages.cs") continue;
        if (!/^generated\/\w+\.cs$/.test(file.path)) throw Error(file.path);
        let source = scoped(file.text,local);
        if (file.path==="generated/Exports.cs") {
            source=source.replace(/^namespace Tsonic\.Exports\./m,"namespace "+published+".")
                .replace("using global::Tsonic.Generated;","using global::"+space+";\nusing global::"+local+";")
                .replace("global::Tsonic.Generated.Host.Run(","global::"+space+".Host.Run(");
        }
        writeFileSync(join(folder,file.path.slice(10)),source);
    }
    if (out.files.some(file => file.text.includes("@CaseProvider.")))
        writeFileSync(join(folder,"CaseProvider.cs"), scoped(provider,local));
    const inputs = row.calls.map(call=>{
        const entries=out.exports.filter(e=>e.name===call.call);
        if(entries.length!==1) throw Error("Ambiguous entry "+row.name);
        return {owner:owner(entries[0].owner),name:entries[0].method,args:entries[0].emptyList ? [] : call.with??[]};
    });
    writeFileSync(join(folder,"calls.json"),JSON.stringify({host:out.host===null?null:owner(out.host),inputs}));
}

function runtimeFiles(cwd,out,space) {
    const folder=join(cwd,space);
    mkdirSync(folder);
    for(const path of new Set(out.runtime)){
        if(!/^[\w./-]+\.cs$/.test(path)||path.includes("..")||path.startsWith("/")) throw Error(path);
        const source=readFileSync(join(runtime,path),"utf8");
        const code=path.startsWith("reader/") ?
            source.replace(/^(namespace |using global::| +var reason = global::)Tsonic\.Generated/gm,"$1"+space) :
            scoped(source,space);
        writeFileSync(join(folder,path.replaceAll("/","_")),"using Generated = global::"+space+";\n"+code);
    }
    const messages=out.files.find(f=>f.path==="generated/Messages.cs");
    if(messages)writeFileSync(join(folder,"Messages.cs"),scoped(messages.text,space));
}

function execute(cwd,args,seconds) {
    const result=spawnSync("dotnet",args,{cwd,encoding:"utf8",timeout:seconds*1000,maxBuffer:48*1024*1024});
    const log=(result.stdout??"")+(result.stderr??"")+(result.error?.message??"");
    writeFileSync(join(cwd,args[0]==="build"?"build.log":"run.log"),log);
    return result.status===0?null:log||"exit "+result.status;
}

function batch(rows,results) {
    const cwd=mkdtempSync(resolve(".temp/join-"));
    application(cwd);
    writeFileSync(join(cwd,"Caller.cs"),readFileSync(caller));
    const profiles=new Map();
    for(const row of rows){
        const key=profile(row.output);
        if(!profiles.has(key)){
            const space="R"+profiles.size;
            profiles.set(key,space);
            runtimeFiles(cwd,row.output,space);
        }
        row.space=profiles.get(key);
        stage(cwd,row,row.space);
    }
    writeFileSync(join(cwd,"cases.json"),JSON.stringify(rows.map(({id,name,space})=>({id,name,space}))));
    const log=execute(cwd,["build","Example.csproj","-m:1","--nologo","-clp:ErrorsOnly"],160);
    if(log!==null){
        const errors=new Map();
        for(const line of log.split("\n")){
            const m=line.match(/\/([RC]\d+)\/[^/]+\.cs\(\d+,\d+\): error (CS\d+): (.*?) \[/);
            if(m&&!errors.has(m[1]))errors.set(m[1],m[2]+" "+m[3]);
        }
        if(!errors.size)throw Error(cwd+" "+log.slice(0,600));
        const rest=[];
        for(const row of rows){
            const error=errors.get("C"+row.id)??errors.get(row.space);
            if(error)results.set(row.id,{cwd,error});
            else rest.push(row);
        }
        if(rest.length===rows.length)throw Error("Unattributed errors "+cwd);
        if(rest.length)batch(rest,results);
        return;
    }
    const todo=rows.filter(row=>row.calls.length);
    for(const row of rows)if(!row.calls.length)results.set(row.id,{cwd,answers:[]});
    while(todo.length){
        const error=execute(cwd,["bin/Debug/net11.0/Example.dll",...todo.map(row=>"C"+row.id)],60);
        while(todo.length){
            const row=todo.shift();
            try{results.set(row.id,{cwd,answers:JSON.parse(readFileSync(join(cwd,"C"+row.id,"answers.json"),"utf8"))});}
            catch{results.set(row.id,{cwd,error:error?.slice(0,500)??"missing answers"});break;}
        }
    }
}

export function joined(rows,report) {
    mkdirSync(".temp",{recursive:true});
    const results=new Map();
    const ordered=rows.toSorted((a,b)=>profile(a.output).localeCompare(profile(b.output)));
    let first=0;
    while(first<ordered.length){
        const keys=new Set();
        let last=first;
        while(last<ordered.length && last-first<320 && keys.add(profile(ordered[last].output)).size<=24) last++;
        const group=ordered.slice(first,last);
        batch(group,results);
        for(const row of group)report(row,results.get(row.id));
        first=last;
    }
    return results;
}
