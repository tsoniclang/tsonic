#![forbid(unsafe_code)]

// Stable Rust accepts char and &str in str methods but does not expose
// their Pattern bound. Keep the two implementations local to the runtime.

pub trait Needle: Copy {
    fn byte_len(self) -> usize;
    fn prefix_of(self, text: &str) -> bool;
    fn first_in(text: &str, needle: Self) -> Option<usize>;
    fn last_in(self, text: &str) -> Option<usize>;
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)>;
}

impl Needle for char {
    #[inline]
    fn byte_len(self) -> usize { self.len_utf8() }
    #[inline]
    fn prefix_of(self, text: &str) -> bool { text.starts_with(self) }
    #[inline]
    fn first_in(text: &str, needle: Self) -> Option<usize> { text.find(needle) }
    #[inline]
    fn last_in(self, text: &str) -> Option<usize> { text.rfind(self) }
    #[inline]
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)> { text.match_indices(self) }
}

impl Needle for &str {
    #[inline]
    fn byte_len(self) -> usize { self.len() }
    #[inline]
    fn prefix_of(self, text: &str) -> bool { text.starts_with(self) }
    #[inline]
    fn first_in(text: &str, needle: Self) -> Option<usize> {
        if let [byte] = needle.as_bytes() { text.find(char::from(*byte)) }
        else { text.find(needle) }
    }
    #[inline]
    fn last_in(self, text: &str) -> Option<usize> {
        if let [byte] = self.as_bytes() { text.rfind(char::from(*byte)) }
        else { text.rfind(self) }
    }
    #[inline]
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)> { text.match_indices(self) }
}

#[cfg(test)]
mod tests {
    use crate::{position::*, split::*};

    #[test]
    fn scalar_and_text_agree_at_all_utf8_widths() {
        let text = String::from("😀,é字😀,😀");
        let by = String::from("$");
        for scalar in ['😀', ',', 'é', '字', 'x', '\0'] {
            let word = scalar.to_string();
            assert_eq!(text.contains(scalar), text.contains(word.as_str()));
            assert_eq!(text.starts_with(scalar), text.starts_with(word.as_str()));
            assert_eq!(text.ends_with(scalar), text.ends_with(word.as_str()));
            assert_eq!(find(&text, scalar), text.find(scalar).map(|n| position(&text, n)));
            assert_eq!(find(&text, scalar), find(&text, word.as_str()));
            assert_eq!(find_last(&text, scalar), find_last(&text, word.as_str()));
            let from = next(&text, start(&text)).unwrap().unwrap();
            assert_eq!(find_from(&text, scalar, from).unwrap(), find_from(&text, word.as_str(), from).unwrap());
            if let Some(pos) = find(&text, scalar) {
                assert_eq!(after(&text, pos, scalar).unwrap(), next(&text, pos).unwrap());
            }
            assert_eq!(split(&text, scalar).unwrap(), split(&text, word.as_str()).unwrap());
            assert_eq!(replace_all(&text, scalar, &by).unwrap(), replace_all(&text, word.as_str(), &by).unwrap());
        }
        let foreign = end(&by);
        assert_eq!(find_from(&text, 'x', foreign).unwrap_err().message(), "The position is not at the start of a character of this text");
    }
}
