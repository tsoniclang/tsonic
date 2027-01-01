#![forbid(unsafe_code)]

use crate::{Failure, fault, list, needle::Needle};

pub fn split(text: &str, separator: impl Needle) -> Result<Vec<String>, Failure> {
    if separator.byte_len() == 0 { return Err(fault::emptyseparator()); }
    let mut parts = Vec::new();
    let mut first = 0;
    for (at, matched) in separator.occurrences(text) {
        list::add(&mut parts, text[first..at].to_owned());
        first = at + matched.len();
    }
    list::add(&mut parts, text[first..].to_owned());
    Ok(parts)
}

pub use crate::text::separated as join;

pub fn replace_all(text: &str, needle: impl Needle, replacement: &str) -> Result<String, Failure> {
    if needle.byte_len() == 0 { return Err(fault::emptyseparator()); }
    let mut result = String::new();
    let mut first = 0;
    for (index, matched) in needle.occurrences(text) {
        result.push_str(&text[first..index]);
        result.push_str(replacement);
        first = index + matched.len();
    }
    result.push_str(&text[first..]);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edges_and_literal_replacement() {
        let comma = String::from(",");
        let value = String::from(",a,,");
        let parts = split(&value, comma.as_str()).unwrap();
        assert_eq!(parts.len(), 4);
        assert_eq!(join(&parts, comma.as_str()), value);
        assert_eq!(join(&[] as &[String], comma.as_str()).as_str(), "");
        let mut single = join(&parts[1..2], comma.as_str());
        single.push('!');
        assert_eq!(parts[1].as_str(), "a");
        assert_eq!(join(&parts, "π").as_str(), "πaππ");
        let result = replace_all(&value, comma.as_str(), "$,").unwrap();
        assert_eq!(result.as_str(), "$,a$,$,");
        assert!(split(&value, "").is_err());
    }
}
