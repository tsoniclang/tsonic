// Cargo and rustdoc I/O for the native command. Signatures are interpreted by the shared reader.
#![allow(non_snake_case)]
use serde_json::{Value as Json, json};
use sha2::{Digest, Sha256};
use std::{cell::RefCell, collections::{BTreeMap, BTreeSet}, env, fs, path::{Path, PathBuf}, process::Command, rc::Rc, time::{Duration, SystemTime, UNIX_EPOCH}};
use toml::{Table, Value as Toml};
use tsonic_runtime::Text;

#[path = "workspace.rs"]
mod workspace;

type Checked<T> = Result<T, Box<dyn std::error::Error>>;
type Rows = Vec<Text>;

pub fn version() -> Text { Text::literal(env!("CARGO_PKG_VERSION")) }

fn text(s: impl AsRef<str>) -> Text { Text::from(s.as_ref()) }
fn path(p: &Path) -> Checked<&str> { p.to_str().ok_or_else(|| "Expected a UTF-8 path".into()) }
fn cargo(root: &Path) -> Checked<Table> { Ok(fs::read_to_string(root.join("Cargo.toml"))?.parse()?) }
fn problem(error: Box<dyn std::error::Error>) -> Rows { vec![text(error.to_string())] }
fn field(row: Option<&Toml>, name: &str) -> Text {
    match row.and_then(|r| r.get(name)) {
        Some(value) => text(value.as_str().unwrap_or("<inherited or invalid>")),
        None => text(""),
    }
}

pub fn toolVersion(folder: &str, name: &str) -> Text {
    let exe = match name {
        "rustc" => rustc(),
        "rustdoc" | "cargo" => name.to_owned(),
        _ => return text(""),
    };
    // The first line of the long report is the short one.
    let report = fs::canonicalize(folder).map_err(Into::into).and_then(|root| ask(&root, &exe, &["-vV"]));
    text(report.unwrap_or_default().lines().next().unwrap_or_default().trim())
}

// The answers of the tools and the file contents that the current reader has asked for.
#[derive(Default)]
struct Answers {
    reports: BTreeMap<(PathBuf, Vec<String>), String>,
    graphs: BTreeMap<(PathBuf, String), Graph>,
    contents: BTreeMap<PathBuf, Content>,
}

#[derive(Clone)]
struct Content { state: [u64; 7], digest: String, reaches: bool }

type Inputs = Vec<(PathBuf, String)>;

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

// The content is read once for each state of the file. A write changes the state time, which no program can set.
fn content(file: &Path) -> Checked<Content> {
    use std::os::unix::fs::MetadataExt;
    let row = fs::metadata(file)?;
    let state = [row.dev(), row.ino(), row.size(), row.mtime() as u64, row.mtime_nsec() as u64, row.ctime() as u64, row.ctime_nsec() as u64];
    if let Some(known) = ANSWERS.with_borrow(|answers| answers.contents.get(file).filter(|known| known.state == state).cloned()) {
        return Ok(known);
    }
    let data = fs::read(file)?;
    let reaches = file.extension().is_some_and(|suffix| suffix == "rs") && {
        let body = String::from_utf8_lossy(&data);
        ["include", "env!", "path", "env !", "option_env"].iter().any(|word| body.contains(word))
    };
    let known = Content { state, digest: digest(data), reaches };
    ANSWERS.with_borrow_mut(|answers| answers.contents.insert(file.to_owned(), known.clone()));
    Ok(known)
}

pub fn manifest(folder: &str) -> Vec<Text> { fields(folder).unwrap_or_else(problem) }

fn fields(folder: &str) -> Checked<Rows> {
    let root = Path::new(folder);
    let mut doc = cargo(root)?;
    let inherited = workspace::package(root, &mut doc)?;
    let package = doc.get("package");
    let rt = workspace::runtime(root, &doc);
    let native = rt.as_ref().and_then(|m| m.get("package"));
    let mut result = vec![text(""), field(package, "edition"), field(package, "rust-version"), field(native, "name"), field(native, "version")];
    if let Some(file) = inherited { result.push(text(path(&file)?)); }
    Ok(result)
}

pub fn roots(folder: &str) -> Vec<Text> {
    let doc = match cargo(Path::new(folder)) { Ok(x) => x, Err(e) => return problem(e) };
    let mut fields = vec![text(""), field(doc.get("package"), "name"), field(doc.get("lib"), "path")];
    if let Some(bins) = doc.get("bin").and_then(Toml::as_array) {
        for bin in bins { fields.push(field(Some(bin), "path")); }
    }
    fields
}

fn run(root: &Path, program: &str, args: &[&str], inspect: bool) -> Checked<String> {
    let mut cmd = Command::new(program);
    cmd.current_dir(root).args(args).env("CARGO_NET_OFFLINE", "true").env("CARGO_BUILD_JOBS", "1");
    if inspect { cmd.env("RUSTC_BOOTSTRAP", "1"); }
    if let Some(target) = args.windows(2).find(|a| a[0] == "--target") {
        if program.ends_with("/rustdoc") { cmd.env("STD_ENV_ARCH", target[1].split('-').next().unwrap_or_default()); }
    }
    let output = cmd.output()?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).into_owned().into()); }
    Ok(String::from_utf8(output.stdout)?)
}

fn digest(data: impl AsRef<[u8]>) -> String {
    use std::fmt::Write;
    let mut result = String::with_capacity(64);
    for byte in Sha256::digest(data) { write!(result, "{byte:02x}").unwrap(); }
    result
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
pub fn targetTriple(folder: &str) -> std::io::Result<Text> {
    let read = || -> Checked<Text> { Ok(text(target(&ask(&fs::canonicalize(folder)?, &rustc(), &["-vV"])?)?)) };
    read().map_err(|error| std::io::Error::other(error.to_string()))
}
fn metadata(root: &Path, triple: &str) -> Checked<Graph> {
    let key = (root.to_owned(), triple.to_owned());
    if let Some(known) = ANSWERS.with_borrow(|answers| answers.graphs.get(&key).cloned()) { return Ok(known); }
    let start = SystemTime::now().duration_since(UNIX_EPOCH)?;
    let data = run(root, "cargo", &["metadata", "--format-version", "1", "--locked", "--offline", "--filter-platform", triple], false)?;
    let answer = Rc::new(serde_json::from_str(&data)?);
    let inputs = Rc::new(graph_inputs(root, &answer)?);
    for (file, _) in inputs.iter() {
        let [.., seconds, part] = content(file)?.state;
        // Cargo could have read the file before or after such a change.
        if Duration::new(seconds, part as u32) >= start { return Err(CHANGED.into()); }
    }
    let graph = Graph { answer, inputs };
    ANSWERS.with_borrow_mut(|answers| answers.graphs.insert(key, graph.clone()));
    Ok(graph)
}

fn cargo_home() -> PathBuf {
    env::var_os("CARGO_HOME").map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env::var_os("HOME").unwrap_or_default()).join(".cargo"))
}

// The files that decide the graph of a folder, with their contents: the lock, each manifest outside of the registry, also
// those of packages that no crate uses, and the settings of Cargo.
fn graph_inputs(root: &Path, graph: &Json) -> Checked<Inputs> {
    let workspace = Path::new(string(&graph["workspace_root"])?);
    let mut files = BTreeSet::from([workspace.join("Cargo.lock"), workspace.join("Cargo.toml")]);
    for pkg in array(&graph["packages"])? {
        if pkg["source"].is_null() { files.insert(PathBuf::from(string(&pkg["manifest_path"])?)); }
    }
    for dir in std::iter::once(cargo_home()).chain(root.ancestors().map(|p| p.join(".cargo"))) {
        files.extend(["config", "config.toml"].map(|name| dir.join(name)).into_iter().filter(|file| file.is_file()));
    }
    files.into_iter().map(|file| { let hash = content(&file)?.digest; Ok((file, hash)) }).collect()
}

// The graph is asked once. An inspection may use it only while the files that decided it are the same.
fn unchanged(root: &Path, graph: &Graph) -> Checked<()> {
    if *graph.inputs == graph_inputs(root, &graph.answer)? { Ok(()) } else { Err(CHANGED.into()) }
}

pub fn cargoGraph(folder: &str) -> Rows {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let graph = metadata(&root, &target(&ask(&root, "rustdoc", &["-vV"])?)?)?.answer;
        let mut rows = vec![text("")];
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
    let deps = direct(graph, root)?;
    let mut matching = deps.into_iter().filter(|d| d["name"] == alias);
    let message = || format!("Expected one active direct dependency named {alias}");
    let edge = matching.next().ok_or_else(message)?;
    if matching.next().is_some() { return Err(message().into()); }
    let pkg = package(graph, &edge["pkg"])?;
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
pub fn dependency(folder: &str, packageFolder: &str) -> Vec<Text> {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let graph = metadata(&root, &target(&ask(&root, "rustdoc", &["-vV"])?)?)?.answer;
        let installed = Path::new(packageFolder).canonicalize()?;
        let expected = installed.join("Cargo.toml").canonicalize()?;
        let mut matches = vec![];
        for dep in direct(&graph, &root)? {
            let p = package(&graph, &dep["pkg"])?;
            if Path::new(string(&p["manifest_path"])?).canonicalize()? == expected {
                matches.push(string(&dep["name"])?);
            }
        }
        if let [name] = matches.as_slice() { return Ok(vec![text(""), text(name)]); }
        Err(format!("Add a distinct direct dependency using cargo add --path {}", quote(&relative(&root, &installed)?)).into())
    };
    read().unwrap_or_else(problem)
}

pub fn feature(folder: &str, alias: &str, modules: &Vec<Text>) -> Rows {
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
        if missing.is_empty() { return Ok(vec![text(""), text("")]); }
        let name = string(&pkg["name"])?;
        let mut add = String::from("cargo add ");
        if pkg["source"].is_null() {
            let dir = Path::new(string(&pkg["manifest_path"])?).parent().ok_or("Missing package directory")?;
            add += &format!("--path {}", quote(&relative(&root, dir)?));
        } else { add += &quote(name); }
        if name.replace('-', "_") != alias { add += &format!(" --rename {}", quote(alias)); }
        let flags: Vec<_> = missing.into_iter().collect();
        let subject = if flags.len() == 1 { "feature" } else { "features" };
        Ok(vec![text(format!("Missing {subject} {} of {name}. Run {add} --features {}", flags.join(", "), quote(&flags.join(",")))), modules[site].clone()])
    };
    read().unwrap_or_else(|e| vec![text(e.to_string()), text("")])
}

fn flatten(rows: &mut Rows, key: &str, value: &Json, base: usize) {
    let index = rows.len();
    let (kind, scalar) = match value {
        Json::Object(_) => ("object", text("")),
        Json::Array(_) => ("array", text("")),
        Json::String(s) => ("string", text(s)),
        Json::Number(n) => ("number", text(n.to_string())),
        Json::Bool(b) => ("boolean", text(b.to_string())),
        Json::Null => ("null", text("")),
    };
    rows.extend([text(key), scalar, text(kind), text("")]);
    if let Some(items) = value.as_array() {
        for (i, item) in items.iter().enumerate() { flatten(rows, &i.to_string(), item, base); }
    } else if let Some(entries) = value.as_object() {
        // JavaScript enumerates index properties first in numeric order.
        let mut fields: Vec<_> = entries.iter().collect();
        fields.sort_by_key(|(name, _)| name.parse::<u32>().ok().filter(|n| n.to_string() == **name).unwrap_or(u32::MAX));
        for (name, item) in fields { flatten(rows, name, item, base); }
    }
    rows[index+3] = text(((rows.len() - base) / 4).to_string());
}

fn result(identity: String, files: &[PathBuf], contents: &str, krate: [&str; 3]) -> Checked<Rows> {
    let mut rows = vec![text(identity), text(digest(contents)), text(files.len().to_string())];
    rows.insert(0, text(""));
    rows.extend(krate.map(text));
    for file in files { rows.push(text(path(file)?)); }
    let base = rows.len();
    flatten(&mut rows, "", &serde_json::from_str(contents)?, base);
    Ok(rows)
}

fn probe_manifest(root: &Path, pkg: &Json, base: &Path) -> Checked<String> {
    let mut original = cargo(root)?;
    let mut probe = Table::new();
    let mut package = Table::new();
    for key in ["name", "version", "edition"] { package.insert(key.into(), Toml::String(string(&pkg[key])?.to_owned())); }
    for key in ["build", "autobins"] { package.insert(key.into(), Toml::Boolean(false)); }
    probe.insert("package".into(), Toml::Table(package));
    probe.insert("workspace".into(), Toml::Table(Table::new()));
    probe.insert("lib".into(), Toml::Table("name='tsonic_probe'\npath='lib.rs'".parse()?));
    workspace::probe(root, base, &mut original)?;
    for key in ["features", "dependencies", "target", "patch"] {
        if let Some(value) = original.remove(key) { probe.insert(key.into(), value); }
    }
    Ok(toml::to_string(&probe)?)
}

fn dependencies(graph: &Json, root: &Path) -> Checked<BTreeSet<String>> {
    direct(graph, root)?.into_iter().map(|d| {
        let features = &node(graph, &d["pkg"])?["features"];
        Ok(json!([d["name"], d["pkg"], features]).to_string())
    }).collect()
}
fn hashes(files: &[PathBuf]) -> Checked<Vec<String>> {
    files.iter().map(|file| Ok(digest(fs::read(file)?))).collect()
}

// Keep the documentation itself local to this invocation. Cargo owns
// freshness and locking for the intermediates below the graph directory.
fn intermediates(root: &Path, graph: &Json, compiler: &str, triple: &str) -> Checked<String> {
    let mut files = Sources::default();
    for pkg in array(&graph["packages"])? {
        if !pkg["source"].is_null() { continue; }
        let dir = Path::new(string(&pkg["manifest_path"])?).parent().ok_or("Missing package directory")?;
        if dir != root { files.directory(dir)?; }
    }
    let lock = Path::new(string(&graph["workspace_root"])?).join("Cargo.lock");
    let key = (compiler, triple, digest(fs::read(lock)?), &graph["resolve"], files.entries);
    let dir = root.join("target/tsonic/read/build").join(digest(serde_json::to_vec(&key)?));
    let location = path(&dir)?;
    if location.contains(['{', '}']) { return Ok(String::new()); }
    Ok(format!("build.build-dir={}", serde_json::to_string(location)?))
}

pub fn application(folder: &str, modules: &Vec<Text>) -> Vec<Text> {
    let read = || -> Checked<Rows> {
        let root = Path::new(folder).canonicalize()?;
        let compiler = ask(&root, "rustdoc", &["-vV"])?;
        let triple = target(&compiler)?;
        let known = metadata(&root, &triple)?;
        unchanged(&root, &known)?;
        let graph = known.answer;
        let pkg = local(&graph, &root)?;
        let base = Path::new(string(&graph["workspace_root"])?);
        let lock = base.join("Cargo.lock");
        let mut files = vec![PathBuf::from(string(&pkg["manifest_path"])?), lock.clone()];
        if base != root { files.push(base.join("Cargo.toml")); }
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
            files.push(file);
        }
        let scratch = root.join("target/tsonic/read/native");
        fs::create_dir_all(&scratch)?;
        let dir = tempfile::Builder::new().prefix("probe-").tempdir_in(scratch)?;
        let work = dir.path();
        let before = hashes(&files)?;
        fs::write(work.join("Cargo.toml"), probe_manifest(&root, pkg, base)?)?;
        fs::write(work.join("lib.rs"), lines.join("\n"))?;
        fs::copy(lock, work.join("Cargo.lock"))?;
        if dependencies(&metadata(work, &triple)?.answer, work)? != dependencies(&graph, &root)? {
            return Err("Native probe does not reproduce the locked dependency graph".into());
        }
        let config = intermediates(&root, &graph, &compiler, &triple)?;
        let mut args = vec!["rustdoc", "--lib", "--locked", "--offline", "--target", &triple];
        if !config.is_empty() { args.extend(["--config", &config]); }
        args.extend(["--target-dir", path(work)?, "--", "-Z", "unstable-options", "--document-private-items", "--document-hidden-items", "--output-format", "json"]);
        run(work, "cargo", &args, true)?;
        if hashes(&files)? != before { return Err("Native inputs changed".into()); }
        let data = fs::read_to_string(work.join(&triple).join("doc/tsonic_probe.json"))?;
        let key = digest(json!([compiler, triple, before, lines]).to_string());
        result(format!("{}#{key}", string(&pkg["id"])?), &files, &data, ["", "", ""])
    };
    read().unwrap_or_else(problem)
}

#[derive(Default)]
struct Sources {
    entries: Vec<(PathBuf, String)>,
    uncertain: bool,
}

impl Sources {
    fn file(&mut self, file: &Path) -> Checked<()> {
        if self.entries.iter().any(|(known, _)| known == file) { return Ok(()); }
        let known = content(file)?;
        self.uncertain |= known.reaches;
        self.entries.push((file.to_owned(), known.digest));
        Ok(())
    }

    fn directory(&mut self, root: &Path) -> Checked<()> {
        let mut children: Vec<_> = fs::read_dir(root)?.collect::<Result<_, _>>()?;
        children.sort_by_key(|child| child.file_name());
        for entry in children {
            let kind = entry.file_type()?;
            if kind.is_symlink() { self.uncertain = true; continue; }
            if kind.is_file() { self.file(&entry.path())?; }
            if kind.is_dir() && !matches!(entry.file_name().to_str(), Some(".git" | "target" | "node_modules")) {
                self.directory(&entry.path())?;
            }
        }
        Ok(())
    }

    fn visit(&mut self, graph: &Json, pkg: &Json, seen: &mut BTreeSet<String>) -> Checked<()> {
        let id = &pkg["id"];
        if !seen.insert(string(id)?.to_owned()) { return Ok(()); }
        for target in array(&pkg["targets"])? {
            if array(&target["kind"])?.iter().any(|k| k == "custom-build" || k == "proc-macro") { self.uncertain = true; }
        }
        self.directory(Path::new(string(&pkg["manifest_path"])?).parent().ok_or("Missing package directory")?)?;
        for edge in array(&node(graph, id)?["deps"])? {
            if array(&edge["dep_kinds"])?.iter().any(|kind| kind["kind"] != "dev") {
                self.visit(graph, package(graph, &edge["pkg"])?, seen)?;
            }
        }
        Ok(())
    }

    fn paths(&self) -> Vec<PathBuf> { self.entries.iter().map(|(file,_)| file.clone()).collect() }
}

fn registry_checksum(home: &Path, pkg: &Json, lock: &Path) -> Checked<String> {
    let name = string(&pkg["name"])?;
    let version = string(&pkg["version"])?;
    let archive = format!("{name}-{version}.crate");
    if Path::new(&archive).file_name().and_then(|s| s.to_str()) != Some(archive.as_str()) {
        return Err("Invalid Cargo registry identity".into());
    }
    let record = format!("\n[[package]]\nname = {}\nversion = {}\nsource = {}\n",
        pkg["name"], pkg["version"], pkg["source"]);
    let locked = fs::read_to_string(lock)?;
    for index in fs::read_dir(home.join("registry/cache"))? {
        let file = index?.path().join(&archive);
        if file.is_file() {
            let checksum = digest(fs::read(file)?);
            if locked.contains(&format!("{record}checksum = \"{checksum}\"\n")) { return Ok(checksum); }
        }
    }
    Err(format!("No cached archive matches Cargo.lock for {archive}").into())
}

fn snapshot(root: &Path, graph: &Graph, pkg: &Json, compiler: &str, triple: &str) -> Checked<(Sources, String, String)> {
    let Graph { answer, inputs } = graph;
    let lock = Path::new(string(&answer["workspace_root"])?).join("Cargo.lock");
    unchanged(root, graph)?;
    let mut files = Sources::default();
    files.file(&lock)?;
    files.visit(answer, pkg, &mut BTreeSet::new())?;
    let folder = Path::new(string(&pkg["manifest_path"])?).parent().ok_or("Missing package directory")?;
    let checksum = if pkg["source"].as_str().is_some_and(|s| s.starts_with("registry+")) {
        registry_checksum(&cargo_home(), pkg, &lock)?
    } else {
        let own: Vec<_> = files.entries.iter().filter_map(|(file, hash)| {
            if file == &lock { return None; }
            Some((file.strip_prefix(folder).ok()?, hash))
        }).collect();
        digest(serde_json::to_vec(&own)?)
    };
    // Also the manifests of packages that this crate does not use: they decide the graph.
    for (file, _) in inputs.iter() { files.file(file)?; }
    let environment: BTreeMap<_,_> = env::vars().filter(|(key,_)|
        ["CARGO", "RUST", "HOST", "TARGET", "PATH"].iter().any(|prefix| key.starts_with(prefix))).collect();
    let key = digest(serde_json::to_vec(&(compiler, triple, environment, &pkg["id"], answer.as_ref(), &files.entries))?);
    Ok((files, key, checksum))
}

fn inspect(root: &Path, producer: &Path, alias: &str, compiler: &str, triple: &str) -> Checked<Rows> {
    let known = metadata(root, triple)?;
    let graph = &known.answer;
    let (pkg, lib, features) = selected(graph, producer, alias)?;
    let (files, key, checksum) = snapshot(root, &known, pkg, compiler, triple)?;
    let base = root.join("target/tsonic/read").join(&key);
    let cached = base.join("signature-private.json");
    let id = string(&pkg["id"])?;
    let contents = if !files.uncertain && cached.exists() {
        fs::read_to_string(cached)?
    } else {
        fs::create_dir_all(&base)?;
        let work = tempfile::Builder::new().prefix("inspection-").tempdir_in(&base)?;
        let mut args = vec!["rustdoc", "--locked", "--offline", "--package", id, "--lib"];
        let config = intermediates(root, graph, compiler, triple)?;
        if !config.is_empty() { args.extend(["--config", &config]); }
        let enabled = features.join(",");
        if array(&graph["workspace_members"])?.contains(&pkg["id"]) {
            args.push("--no-default-features");
            if !enabled.is_empty() { args.extend(["--features", &enabled]); }
        }
        args.extend(["--target", triple, "--target-dir", path(work.path())?, "--", "-Z", "unstable-options", "--document-private-items", "--document-hidden-items", "--output-format", "json"]);
        run(root, "cargo", &args, true)?;
        let doc = work.path().join(triple).join("doc").join(format!("{}.json", string(&lib["name"])?));
        let contents = fs::read_to_string(&doc)?;
        // The key holds every manifest that decides the graph, so the graph needs no second question.
        let (after, later, _) = snapshot(root, &known, pkg, compiler, triple)?;
        if key != later { return Err(CHANGED.into()); }
        if !files.uncertain && !after.uncertain {
            serde_json::from_str::<Json>(&contents)?;
            fs::rename(doc, cached)?;
        }
        contents
    };
    result(format!("{id}#{key}"), &files.paths(), &contents, [string(&pkg["name"])?, string(&pkg["version"])?, &checksum])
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

fn standard_inputs(root: &Path, library: &Path, compiler: &str, triple: &str, name: &str) -> Checked<(Sources, String)> {
    let mut files = Sources::default();
    files.directory(library)?;
    let mut libs = fs::read_dir(root.join("lib/rustlib").join(triple).join("lib"))?
        .collect::<Result<Vec<_>, _>>()?;
    libs.sort_by_key(|entry| entry.file_name());
    for entry in libs {
        if entry.path().extension().is_some_and(|ext| ext == "rmeta") { files.file(&entry.path())?; }
    }
    let key = digest(serde_json::to_vec(&(name, compiler, triple, &files.entries))?);
    Ok((files, key))
}

fn standard(folder: &Path, name: &str, compiler: &str, triple: &str) -> Checked<Rows> {
    let release = property(compiler, "release: ")?;
    let (root, library) = match toolchain(folder, compiler, name, triple, &rustc())? {
        Standard::Sources { root, library } => (root, library),
        Standard::Json(file) => {
            let data = fs::read_to_string(&file)?;
            let key = digest(format!("{compiler}{triple}{data}"));
            return result(format!("{name}#{key}"), &[file], &data, [name, release, &digest(&data)]);
        }
    };
    let (files, key) = standard_inputs(&root, &library, compiler, triple, name)?;
    let out = folder.join("target/tsonic/read").join(&key);
    let cached = out.join(format!("{name}.json"));
    if !cached.exists() {
        fs::create_dir_all(&out)?;
        let work = tempfile::Builder::new().prefix("rustdoc-").tempdir_in(&out)?;
        let source = library.join(format!("{name}/src/lib.rs"));
        let mut args = vec![path(&source)?, "--sysroot", path(&root)?, "--crate-name", name,
            "--edition=2024", "--target", triple, "-Z", "unstable-options", "--output-format", "json", "-o", path(work.path())?];
        if name == "std" {
            args.extend(["-Zcrate-attr=feature(rustc_private)", "--cfg", "backtrace_in_libstd"]);
            for dep in ["alloc", "cfg_if", "hashbrown", "std_detect", "rustc_demangle"] { args.extend(["--extern", dep]); }
        }
        run(folder, path(&root.join("bin/rustdoc"))?, &args, true)?;
        if standard_inputs(&root, &library, compiler, triple, name)?.1 != key { return Err("Rust sources changed".into()); }
        let fresh = work.path().join(format!("{name}.json"));
        serde_json::from_reader::<_, Json>(fs::File::open(&fresh)?)?;
        fs::rename(fresh, &cached)?;
    }
    let data = fs::read_to_string(cached)?;
    result(format!("{name}#{key}"), &files.paths(), &data, [name, release, &digest(&data)])
}

pub fn documentation(folder: &str, alias: &str, producer: &str) -> Rows {
    let builtin = matches!(alias, "std" | "alloc" | "core");
    let read = || -> Checked<Rows> {
        let root = fs::canonicalize(folder)?;
        let tool = if builtin { rustc() } else { "rustdoc".to_owned() };
        let compiler = ask(&root, &tool, &["-vV"])?;
        let triple = target(&compiler)?;
        if builtin { standard(&root, alias, &compiler, &triple) }
        else { inspect(&root, Path::new(producer), alias, &compiler, &triple) }
    };
    read().unwrap_or_else(|err| {
        let hint = if builtin { "" } else { "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies." };
        vec![text(format!("{err}{hint}"))]
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn document_offsets_are_relative_to_the_first_row() {
        let rows = result("demo".into(), &[], r#"{"z":[],"10":true,"2":{"n":null}}"#, ["n","v","sum"]).unwrap();
        let values = rows.iter().skip(7).map(Text::as_str).collect::<Vec<_>>();
        assert_eq!(values, ["", "", "object", "5", "2", "", "object", "3",
            "n", "", "null", "3", "10", "true", "boolean", "4", "z", "", "array", "5"]);
    }

    #[test]
    fn refuses_incomplete_toolchain_report() {
        assert!(property("rustdoc\n", "host: ").is_err());
        assert_eq!(property("rustdoc\nhost: x86_64-unknown-linux-gnu\n", "host: ").unwrap(), "x86_64-unknown-linux-gnu");
    }

    #[test]
    fn changed_sources_change_the_snapshot() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("lib.rs");
        fs::write(&file, "pub fn first() {}").unwrap();
        let mut first = Sources::default();
        first.directory(root.path()).unwrap();
        fs::write(&file, "include!(\"extra.rs\");").unwrap();
        let mut second = Sources::default();
        second.directory(root.path()).unwrap();
        assert!(second.uncertain);
        assert_ne!(first.entries, second.entries);
    }

    #[test]
    fn a_changed_manifest_refuses_the_kept_graph() -> Checked<()> {
        let project = tempfile::tempdir()?;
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
        let project = tempfile::tempdir()?;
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
