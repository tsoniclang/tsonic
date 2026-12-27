use tsonic_json::units::{part, plainEnd, unit};

fn main() {
    let text = "aé茶😀?";
    assert_eq!(
        [0, 1, 3, 6, 10, 11].map(|i| unit(text, i)),
        [97, 130, 131, 136, 63, 128]
    );
    assert_eq!(part(text, 1, 10).as_str(), "é茶😀");
    assert_eq!(plainEnd("x \x7f茶", 1), 3);
    for end in ['"', '\\', '\n', 'é'] {
        assert_eq!(plainEnd(&format!("ab{end}"), 0), 2);
    }
    for (prefix, expected) in [("a", 1), ("aé", 2), ("aé😀", 4)] {
        let mut offset = 0;
        let mut units = 0;
        while unit(prefix, offset) != 128 {
            let code = unit(prefix, offset);
            offset += match code {
                130 => 2,
                131 => 3,
                136 => 4,
                _ => 1,
            };
            units += if code == 136 { 2 } else { 1 };
        }
        assert_eq!(units, expected);
    }
}
