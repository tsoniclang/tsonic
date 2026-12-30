// Resolve only explicit Cargo inheritance. Cargo metadata remains authoritative for the probe graph.
use super::{Checked, Table, Toml, cargo, path};
use std::path::{Path, PathBuf};

pub(super) fn runtime(root: &Path, manifest: &Table) -> Option<Table> {
    let dep = manifest.get("dependencies")?.get("tsonic_runtime")?;
    if dep.get("optional").and_then(Toml::as_bool) == Some(true) { return None; }
    if dep.get("package").is_some_and(|v| v.as_str() != Some("tsonic_runtime")) { return None; }
    let folder = root.join(dep.get("path")?.as_str()?).canonicalize().ok()?;
    // npm installs the packages of a workspace in the folder of the workspace, so Node looks in every parent.
    let root = root.canonicalize().ok()?;
    let installed = root.ancestors().map(|at| at.join("node_modules/@tsonic/rust/runtime")).find(|at| at.exists())?;
    if folder != installed.canonicalize().ok()? { return None; }
    cargo(&folder).ok()
}

fn inherited(value: Option<&Toml>) -> bool {
    value.and_then(|v| v.get("workspace")).and_then(Toml::as_bool) == Some(true)
}

fn locate(root: &Path, doc: &Table) -> Checked<PathBuf> {
    if let Some(dir) = doc.get("package").and_then(|p| p.get("workspace")).and_then(Toml::as_str) {
        return Ok(root.join(dir).canonicalize()?);
    }
    for dir in root.canonicalize()?.ancestors() {
        if dir.join("Cargo.toml").is_file() && cargo(dir)?.contains_key("workspace") {
            return Ok(dir.to_owned());
        }
    }
    Err("Cannot find [workspace] for inherited Cargo fields".into())
}

pub(super) fn package(root: &Path, doc: &mut Table) -> Checked<Option<PathBuf>> {
    let keys = ["edition", "rust-version"];
    let needs = keys.iter().any(|k| inherited(doc.get("package").and_then(|p| p.get(*k))));
    let dep = doc.get("dependencies").and_then(|d| d.get("tsonic_runtime"));
    if !needs && !inherited(dep) { return Ok(None); }
    let base = locate(root, doc)?;
    let parent = cargo(&base)?;
    let workspace = parent.get("workspace").ok_or("Expected [workspace]")?;
    if let Some(pkg) = doc.get_mut("package").and_then(Toml::as_table_mut) {
        for key in keys {
            if inherited(pkg.get(key)) {
                let value = workspace.get("package").and_then(|p| p.get(key))
                    .ok_or_else(|| format!("Missing workspace.package.{key}"))?;
                pkg.insert(key.into(), value.clone());
            }
        }
    }
    if let Some(dep) = doc.get_mut("dependencies").and_then(|d| d.get_mut("tsonic_runtime")) {
        resolve(root, &base, workspace, "tsonic_runtime", dep)?;
    }
    Ok(Some(base.join("Cargo.toml")))
}

fn resolve(root: &Path, base: &Path, workspace: &Toml, key: &str, dep: &mut Toml) -> Checked<()> {
    let mut from = root;
    if inherited(Some(dep)) {
        from = base;
        let source = workspace.get("dependencies").and_then(|deps| deps.get(key))
            .ok_or_else(|| format!("Missing workspace.dependencies.{key}"))?;
        let mut row = match source {
            Toml::String(_) => Table::from_iter([("version".into(), source.clone())]),
            Toml::Table(t) => t.clone(),
            _ => return Err(format!("Invalid workspace.dependencies.{key}").into()),
        };
        if let Some(features) = dep.get("features").and_then(Toml::as_array) {
            let mut all = row.get("features").and_then(Toml::as_array).cloned().unwrap_or_default();
            all.extend_from_slice(features);
            row.insert("features".into(), Toml::Array(all));
        }
        for field in ["optional", "default-features", "public"] {
            if let Some(value) = dep.get(field) { row.insert(field.into(), value.clone()); }
        }
        *dep = Toml::Table(row);
    }
    if let Some(row) = dep.as_table_mut() {
        if let Some(dir) = row.get("path").and_then(Toml::as_str) {
            let value = path(&from.join(dir))?.to_owned();
            row.insert("path".into(), Toml::String(value));
        }
    }
    Ok(())
}

fn absolute(root: &Path, base: &Path, workspace: &Toml, deps: Option<&mut Toml>) -> Checked<()> {
    if let Some(table) = deps.and_then(Toml::as_table_mut) {
        for (key, dep) in table.iter_mut() { resolve(root, base, workspace, key, dep)?; }
    }
    Ok(())
}

pub(super) fn probe(root: &Path, base: &Path, original: &mut Table) -> Checked<()> {
    let mut parent = cargo(base)?;
    let empty = Toml::Table(Table::new());
    let workspace = parent.get("workspace").unwrap_or(&empty);
    absolute(root, base, workspace, original.get_mut("dependencies"))?;
    if let Some(items) = original.get_mut("target").and_then(Toml::as_table_mut) {
        for (_, row) in items.iter_mut() {
            for key in ["dependencies", "build-dependencies", "dev-dependencies"] {
                absolute(root, base, workspace, row.get_mut(key))?;
            }
        }
    }
    original.remove("patch");
    if let Some(mut patch) = parent.remove("patch") {
        if let Some(items) = patch.as_table_mut() {
            for (_, row) in items.iter_mut() { absolute(base, base, &empty, Some(row))?; }
        }
        original.insert("patch".into(), patch);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inherited_dependencies_merge_features_and_keep_the_root_path() {
        let parent: Table = r#"[dependencies]
lib = { package = "provider", path = "native", features = ["shared"], default-features = false }
other = "1"
"#.parse().unwrap();
        let mut doc: Table = r#"[dependencies]
lib = { workspace = true, features = ["extra"], optional = true }
other.workspace = true
local.path = "own"
"#.parse().unwrap();
        absolute(Path::new("/base/app"), Path::new("/base"), &Toml::Table(parent), doc.get_mut("dependencies")).unwrap();
        let deps = &doc["dependencies"];
        assert_eq!(deps["lib"]["path"].as_str(), Some("/base/native"));
        assert_eq!(deps["lib"]["features"][1].as_str(), Some("extra"));
        assert_eq!(deps["lib"]["features"][0].as_str(), Some("shared"));
        assert_eq!(deps["lib"]["optional"].as_bool(), Some(true));
        assert_eq!(deps["lib"]["default-features"].as_bool(), Some(false));
        assert_eq!(deps["other"]["version"].as_str(), Some("1"));
        assert_eq!(deps["local"]["path"].as_str(), Some("/base/app/own"));
    }
}
