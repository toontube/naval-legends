# Behaviour tests for the pure card-face rules. Run: python3 -m unittest scripts/tct-print/test_tctprint.py
import unittest, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from tctprint import cost_parts, split_name, torpedo, has_reload, rules_text, set_codes, drach_issues

class Cost(unittest.TestCase):
    def test_whole(self): self.assertEqual(cost_parts(9), ('9', ''))
    def test_quarters(self):
        self.assertEqual(cost_parts(7.25), ('7', '¼')); self.assertEqual(cost_parts(9.5), ('9', '½')); self.assertEqual(cost_parts(2.75), ('2', '¾'))
    def test_other_fraction_rejected(self):
        with self.assertRaises(ValueError): cost_parts(4.1)

class Name(unittest.TestCase):
    def test_suffix(self): self.assertEqual(split_name('Mogami (H)'), ('Mogami', '(H)'))
    def test_plain(self): self.assertEqual(split_name('North Carolina'), ('North Carolina', ''))

class Torpedo(unittest.TestCase):
    def test_split(self): self.assertEqual(torpedo('4P, 4C, 4S'), (12, '4P · 4C · 4S'))
    def test_kitakami(self): self.assertEqual(torpedo('20P, 20S'), (40, '20P · 20S'))
    def test_centre_only(self): self.assertEqual(torpedo('6C'), (6, '6C'))
    def test_none(self): self.assertIsNone(torpedo('  '))

class Abilities(unittest.TestCase):
    def test_reload_only_is_icon_not_text(self):
        self.assertTrue(has_reload('Can Reload Torps')); self.assertIsNone(rules_text('Can Reload Torps'))
    def test_named_ability(self):
        self.assertEqual(rules_text('Type 93 Torpedo - These torpedoes travel 2 range bands before stopping'),
                         ('Type 93 Torpedo', 'These torpedoes travel 2 range bands before stopping'))
    def test_reload_kept_in_longer_text(self):
        n, b = rules_text('Born Survivor - The first time this ship is destroyed, it is reduced to 1 health. Can Reload 4 Torps PER SIDE')
        self.assertEqual(n, 'Born Survivor'); self.assertIn('Reload 4 Torps', b)
    def test_no_ability(self): self.assertIsNone(rules_text(''))

class Codes(unittest.TestCase):
    def test_numbered_in_sheet_order(self):
        ships = [{'navy': 'usn'}, {'navy': 'usn'}, {'navy': 'ijn'}]
        self.assertEqual(set_codes(ships), ['USN-01/02', 'USN-02/02', 'IJN-01/01'])

class Issues(unittest.TestCase):
    def ship(self, name, **extra): return {'navy': 'ijn', 'name': name, 'extra': extra}
    def test_duplicate_name(self):
        out = drach_issues([self.ship('Takao'), self.ship('Takao')])
        self.assertEqual(sum('appears 2 times' in i for _, i in out), 2)
    def test_missing_inch_mark(self):
        out = drach_issues([self.ship('Colorado', **{'Main Battery #2': '8 * 16 (VH)'})])
        self.assertTrue(any('inch mark' in i for _, i in out))
    def test_range_without_guns(self):
        out = drach_issues([self.ship('Agano', **{'Secondary Battery': 'S'})])
        self.assertTrue(any('no gun count' in i for _, i in out))
    def test_known_name_typo(self):
        self.assertTrue(any('Hatsuharu' in i for _, i in drach_issues([self.ship('Hatsuhara')])))
    def test_clean_ship_has_no_issue(self):
        self.assertEqual(drach_issues([self.ship('Yamato', **{'Main Battery': 'U', 'Main Battery #2': '9 * 18.1" (UH)'})]), [])

if __name__ == '__main__': unittest.main()
