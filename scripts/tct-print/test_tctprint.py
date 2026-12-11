# Behaviour tests for the pure card-face rules. Run: python3 -m unittest scripts/tct-print/test_tctprint.py
import unittest, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from tctprint import cost_parts, split_name, torpedo, has_reload, rules_text, set_codes, drach_issues, lab_delta_e, ship_class, print_set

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

class LabDeltaE(unittest.TestCase):
    # PIL LAB pixels: L 0..255 = 0..100, a and b stored with +128 offset (128 = 0)
    def test_one_step_across_neutral_is_small(self):
        self.assertLess(lab_delta_e((243, 127, 126), (243, 128, 126)), 2)   # off-white #eef2f5 round trip (was 255)
    def test_identical_is_zero(self): self.assertEqual(lab_delta_e((120, 194, 171), (120, 194, 171)), 0)
    def test_lightness_only(self): self.assertAlmostEqual(lab_delta_e((0, 128, 128), (255, 128, 128)), 100)

class ShipClass(unittest.TestCase):
    def test_kitakami_is_a_cruiser_not_a_destroyer(self): self.assertEqual(ship_class('Kitakami', 3), ('Cruiser', None))
    def test_alaska_is_a_cruiser_not_a_battleship(self): self.assertEqual(ship_class('Alaska', 9), ('Cruiser', None))
    def test_known_destroyer(self): self.assertEqual(ship_class('Fletcher', 2), ('Destroyer', None))
    def test_suffix_ignored(self): self.assertEqual(ship_class('Mogami (H)', 5), ('Cruiser', None))
    def test_unknown_ship_falls_back_to_hp_and_says_so(self):
        cls, note = ship_class('Nonesuch', 9)
        self.assertEqual(cls, 'Battleship'); self.assertIn('guessed from HP', note)

class PrintSet(unittest.TestCase):
    def test_zero_copy_ships_are_held_back_and_listed(self):
        ships = [{'name': 'Texas', 'copies': 1}, {'name': 'Arkansas', 'copies': 0}, {'name': 'Iowa', 'copies': 2}]
        keep, held = print_set(ships)
        self.assertEqual([s['name'] for s in keep], ['Texas', 'Iowa']); self.assertEqual([s['name'] for s in held], ['Arkansas'])

if __name__ == '__main__': unittest.main()
