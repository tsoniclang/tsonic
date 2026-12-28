#![forbid(unsafe_code)]

// Stable Rust accepts char and &str in str methods but does not expose
// their Pattern bound. Keep the two implementations local to the runtime.
use crate::Text;

pub trait Needle: Copy {
    fn byte_len(self) -> usize;
    fn occurs_in(self, text: &str) -> bool;
    fn prefix_of(self, text: &str) -> bool;
    fn suffix_of(self, text: &str) -> bool;
    fn first_in(text: &str, needle: Self) -> Option<usize>;
    fn last_in(self, text: &str) -> Option<usize>;
    fn parts(self, text: &str) -> impl Iterator<Item = &str>;
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)>;
}

impl Needle for char {
    #[inline]
    fn byte_len(self) -> usize { self.len_utf8() }
    #[inline]
    fn occurs_in(self, text: &str) -> bool { text.contains(self) }
    #[inline]
    fn prefix_of(self, text: &str) -> bool { text.starts_with(self) }
    #[inline]
    fn suffix_of(self, text: &str) -> bool { text.ends_with(self) }
    #[inline]
    fn first_in(text: &str, needle: Self) -> Option<usize> { text.find(needle) }
    #[inline]
    fn last_in(self, text: &str) -> Option<usize> { text.rfind(self) }
    #[inline]
    fn parts(self, text: &str) -> impl Iterator<Item = &str> { text.split(self) }
    #[inline]
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)> { text.match_indices(self) }
}

impl Needle for &Text {
    #[inline]
    fn byte_len(self) -> usize { self.len() }
    #[inline]
    fn occurs_in(self, text: &str) -> bool { text.contains(self.as_str()) }
    #[inline]
    fn prefix_of(self, text: &str) -> bool { text.starts_with(self.as_str()) }
    #[inline]
    fn suffix_of(self, text: &str) -> bool { text.ends_with(self.as_str()) }
    #[inline]
    fn first_in(text: &str, needle: Self) -> Option<usize> {
        if let [byte] = needle.as_bytes() { text.find(char::from(*byte)) }
        else { text.find(needle.as_str()) }
    }
    #[inline]
    fn last_in(self, text: &str) -> Option<usize> {
        if let [byte] = self.as_bytes() { text.rfind(char::from(*byte)) }
        else { text.rfind(self.as_str()) }
    }
    #[inline]
    fn parts(self, text: &str) -> impl Iterator<Item = &str> { text.split(self.as_str()) }
    #[inline]
    fn occurrences(self, text: &str) -> impl Iterator<Item = (usize, &str)> { text.match_indices(self.as_str()) }
}

#[cfg(test)]
mod tests {
    use crate::{Text, position::*, split::*, words::*};

    #[test]
    fn scalar_and_text_agree_at_all_utf8_widths() {
        let text = Text::from("😀,é字😀,😀");
        let by = Text::literal("$");
        for scalar in ['😀', ',', 'é', '字', 'x', '\0'] {
            let word = Text::from(&*scalar.encode_utf8(&mut [0; 4]));
            assert_eq!(contains(&text, scalar), contains(&text, &word));
            assert_eq!(starts_with(&text, scalar), starts_with(&text, &word));
            assert_eq!(ends_with(&text, scalar), ends_with(&text, &word));
            assert_eq!(find(&text, scalar), text.find(scalar).map(|n| position(&text, n)));
            assert_eq!(find(&text, scalar), find(&text, &word));
            assert_eq!(find_last(&text, scalar), find_last(&text, &word));
            let from = next(&start(&text)).unwrap();
            assert_eq!(find_from(&text, scalar, &from, "p").unwrap(), find_from(&text, &word, &from, "p").unwrap());
            if let Some(pos) = find(&text, scalar) {
                assert_eq!(after(&pos, scalar), next(&pos));
            }
            assert_eq!(split(&text, scalar, "s").unwrap(), split(&text, &word, "s").unwrap());
            assert_eq!(replace_all(&text, scalar, &by, "r").unwrap(), replace_all(&text, &word, &by, "r").unwrap());
        }
        let foreign = end(&by);
        assert_eq!(find_from(&text, 'x', &foreign, "here").unwrap_err().place(), "here");
    }
}
