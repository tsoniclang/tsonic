// Cargo and rustdoc I/O for the native command. Signatures are interpreted by the shared reader.
#![allow(non_snake_case)]
use serde_json::{Value as Json, json};
use std::{cell::RefCell, collections::{BTreeMap, BTreeSet}, env, fs, io::ErrorKind, path::{Path, PathBuf}, process::Command, rc::Rc, time::{Duration, SystemTime, UNIX_EPOCH}};

#[path = "probe.rs"]
mod probe;

type Checked<T> = Result<T, Box<dyn std::error::Error>>;
type Rows = Vec<String>;

pub fn version() -> String { String::from(env!("CARGO_PKG_VERSION")) }

fn path(p: &Path) -> Checked<&str> { p.to_str().ok_or_else(|| "Expected a UTF-8 path".into()) }
fn problem(error: Box<dyn std::error::Error>) -> Rows { vec![error.to_string()] }
pub fn toolVersion(folder: &str, name: &str) -> String {
    let exe = match name {
        "rustc" => rustc(),
        "rustdoc" | "cargo" => name.to_owned(),
        _ => return String::new(),
    };
    // The first line of the long report is the short one.
    let report = fs::canonicalize(folder).map_err(Into::into).and_then(|root| ask(&root, &exe, &["-vV"]));
    String::from(report.unwrap_or_default().lines().next().unwrap_or_default().trim())
}

// The answers of the tools and the file contents that the current reader has asked for.
#[derive(Default)]
struct Answers {
    reports: BTreeMap<(PathBuf, Vec<String>), String>,
    graphs: BTreeMap<(PathBuf, String), Graph>,
}

struct Observed { state: String, changed: Duration }

type Inputs = Vec<(PathBuf, Vec<u8>)>;

#[derive(Clone)]
struct Graph { answer: Rc<Json>, inputs: Rc<Inputs> }

const CHANGED: &str = "Dependency inputs changed during documentation inspection";

thread_local! { static ANSWERS: RefCell<Answers> = RefCell::default(); }

pub fn begin() { ANSWERS.with(|answers| answers.replace(Answers::default())); }

// One question to a tool. A failed question is asked again.
fn ask(root: &Path, program: &str, args: &[&str]) -> Checked<String> {
    let words = std::iter::once(program).chain(args.iter().copied()).map(str::to_owned).collect();
    let key = (root.to_owned(), words);
    if let Some(known) = ANSWERS.with_borrow(|answers| answers.reports.get(&key).cloned()) { return Ok(known); }
    let answer = run(root, program, args, false)?;
    ANSWERS.with_borrow_mut(|answers| answers.reports.insert(key, answer.clone()));
    Ok(answer)
}

const ABSENT: &str = "absent";

// The state of an input. A write changes the state time, which no program can set.
fn observe(file: &Path) -> Checked<Option<Observed>> {
    use std::os::unix::fs::MetadataExt;
    let row = match fs::metadata(file) {
        Ok(row) => row,
        Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    let time = |seconds: i64, part: i64| i128::from(seconds) * 1_000_000_000 + i128::from(part);
    let (modified, changed) = (time(row.mtime(), row.mtime_nsec()), time(row.ctime(), row.ctime_nsec()));
    Ok(Some(Observed {
        state: format!("{} {} {} {modified} {changed}", row.dev(), row.ino(), row.size()),
        changed: Duration::new(row.ctime().try_into()?, row.ctime_nsec().try_into()?),
    }))
}

// Empty for a file that changed in the last two seconds: a second write could leave the same state.
pub fn states(paths: &Vec<String>) -> std::io::Result<Vec<String>> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(std::io::Error::other)?;
    let one = |file: &String| -> Checked<String> {
        Ok(match observe(Path::new(file.as_str()))? {
            None => String::from(ABSENT),
            Some(found) if found.changed + Duration::from_secs(2) > now => String::new(),
            Some(found) => found.state,
        })
    };
    paths.iter().map(one).collect::<Checked<_>>().map_err(|error| std::io::Error::other(error.to_string()))
}

pub fn contents(file: &str) -> std::io::Result<Vec<u8>> {
    if !fs::metadata(file)?.is_dir() { return fs::read(file); }
    let mut names = fs::read_dir(file)?.map(|entry| Ok(entry?.file_name().into_encoded_bytes()))
        .collect::<std::io::Result<Vec<_>>>()?;
    names.sort();
    Ok(names.join(&0))
}

pub fn variable(name: &str) -> Vec<String> { env::var(name).into_iter().collect() }

pub fn manifest(folder: &str) -> Vec<String> { fields(folder).unwrap_or_else(problem) }

fn project(root: &Path) -> Checked<Json> {
    let data = ask(root, "cargo", &["metadata", "--offline", "--no-deps", "--format-version", "1"])?;
    Ok(serde_json::from_str(&data)?)
}

fn runtime(root: &Path, pkg: &Json) -> Checked<[String; 2]> {
    let expected = "tsonic_runtime";
    let dep = array(&pkg["dependencies"])?.iter().find(|d| d["name"] == expected
        && d["rename"].as_str().unwrap_or(expected) == expected && d["kind"].is_null()
        && d["optional"] == false && d["target"].is_null() && d["path"].is_string());
    let installed = root.ancestors().map(|dir| dir.join("node_modules/@tsonic/rust/runtime")).find(|at| at.exists());
    if let (Some(dep), Some(at)) = (dep, installed) {
        let folder = Path::new(string(&dep["path"])?);
        if folder.exists() && folder.canonicalize()? == at.canonicalize()? {
            let graph = project(&at)?;
            let native = local(&graph, &at)?;
            return Ok([String::from(string(&native["name"])?), String::from(string(&native["version"])?)]);
        }
    }
    Ok([String::new(), String::new()])
}

fn fields(folder: &str) -> Checked<Rows> {
    let root = fs::canonicalize(folder)?;
    let graph = project(&root)?;
    let pkg = local(&graph, &root)?;
    let mut rows = vec![String::new(), String::from(string(&pkg["edition"])?), String::from(pkg["rust_version"].as_str().unwrap_or_default())];
    rows.extend(runtime(&root, pkg)?);
    let base = Path::new(string(&graph["workspace_root"])?).canonicalize()?;
    if base != root { rows.push(String::from(path(&base.join("Cargo.toml").canonicalize()?)?)); }
    Ok(rows)
}

pub fn roots(folder: &str) -> Vec<String> {
    let read = || -> Checked<Rows> {
        let root = fs::canonicalize(folder)?;
        let graph = project(&root)?;
        let pkg = local(&graph, &root)?;
        let mut rows = vec![String::new(), String::from(string(&pkg["name"])?), String::new()];
        for target in array(&pkg["targets"])? {
            let kinds = array(&target["kind"])?;
            let file = relative(&root, Path::new(string(&target["src_path"])?))?;
            if kinds.iter().any(|k| matches!(k.as_str(), Some("lib" | "rlib" | "cdylib" | "staticlib"))) {
                rows[2] = file;
            } else if kinds.iter().any(|k| k == "bin") { rows.push(file); }
        }
        Ok(rows)
    };
    read().unwrap_or_else(problem)
}

fn run(root: &Path, program: &str, args: &[&str], inspect: bool) -> Checked<String> {
    execute(root, Command::new(program), args, inspect)
}

fn execute(root: &Path, mut cmd: Command, args: &[&str], inspect: bool) -> Checked<String> {
    cmd.current_dir(root).args(args).env("CARGO_NET_OFFLINE", "true").env("CARGO_BUILD_JOBS", "1");
    if inspect { cmd.env("RUSTC_BOOTSTRAP", "1"); }
    if let Some(target) = args.windows(2).find(|a| a[0] == "--target") {
        if cmd.get_program().to_string_lossy().ends_with("/rustdoc") { cmd.env("STD_ENV_ARCH", target[1].split('-').next().unwrap_or_default()); }
    }
    let output = cmd.output()?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).into_owned().into()); }
    Ok(String::from_utf8(output.stdout)?)
}

fn property<'a>(report: &'a str, label: &str) -> Checked<&'a str> {
    report.lines().find_map(|line| line.strip_prefix(label)).ok_or_else(|| format!("Missing {label}").into())
}
fn target(report: &str) -> Checked<String> {
    let triple = env::var("CARGO_BUILD_TARGET").unwrap_or(property(report, "host: ")?.to_owned());
    if triple.is_empty() || triple == "." || triple == ".." ||
        !triple.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.-".contains(&b)) {
        return Err("Expected a Rust target triple".into());
    }
    Ok(triple)
}
pub fn targetTriple(folder: &str) -> std::io::Result<String> {
    let read = || -> Checked<String> { target(&ask(&fs::canonicalize(folder)?, &rustc(), &["-vV"])?) };
    read().map_err(|error| std::io::Error::other(error.to_string()))
}
fn metadata(root: &Path, triple: &str) -> Checked<Graph> {
    let key = (root.to_owned(), triple.to_owned());
    if let Some(known) = ANSWERS.with_borrow(|answers| answers.graphs.get(&key).cloned()) { return Ok(known); }
    let start = SystemTime::now().duration_since(UNIX_EPOCH)?;
    let data = run(root, "cargo", &["metadata", "--format-version", "1", "--locked", "--offline", "--filter-platform", triple], false)?;
    let mut resolved = serde_json::from_str(&data)?;
    probe::select_features(root, triple, &mut resolved)?;
    let answer = Rc::new(resolved);
    let inputs = Rc::new(graph_inputs(root, &answer)?);
    for (file, _) in inputs.iter() {
        // Cargo could have read the file before or after such a change.
        if observe(file)?.is_some_and(|found| found.changed >= start) { return Err(CHANGED.into()); }
    }
    let graph = Graph { answer, inputs };
    ANSWERS.with_borrow_mut(|answers| answers.graphs.insert(key, graph.clone()));
    Ok(graph)
}

fn cargo_home() -> PathBuf {
    env::var_os("CARGO_HOME").map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env::var_os("HOME").unwrap_or_default()).join(".cargo"))
}

// The files with settings of Cargo for a folder.
fn settings(root: &Path) -> Vec<PathBuf> {
    std::iter::once(cargo_home()).chain(root.ancestors().map(|dir| dir.join(".cargo")))
        .flat_map(|dir| ["config", "config.toml"].map(|name| dir.join(name))).filter(|file| file.is_file()).collect()
}

// The files that decide the graph of a folder, with their contents: the lock, each manifest outside of the registry, also
// those of packages that no crate uses, and the settings of Cargo.
fn graph_inputs(root: &Path, graph: &Json) -> Checked<Inputs> {
    let workspace = Path::new(string(&graph["workspace_root"])?);
    let mut files = BTreeSet::from([workspace.join("Cargo.lock"), workspace.join("Cargo.toml")]);
    for pkg in array(&graph["packages"])? {
        if pkg["source"].is_null() { files.insert(PathBuf::from(string(&pkg["manifest_path"])?)); }
    }
    files.extend(settings(root));
    files.into_iter().map(|file| { let bytes = fs::read(&file)?; Ok((file, bytes)) }).collect()
}

// The graph is asked once. An inspection may use it only while the files that decided it are the same.
fn unchanged(root: &Path, graph: &Graph) -> Checked<()> {
    if *graph.inputs == graph_inputs(root, &graph.answer)? { Ok(()) } else { Err(CHANGED.into()) }
}

pub fn cargoGraph(folder: &str) -> Vec<String> {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let graph = metadata(&root, &target(&ask(&root, "rustdoc", &["-vV"])?)?)?.answer;
        let mut rows = vec![String::new()];
        flatten(&mut rows, "", &graph, 1);
        Ok(rows)
    };
    read().unwrap_or_else(problem)
}

fn array(value: &Json) -> Checked<&[Json]> {
    value.as_array().map(Vec::as_slice).ok_or_else(|| "Expected an array in Cargo metadata".into())
}
fn string(value: &Json) -> Checked<&str> { value.as_str().ok_or_else(|| "Expected a string in Cargo metadata".into()) }
fn package<'a>(graph: &'a Json, id: &Json) -> Checked<&'a Json> {
    array(&graph["packages"])?.iter().find(|p| p["id"] == *id).ok_or_else(|| "Missing package".into())
}
fn local<'a>(graph: &'a Json, root: &Path) -> Checked<&'a Json> {
    let manifest = root.join("Cargo.toml").canonicalize()?;
    for p in array(&graph["packages"])? {
        if Path::new(string(&p["manifest_path"])?).canonicalize()? == manifest { return Ok(p); }
    }
    Err("Cannot find the application package".into())
}
fn node<'a>(graph: &'a Json, id: &Json) -> Checked<&'a Json> {
    array(&graph["resolve"]["nodes"])?.iter().find(|n| n["id"] == *id).ok_or_else(|| "Missing resolved node".into())
}
fn direct<'a>(graph: &'a Json, root: &Path) -> Checked<Vec<&'a Json>> {
    let row = node(graph, &local(graph, root)?["id"])?;
    let mut deps = vec![];
    for d in array(&row["deps"])? {
        if array(&d["dep_kinds"])?.iter().any(|k| k["kind"].is_null()) { deps.push(d); }
    }
    Ok(deps)
}

fn selected<'a>(graph: &'a Json, root: &Path, alias: &str) -> Checked<(&'a Json, &'a Json, Vec<&'a str>)> {
    let pkg = if alias == "crate" {
        local(graph, root)?
    } else {
        let mut matching = direct(graph, root)?.into_iter().filter(|d| d["name"] == alias);
        let message = || format!("Expected one active direct dependency named {alias}");
        let edge = matching.next().ok_or_else(message)?;
        if matching.next().is_some() { return Err(message().into()); }
        package(graph, &edge["pkg"])?
    };
    let lib = array(&pkg["targets"])?.iter().find(|t| t["kind"].as_array().is_some_and(|kinds|
        kinds.iter().any(|kind| kind == "lib" || kind == "rlib" || kind == "proc-macro")))
        .ok_or_else(|| format!("No library target for {alias}"))?;
    let enabled = array(&node(graph, &pkg["id"])?["features"])?.iter().map(string).collect::<Checked<_>>()?;
    Ok((pkg, lib, enabled))
}

fn relative(root: &Path, to: &Path) -> Checked<String> {
    let common = root.ancestors().find(|dir| to.starts_with(dir)).ok_or("No common path")?;
    let mut joined = PathBuf::new();
    for _ in root.strip_prefix(common)?.components() { joined.push(".."); }
    joined.push(to.strip_prefix(common)?);
    Ok(path(&joined)?.to_owned())
}
fn quote(word: &str) -> String {
    if !word.is_empty() && word.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.,+/-".contains(&b)) { word.to_owned() }
    else { format!("'{}'", word.replace('\'', "'\\''")) }
}
pub fn dependency(folder: &str, packageFolder: &str) -> Vec<String> {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let graph = metadata(&root, &target(&ask(&root, "rustdoc", &["-vV"])?)?)?.answer;
        let installed = Path::new(packageFolder).canonicalize()?;
        let expected = installed.join("Cargo.toml").canonicalize()?;
        if expected == root.join("Cargo.toml").canonicalize()? { return Ok(vec![String::new(), String::from("crate")]); }
        let mut matches = vec![];
        for dep in direct(&graph, &root)? {
            let p = package(&graph, &dep["pkg"])?;
            if Path::new(string(&p["manifest_path"])?).canonicalize()? == expected {
                matches.push(string(&dep["name"])?);
            }
        }
        if let [name] = matches.as_slice() { return Ok(vec![String::new(), (*name).to_owned()]); }
        Err(format!("Add a distinct direct dependency using cargo add --path {}", quote(&relative(&root, &installed)?)).into())
    };
    read().unwrap_or_else(problem)
}

pub fn feature(folder: &str, alias: &str, modules: &Vec<String>) -> Vec<String> {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let graph = metadata(&root, &target(&ask(&root, "rustdoc", &["-vV"])?)?)?.answer;
        let (pkg, lib, enabled) = selected(&graph, &root, alias)?;
        let source = fs::read_to_string(string(&lib["src_path"])?)?;
        let mut missing = BTreeSet::new();
        let mut site = modules.len();
        // The installed package root names each cfg-gated module with its file.
        for declaration in source.split(';') {
            let Some((attrs, module)) = declaration.rsplit_once("pub mod ") else { continue; };
            let Some(index) = modules.iter().position(|s| s.as_str() == module.trim()) else { continue; };
            let Some((_, cfg)) = attrs.rsplit_once("#[cfg(") else { continue; };
            let Some((condition, _)) = cfg.split_once(")]") else { continue; };
            let Some((key, value)) = condition.split_once('=') else { continue; };
            if key.trim() != "feature" { continue; }
            let flag = value.trim().trim_matches('"');
            if !enabled.contains(&flag) {
                site = site.min(index);
                missing.insert(flag);
            }
        }
        if missing.is_empty() { return Ok(vec![String::new(), String::new()]); }
        let name = string(&pkg["name"])?;
        let mut add = String::from("cargo add ");
        if pkg["source"].is_null() {
            let dir = Path::new(string(&pkg["manifest_path"])?).parent().ok_or("Missing package directory")?;
            add += &format!("--path {}", quote(&relative(&root, dir)?));
        } else { add += &quote(name); }
        if name.replace('-', "_") != alias { add += &format!(" --rename {}", quote(alias)); }
        let flags: Vec<_> = missing.into_iter().collect();
        let subject = if flags.len() == 1 { "feature" } else { "features" };
        Ok(vec![format!("Missing {subject} {} of {name}. Run {add} --features {}", flags.join(", "), quote(&flags.join(","))), modules[site].clone()])
    };
    read().unwrap_or_else(|e| vec![e.to_string(), String::new()])
}

fn flatten(rows: &mut Rows, key: &str, value: &Json, base: usize) {
    let index = rows.len();
    let (kind, scalar) = match value {
        Json::Object(_) => ("object", String::new()),
        Json::Array(_) => ("array", String::new()),
        Json::String(s) => ("string", s.clone()),
        Json::Number(n) => ("number", n.to_string()),
        Json::Bool(b) => ("boolean", b.to_string()),
        Json::Null => ("null", String::new()),
    };
    rows.extend([String::from(key), scalar, String::from(kind), String::new()]);
    if let Some(items) = value.as_array() {
        for (i, item) in items.iter().enumerate() { flatten(rows, &i.to_string(), item, base); }
    } else if let Some(entries) = value.as_object() {
        // JavaScript enumerates index properties first in numeric order.
        let mut fields: Vec<_> = entries.iter().collect();
        fields.sort_by_key(|(name, _)| name.parse::<u32>().ok().filter(|n| n.to_string() == **name).unwrap_or(u32::MAX));
        for (name, item) in fields { flatten(rows, name, item, base); }
    }
    rows[index+3] = ((rows.len() - base) / 4).to_string();
}

// One inspection: a crate of the graph, a crate of the standard library or the native files of the application.
struct Inspection {
    root: PathBuf,
    question: Json,
    settings: Vec<PathBuf>,
    place: [String; 3],
    used: Vec<String>,
    identity: String,
    krate: [String; 3],
    // The folder for relative names of source files.
    base: PathBuf,
    lock: String,
    way: Way,
}

enum Way {
    Crate { graph: Graph, id: Json, library: String, options: Vec<String>, triple: String },
    Standard { name: String, compiler: String, triple: String },
    Native { graph: Graph, lines: Vec<String>, triple: String },
}

const SIGNATURES: [&str; 4] = ["-Z", "unstable-options", "--document-private-items", "--document-hidden-items"];
const PRINTED: [&str; 2] = ["--output-format", "json"];

fn folder_of(pkg: &Json) -> Checked<&Path> {
    Path::new(string(&pkg["manifest_path"])?).parent().ok_or_else(|| "Missing package directory".into())
}

// Relative names in the answers for a package of the workspace start at its root, others at the package.
fn base<'a>(graph: &'a Json, pkg: &'a Json) -> Checked<&'a Path> {
    let workspace = Path::new(string(&graph["workspace_root"])?);
    let folder = folder_of(pkg)?;
    Ok(if pkg["source"].is_null() && folder.starts_with(workspace) { workspace } else { folder })
}

// The part of the locked graph that a package reaches without its development dependencies.
fn below<'a>(graph: &'a Json, id: &'a Json, rows: &mut BTreeMap<&'a str, Json>) -> Checked<()> {
    if rows.contains_key(string(id)?) { return Ok(()); }
    let node = node(graph, id)?;
    let mut deps = vec![];
    for dep in array(&node["deps"])? {
        let kinds: Vec<_> = array(&dep["dep_kinds"])?.iter().filter(|kind| kind["kind"] != "dev")
            .map(|kind| json!([kind["kind"], kind["target"]])).collect();
        if !kinds.is_empty() { deps.push((string(&dep["name"])?, &dep["pkg"], kinds)); }
    }
    deps.sort_by_key(|(name, ..)| *name);
    rows.insert(string(id)?, json!([id, node["features"], deps]));
    deps.into_iter().try_for_each(|(_, pkg, _)| below(graph, pkg, rows))
}

fn reached(graph: &Json, id: &Json) -> Checked<Vec<Json>> {
    let mut rows = BTreeMap::new();
    below(graph, id, &mut rows)?;
    Ok(rows.into_values().collect())
}

// What Cargo and Rustdoc read apart from the graph and the files of the packages.
fn environment() -> Json {
    let entries: BTreeMap<_, _> = env::vars().filter(|(key, _)|
        ["CARGO", "RUST", "HOST", "TARGET"].iter().any(|prefix| key.starts_with(prefix))).collect();
    json!(entries.into_iter().collect::<Vec<_>>())
}

fn configuration(root: &Path, graph: &Json) -> Checked<Vec<PathBuf>> {
    let mut files = settings(root);
    let workspace = Path::new(string(&graph["workspace_root"])?).join("Cargo.toml");
    if fs::read_to_string(&workspace)?.contains("profile") { files.push(workspace); }
    Ok(files)
}

// Cargo decides which build products in the shared folder of the project are fresh. It runs in the root of the inspected
// project, and Rustdoc writes to a folder of its own.
fn rustdoc(root: &Path, triple: &str, work: &Path, options: &[&str], output: &[&str]) -> Checked<String> {
    let common = probe::options(root, triple, work)?;
    let mut args = vec!["rustdoc"];
    args.extend(common.iter().map(String::as_str));
    args.extend(options);
    args.push("--");
    args.extend(SIGNATURES.iter().chain(output));
    run(root, "cargo", &args, true)
}

// The dependency file of a product stands beside it: for a library without its prefix, for a build script, which has a
// folder of its own, under the name that the compiler gave it.
fn dependency_file(file: &Path, script: bool) -> Checked<Option<PathBuf>> {
    if script {
        for entry in fs::read_dir(file.parent().ok_or("Missing product folder")?)? {
            let entry = entry?.path();
            let name = entry.file_name().and_then(|name| name.to_str()).unwrap_or_default();
            if name.starts_with("build_script_") && name.ends_with(".d") { return Ok(Some(entry)); }
        }
        return Ok(None);
    }
    let name = path(Path::new(file.file_stem().ok_or("Missing product name")?))?;
    let beside = [name, name.strip_prefix("lib").unwrap_or(name)].map(|stem| file.with_file_name(format!("{stem}.d")));
    Ok(beside.into_iter().find(|file| file.is_file()))
}

fn product_inputs(rows: &mut Rows, graph: &Json, messages: &str) -> Checked<()> {
    for line in messages.lines().filter(|line| line.starts_with('{')) {
        let row: Json = serde_json::from_str(line)?;
        let Some(pkg) = array(&graph["packages"])?.iter().find(|pkg| pkg["id"] == row["package_id"]) else { continue };
        rows.extend([String::from("file"), String::from(string(&pkg["manifest_path"])?), String::new()]);
        if row["reason"] == "build-script-executed" {
            let output = Path::new(string(&row["out_dir"])?).with_file_name("output");
            rows.extend([String::from("script"), String::from(path(&output)?), String::from(path(folder_of(pkg)?)?)]);
        } else if row["reason"] == "compiler-artifact" {
            for file in array(&row["filenames"])? {
                let script = array(&row["target"]["kind"])?.iter().any(|kind| kind == "custom-build");
                if let Some(found) = dependency_file(Path::new(string(file)?), script)? {
                    rows.extend([String::from("products"), String::from(path(&found)?), String::from(path(base(graph, pkg)?)?)]);
                }
            }
        }
    }
    Ok(())
}

fn krate(root: PathBuf, producer: &Path, alias: &str) -> Checked<Inspection> {
    let compiler = ask(&root, "rustdoc", &["-vV"])?;
    let triple = target(&compiler)?;
    let known = metadata(&root, &triple)?;
    unchanged(&root, &known)?;
    let graph = &known.answer;
    let (pkg, lib, features) = selected(graph, producer, alias)?;
    let (id, name, version) = (string(&pkg["id"])?, string(&pkg["name"])?, string(&pkg["version"])?);
    let mut options = ["--package", id, "--lib"].map(str::to_owned).to_vec();
    if array(&graph["workspace_members"])?.contains(&pkg["id"]) {
        options.push("--no-default-features".into());
        if !features.is_empty() { options.extend(["--features".into(), features.join(",")]); }
    }
    let library = string(&lib["name"])?.to_owned();
    let own = path(folder_of(pkg)?)?;
    let variant = json!([pkg["source"].as_str().unwrap_or(own), features, triple]).to_string();
    let used = array(&graph["packages"])?.iter().filter(|other| other["name"] == pkg["name"]);
    Ok(Inspection {
        question: json!(["crate", compiler, triple, options, library, reached(graph, &pkg["id"])?, environment()]),
        settings: configuration(&root, graph)?,
        place: [name.into(), version.into(), variant],
        used: used.map(|other| Ok(string(&other["version"])?.to_owned())).collect::<Checked<_>>()?,
        identity: id.into(),
        krate: [name, version, own].map(str::to_owned),
        base: base(graph, pkg)?.to_owned(),
        lock: path(&lock_of(graph)?)?.to_owned(),
        way: Way::Crate { graph: known.clone(), id: pkg["id"].clone(), library, options, triple },
        root,
    })
}

fn lock_of(graph: &Json) -> Checked<PathBuf> { Ok(Path::new(string(&graph["workspace_root"])?).join("Cargo.lock")) }

fn native(root: PathBuf, modules: &[String]) -> Checked<Inspection> {
    let compiler = ask(&root, "rustdoc", &["-vV"])?;
    let triple = target(&compiler)?;
    let known = metadata(&root, &triple)?;
    unchanged(&root, &known)?;
    let graph = &known.answer;
    let pkg = local(graph, &root)?;
    let mut lines = vec![];
    if modules.len() % 2 != 0 { return Err("Unpaired native module".into()); }
    for pair in modules.chunks_exact(2) {
        let name = pair[0].as_str();
        let file = root.join(pair[1].as_str()).canonicalize()?;
        let value = path(&file)?;
        if name.is_empty() || name.bytes().enumerate().any(|(i,b)| !(b.is_ascii_alphabetic() || b == b'_' || (i != 0 && b.is_ascii_digit())))
            || !value.ends_with(".rs") || value.chars().any(char::is_control) {
            return Err(format!("Invalid native module {name}").into());
        }
        lines.push(format!("#[path = {}] pub mod {name};", serde_json::to_string(value)?));
    }
    let edges = direct(graph, &root)?.iter().map(|edge| json!([edge["name"], edge["pkg"]])).collect::<Vec<_>>();
    let version = string(&pkg["version"])?;
    Ok(Inspection {
        question: json!(["native", compiler, triple, pkg["edition"], edges, lines, reached(graph, &pkg["id"])?, environment()]),
        settings: configuration(&root, graph)?,
        place: [format!("{}+native", string(&pkg["name"])?), version.into(), json!([path(&root)?, triple]).to_string()],
        used: vec![version.into()],
        identity: string(&pkg["id"])?.into(),
        krate: Default::default(),
        base: root.clone(),
        lock: path(&lock_of(graph)?)?.to_owned(),
        way: Way::Native { graph: known.clone(), lines, triple },
        root,
    })
}

impl Inspection {
    fn inputs(&self, work: &Path) -> Checked<Rows> {
        let own = work.join("own.d");
        let emit = format!("--emit=dep-info={}", path(&own)?);
        let mut rows = vec![String::new()];
        match &self.way {
            Way::Crate { graph, id, options, triple, .. } => {
                let options: Vec<_> = options.iter().map(String::as_str).collect();
                let messages = rustdoc(&self.root, triple, work, &options, &[&emit])?;
                rows.extend([String::from("dependencies"), fs::read_to_string(own)?, String::from(path(&self.base)?)]);
                let pkg = package(&graph.answer, id)?;
                if pkg["source"].as_str().is_some_and(|source| source.starts_with("registry+")) {
                    let (files, checksum) = archive(&cargo_home(), pkg, Path::new(&self.lock))?;
                    for file in files { rows.extend([String::from("archive"), String::from(path(&file)?), checksum.clone()]); }
                }
                product_inputs(&mut rows, &graph.answer, &messages)?;
            }
            Way::Native { graph, lines, triple } => {
                let messages = probe::document(&self.root, work, &graph.answer, (lines, triple), &[&emit])?;
                rows.extend([String::from("dependencies"), fs::read_to_string(own)?, String::from(path(&self.root)?)]);
                rows.extend([String::from("file"), String::from(string(&local(&graph.answer, &self.root)?["manifest_path"])?), String::new()]);
                product_inputs(&mut rows, &graph.answer, &messages)?;
            }
            // Rustdoc needs as long for a dependency file as for the document. All sources of the library count instead.
            Way::Standard { name, compiler, triple } => {
                let files = match toolchain(&self.root, compiler, name, triple, &rustc())? {
                    Standard::Json(file) => vec![file],
                    Standard::Sources { root, library } => {
                        let mut files = fs::read_dir(root.join("lib/rustlib").join(triple).join("lib"))?
                            .map(|entry| Ok(entry?.path())).collect::<Checked<Vec<_>>>()?;
                        files.retain(|file| file.extension().is_some_and(|ext| ext == "rmeta"));
                        let mut used = vec![];
                        sources(&library, &mut used)?;
                        for list in [&mut files, &mut used] { list.sort_by(|a, b| a.as_os_str().cmp(b.as_os_str())); }
                        files.append(&mut used);
                        files
                    }
                };
                for file in files { rows.extend([String::from("file"), String::from(path(&file)?), String::new()]); }
            }
        }
        Ok(rows)
    }

    fn document(&self, work: &Path) -> Checked<Rows> {
        let file = match &self.way {
            Way::Crate { graph, library, options, triple, .. } => {
                let options: Vec<_> = options.iter().map(String::as_str).collect();
                rustdoc(&self.root, triple, work, &options, &PRINTED)?;
                // The graph needs no second question while the files that decided it are the same.
                unchanged(&self.root, graph)?;
                work.join(triple).join("doc").join(format!("{library}.json"))
            }
            Way::Native { graph, lines, triple } => {
                probe::document(&self.root, work, &graph.answer, (lines, triple), &PRINTED)?;
                unchanged(&self.root, graph)?;
                work.join("tsonic_probe.json")
            }
            Way::Standard { name, compiler, triple } => match toolchain(&self.root, compiler, name, triple, &rustc())? {
                Standard::Json(file) => file,
                Standard::Sources { root, library } => {
                    document_standard(&self.root, &root, &library, (name, triple), work)?;
                    work.join(format!("{name}.json"))
                }
            },
        };
        let mut rows = vec![String::new()];
        flatten(&mut rows, "", &serde_json::from_str(&fs::read_to_string(file)?)?, 1);
        Ok(rows)
    }
}

fn sources(folder: &Path, files: &mut Vec<PathBuf>) -> Checked<()> {
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        if kind.is_dir() { sources(&entry.path(), files)?; } else if kind.is_file() { files.push(entry.path()); }
    }
    Ok(())
}

// The archive of a crate and its checksum. Only accept bytes with the full record written by Cargo.
fn archive(home: &Path, pkg: &Json, lock: &Path) -> Checked<(Vec<PathBuf>, String)> {
    let name = string(&pkg["name"])?;
    let version = string(&pkg["version"])?;
    let archive = format!("{name}-{version}.crate");
    if Path::new(&archive).file_name().and_then(|s| s.to_str()) != Some(archive.as_str()) {
        return Err("Invalid Cargo registry identity".into());
    }
    let record = format!("\n[[package]]\nname = {}\nversion = {}\nsource = {}\n",
        pkg["name"], pkg["version"], pkg["source"]);
    let locked = fs::read_to_string(lock)?.replace("\r\n", "\n");
    let checksum = locked.split_once(&record).and_then(|(_, tail)| tail.strip_prefix("checksum = \""))
        .and_then(|line| line.split_once("\"\n")).map(|(value, _)| value)
        .filter(|value| value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit()));
    if let Some(checksum) = checksum {
        let mut files = Vec::new();
        for index in fs::read_dir(home.join("registry/cache"))? {
            let file = index?.path().join(&archive);
            if file.is_file() { files.push(file); }
        }
        if !files.is_empty() { return Ok((files, checksum.to_owned())); }
    }
    Err(format!("No cached archive matches Cargo.lock for {archive}").into())
}

fn rustc() -> String {
    env::var("RUSTC").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "rustc".into())
}

enum Standard {
    Json(PathBuf),
    Sources { root: PathBuf, library: PathBuf },
}

fn toolchain(folder: &Path, compiler: &str, name: &str, triple: &str, command: &str) -> Checked<Standard> {
    let host = property(compiler, "host: ")?;
    let release = property(compiler, "release: ")?;
    let active = PathBuf::from(ask(folder, command, &["--print", "sysroot"])?.trim_end());
    let mut roots = vec![active.clone()];
    let home = env::var_os("RUSTUP_HOME").map(PathBuf::from)
        .or_else(|| env::home_dir().map(|home| home.join(".rustup")));
    if let Some(home) = home {
        for version in [release, "stable"] { roots.push(home.join("toolchains").join(format!("{version}-{host}"))); }
    }
    let mut target = None;
    let mut source = None;
    for root in roots {
        let exe = root.join("bin/rustc");
        if root != active && (!exe.exists() || ask(folder, path(&exe)?, &["-vV"])? != compiler) { continue; }
        let doc = root.join("bin/rustdoc");
        if !doc.exists() || ask(folder, path(&doc)?, &["-vV"])?
            .replacen("rustdoc ", "rustc ", 1).replace("binary: rustdoc\n", "binary: rustc\n") != compiler { continue; }
        let file = root.join(format!("share/doc/rust/json/{name}.json"));
        if host == triple && file.exists() { return Ok(Standard::Json(file)); }
        let library = root.join("lib/rustlib/src/rust/library");
        if library.join(format!("{name}/src/lib.rs")).exists() { source.get_or_insert(library); }
        if root.join("lib/rustlib").join(triple).join("lib").is_dir() { target.get_or_insert(root); }
        if let (Some(root), Some(library)) = (&target, &source) {
            return Ok(Standard::Sources { root: root.clone(), library: library.clone() });
        }
    }
    if source.is_some() { return Err(format!("Missing Rust target libraries for {triple}").into()); }
    Err(format!("Reading {name} needs matching rust-src or host rust-docs-json. Install the sources of this compiler (rust-src, with rustup run rustup component add rust-src)").into())
}

fn document_standard(folder: &Path, root: &Path, library: &Path, (name, triple): (&str, &str), work: &Path) -> Checked<()> {
    let source = library.join(format!("{name}/src/lib.rs"));
    let mut args = vec![path(&source)?, "--sysroot", path(root)?, "--crate-name", name, "--edition=2024", "--target", triple,
        "-Z", "unstable-options", "-o", path(work)?];
    let flags = probe::flags();
    args.extend(flags.iter().map(String::as_str));
    args.extend(PRINTED);
    if name == "std" {
        args.extend(["-Zcrate-attr=feature(rustc_private)", "--cfg", "backtrace_in_libstd"]);
        for dep in ["alloc", "cfg_if", "hashbrown", "std_detect", "rustc_demangle"] { args.extend(["--extern", dep]); }
    }
    run(folder, path(&root.join("bin/rustdoc"))?, &args, true)?;
    Ok(())
}

fn standard(root: PathBuf, name: &str) -> Checked<Inspection> {
    let compiler = ask(&root, &rustc(), &["-vV"])?;
    let triple = target(&compiler)?;
    let release = property(&compiler, "release: ")?.to_owned();
    Ok(Inspection {
        question: json!(["standard", name, compiler, triple]),
        place: [name.into(), release.clone(), triple.clone()],
        settings: Vec::new(),
        used: vec![release.clone()],
        identity: name.into(),
        krate: [name.into(), release, String::new()],
        base: "/".into(),
        lock: String::new(),
        way: Way::Standard { name: name.into(), compiler, triple },
        root,
    })
}

fn answer(folder: &str, alias: &str, producer: &str, modules: &[String], action: fn(Inspection) -> Checked<Rows>) -> Rows {
    let builtin = matches!(alias, "std" | "alloc" | "core");
    let read = || -> Checked<Rows> {
        let root = fs::canonicalize(folder)?;
        let found = if !modules.is_empty() { native(root, modules)? }
            else if builtin { standard(root, alias)? }
            else { krate(root, Path::new(producer), alias)? };
        action(found)
    };
    read().unwrap_or_else(|error| {
        let hint = if builtin || !modules.is_empty() { "" } else { "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies." };
        vec![format!("{error}{hint}")]
    })
}

// Only a successful create_dir conveys ownership, including after process id reuse.
struct Folder(PathBuf);

impl Folder {
    fn new(base: &Path) -> std::io::Result<Self> {
        use std::sync::atomic::{AtomicU64, Ordering};
        static NEXT: AtomicU64 = AtomicU64::new(0);
        fs::create_dir_all(base)?;
        loop {
            let id = NEXT.fetch_add(1, Ordering::Relaxed);
            let dir = base.join(format!("inspection-{}-{id}", std::process::id()));
            match fs::create_dir(&dir) {
                Ok(()) => return Ok(Self(dir)),
                Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
                Err(error) => return Err(error),
            }
        }
    }

    fn path(&self) -> &Path { &self.0 }
}

impl Drop for Folder {
    fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); }
}

fn in_folder(found: &Inspection, action: fn(&Inspection, &Path) -> Checked<Rows>) -> Checked<Rows> {
    let work = Folder::new(&found.root.join("target/tsonic/read"))?;
    action(found, work.path())
}

pub fn request(folder: &str, alias: &str, producer: &str, modules: &Vec<String>) -> Vec<String> {
    answer(folder, alias, producer, modules, |found| {
        let mut rows = vec![String::new(), found.question.to_string()];
        rows.extend(found.place.into_iter().chain([found.identity]).chain(found.krate));
        rows.extend([String::from(path(&found.base)?), found.lock]);
        rows.push(found.settings.len().to_string());
        for file in &found.settings { rows.push(String::from(path(file)?)); }
        rows.extend(found.used);
        Ok(rows)
    })
}

pub fn inputs(folder: &str, alias: &str, producer: &str, modules: &Vec<String>) -> Vec<String> {
    answer(folder, alias, producer, modules, |found| in_folder(&found, Inspection::inputs))
}

pub fn documentation(folder: &str, alias: &str, producer: &str, modules: &Vec<String>) -> Vec<String> {
    answer(folder, alias, producer, modules, |found| in_folder(&found, Inspection::document))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn document_offsets_are_relative_to_the_first_row() -> Checked<()> {
        let mut rows = vec![String::new()];
        flatten(&mut rows, "", &serde_json::from_str(r#"{"z":[],"10":true,"2":{"n":null}}"#)?, 1);
        let values = rows.iter().skip(1).map(String::as_str).collect::<Vec<_>>();
        assert_eq!(values, ["", "", "object", "5", "2", "", "object", "3",
            "n", "", "null", "3", "10", "true", "boolean", "4", "z", "", "array", "5"]);
        Ok(())
    }

    #[test]
    fn refuses_incomplete_toolchain_report() {
        assert!(property("rustdoc\n", "host: ").is_err());
        assert_eq!(property("rustdoc\nhost: x86_64-unknown-linux-gnu\n", "host: ").unwrap(), "x86_64-unknown-linux-gnu");
    }

    #[test]
    fn a_state_names_the_contents_only_of_a_file_at_rest() -> Checked<()> {
        let root = Folder::new(&env::temp_dir())?;
        let file = root.path().join("lib.rs");
        let later = root.path().join("later/extra.rs");
        fs::write(&file, "pub fn first() {}")?;
        let paths = [&file, &later, &root.path().to_owned()].map(|file| Ok(String::from(path(file)?))).into_iter().collect::<Checked<Vec<_>>>()?;
        assert_eq!(states(&paths)?.iter().map(String::as_str).collect::<Vec<_>>(), ["", ABSENT, ""]);
        assert_eq!(contents(path(&file)?)?, b"pub fn first() {}");
        assert_eq!(contents(path(root.path())?)?, b"lib.rs");
        fs::write(&file, "pub fn other() {}")?;
        fs::create_dir(root.path().join("later"))?;
        fs::write(&later, "")?;
        assert_eq!(contents(path(&file)?)?, b"pub fn other() {}");
        assert_eq!(contents(path(&later)?)?, b"");
        assert_eq!(contents(path(root.path())?)?, b"later\0lib.rs");
        let settled = states(&vec![String::from("/")])?;
        assert_eq!(settled[0].as_str().split(' ').count(), 5);
        Ok(())
    }

    #[test]
    fn an_inspection_names_its_sources_and_leaves_no_folder() -> Checked<()> {
        let project = Folder::new(&env::temp_dir())?;
        let root = project.path().canonicalize()?;
        fs::create_dir_all(root.join("src"))?;
        fs::create_dir_all(root.join("calc/src"))?;
        fs::write(root.join("src/lib.rs"), "")?;
        fs::write(root.join("src/half.rs"), r#"
            pub const VERSION: &str = env!("CARGO_PKG_VERSION");
            pub const BASE: &str = env!("CARGO_MANIFEST_DIR");
            #[cfg(feature = "part")]
            pub fn half(n: i32) -> i32 { calc::twice(n) / 4 }
        "#)?;
        fs::write(root.join("calc/src/lib.rs"), "pub fn twice(n: i32) -> i32 { n * 2 }")?;
        fs::write(root.join("calc/build.rs"), "fn main() {}")?;
        let manifest = |name: &str| format!("[package]\nname = \"{name}\"\nversion = \"1.0.0\"\nedition = \"2024\"\n");
        fs::write(root.join("Cargo.toml"), manifest("app") + "[features]\ndefault=[\"part\"]\npart=[]\n[dependencies]\ncalc = { path = \"calc\" }\n")?;
        fs::write(root.join("calc/Cargo.toml"), manifest("calc"))?;
        run(&root, "cargo", &["generate-lockfile", "--offline"], false)?;
        begin();
        let folder = path(&root)?;
        let modules = Vec::from(["app_half", "src/half.rs"].map(str::to_owned));
        for (alias, modules, name) in [("calc", vec![], "twice"), ("", modules, "half")] {
            let asked = request(folder, alias, folder, &modules);
            assert_eq!(asked[0].as_str(), "");
            assert_eq!(asked.len(), 13 + asked[11].as_str().parse::<usize>()?);
            let used = inputs(folder, alias, folder, &modules);
            assert_eq!(used[0].as_str(), "");
            assert_eq!(used.len() % 3, 1);
            assert!(used.iter().any(|row| row.as_str() == "script"));
            let named = used.iter().any(|row| row.as_str().lines().any(|line| line == "calc/src/lib.rs:"));
            assert!(named || alias.is_empty());
            // The build script, and for the native files the crate that they use.
            let products = used.iter().filter(|row| row.as_str() == "products").count();
            assert_eq!(products, if alias.is_empty() { 2 } else { 1 });
            assert!(documentation(folder, alias, folder, &modules).iter().any(|row| row.as_str() == name));
        }
        fs::write(root.join("calc/src/lib.rs"), "pub fn")?;
        assert_ne!(documentation(folder, "calc", folder, &vec![])[0].as_str(), "");
        let left = fs::read_dir(root.join("target/tsonic/read"))?.map(|entry| Ok(entry?.file_name())).collect::<Checked<Vec<_>>>()?;
        assert_eq!(left, ["build"]);
        Ok(())
    }

    #[test]
    fn normal_features_exclude_workspace_defaults_and_non_target_edges() -> Checked<()> {
        let temp = Folder::new(&env::temp_dir())?;
        let workspace = temp.path().canonicalize()?;
        let root = workspace.join("app");
        let manifest = |name: &str| format!("[package]\nname='{name}'\nversion='1.0.0'\nedition='2024'\n");
        fs::write(workspace.join("Cargo.toml"), "[workspace]\nmembers=['app','member','mac']\nexclude=['external']\nresolver='3'")?;
        for name in ["app", "member", "external", "mac"] { fs::create_dir_all(workspace.join(name).join("src"))?; }
        for name in ["member", "external"] {
            let dep = workspace.join(name);
            fs::write(dep.join("Cargo.toml"), manifest(name) + "[features]\ndefault=['left']\nleft=[]\nright=[]")?;
            fs::write(dep.join("src/lib.rs"), r#"#[cfg(all(feature="right", not(feature="left")))] pub struct OnlyRight;"#)?;
        }
        fs::write(workspace.join("mac/Cargo.toml"), manifest("mac") + "[lib]\nproc-macro=true")?;
        fs::write(workspace.join("mac/src/lib.rs"), "extern crate proc_macro; use proc_macro::TokenStream; #[proc_macro_attribute] pub fn keep(_: TokenStream, t: TokenStream) -> TokenStream { t }")?;
        fs::write(root.join("Cargo.toml"), manifest("app") + r#"
            [[bin]]
            name="app"
            path="out/rust/main.rs"
            [dependencies]
            other={package="member",path="../member",default-features=false,features=["right"]}
            external={path="../external",default-features=false,features=["right"]}
            mac={path="../mac"}
            [build-dependencies]
            other={package="member",path="../member"}
            [dev-dependencies]
            external={path="../external"}
        "#)?;
        fs::write(root.join("src/native.rs"), "#[mac::keep] pub fn accepts(_: other::OnlyRight, _: external::OnlyRight) {}")?;
        run(&root, "cargo", &["generate-lockfile", "--offline"], false)?;
        begin();
        let folder = path(&root)?;
        let modules = Vec::from(["surface", "src/native.rs"].map(str::to_owned));
        for (alias, modules, name) in [("other", vec![], "OnlyRight"), ("", modules, "accepts")] {
            let rows = inputs(folder, alias, folder, &modules);
            assert_eq!(rows[0].as_str(), "");
            let rows = documentation(folder, alias, folder, &modules);
            assert_eq!(rows[0].as_str(), "");
            assert!(rows.iter().any(|s| s.as_str() == name));
        }
        Ok(())
    }

    #[test]
    fn a_changed_manifest_refuses_the_kept_graph() -> Checked<()> {
        let project = Folder::new(&env::temp_dir())?;
        let root = project.path().canonicalize()?;
        fs::create_dir_all(root.join("src"))?;
        fs::write(root.join("src/lib.rs"), "")?;
        let manifest = "[package]\nname = \"sample\"\nversion = \"1.0.0\"\nedition = \"2024\"\n";
        fs::write(root.join("Cargo.toml"), manifest)?;
        run(&root, "cargo", &["generate-lockfile", "--offline"], false)?;
        begin();
        let triple = target(&ask(&root, "rustdoc", &["-vV"])?)?;
        unchanged(&root, &metadata(&root, &triple)?)?;
        fs::write(root.join("Cargo.toml"), format!("{manifest}[features]\nextra = []\n"))?;
        assert_eq!(unchanged(&root, &metadata(&root, &triple)?).unwrap_err().to_string(), CHANGED);
        Ok(())
    }

    #[test]
    fn standalone_compiler_names_its_own_installation() -> Checked<()> {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let project = Folder::new(&env::temp_dir())?;
        let dir = project.path();
        let root = dir.join("standalone");
        fs::create_dir_all(root.join("bin"))?;
        fs::create_dir_all(dir.join("lib/rustlib/test-host/lib"))?;
        fs::create_dir_all(dir.join("lib/rustlib/src/rust/library/core/src"))?;
        fs::write(dir.join("lib/rustlib/src/rust/library/core/src/lib.rs"), "")?;
        symlink(dir.join("lib"), root.join("lib"))?;
        let cmd = root.join("bin/rustc");
        fs::write(&cmd, "#!/bin/sh\nif [ \"$1\" = -vV ]; then echo 'host: test-host\nrelease: test'; else echo \"$PWD/standalone\"; fi\n")?;
        fs::set_permissions(&cmd, fs::Permissions::from_mode(0o755))?;
        symlink(&cmd, root.join("bin/rustdoc"))?;
        let report = run(dir, path(&cmd)?, &["-vV"], false)?;
        assert!(matches!(toolchain(dir, &report, "core", "test-host", path(&cmd)?)?, Standard::Sources { .. }));
        Ok(())
    }
}
