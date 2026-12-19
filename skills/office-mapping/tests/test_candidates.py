"""Tests of scripts/candidates.py on a hand-made report and snapshot. Standard library only:
python3 -I -m unittest discover -s skills/office-mapping/tests"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "candidates.py"

SNAPSHOT = {
    "bimlint": "0.1",
    "model": {"schema": "IFC4", "name": "m"},
    "elements": [
        {
            "id": f"w{i}",
            "class": "IfcWall",
            "properties": {
                "PSet_Revit_Type_Identity Data.Fire Rating": {"value": "F90", "origin": "type"},
                "Office_Wand.Feuerwiderstand": "F90",
                "PSet_Revit_Type_Other.OperationType": "OperationType",
                "Pset_WallCommon.LoadBearing": True,
                "Office_Kopie.FW": "F90",
            },
        }
        for i in range(3)
    ]
    + [{"id": "d1", "class": "IfcDoor", "attributes": {"OverallWidth": 0.9}, "properties": {}}],
}


def diag(rule, element, subject, problem="missing"):
    return {"rule": rule, "severity": "error", "element": {"id": element, "class": "IfcWall"},
            "subject": subject, "problem": problem, "message": "", "fingerprint": "0"}


REPORT = {
    "bimlint": "0.1",
    "summary": {},
    "diagnostics": [diag("p/fire", f"w{i}", "Pset_WallCommon.FireRating") for i in range(3)]
    + [diag("p/op", f"w{i}", "ePset_Tür.Öffnungsart") for i in range(3)]
    + [diag("p/width", "d1", "ePset_Tür.Türöffnungsbreite")]
    + [diag("p/acoustic", "w0", "Pset_WallCommon.AcousticRating")]
    + [diag("p/lb", "w0", "Pset_WallCommon.LoadBearing", "value")]
    + [dict(diag("p/door-fire", "d1", "Pset_DoorCommon.FireRating", "value"), actual="Fire Rating")],
}


class Candidates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        d = Path(tempfile.mkdtemp())
        (d / "r.json").write_text(json.dumps(REPORT), encoding="utf-8")
        (d / "s.json").write_text(json.dumps(SNAPSHOT), encoding="utf-8")
        out = d / "out.json"
        subprocess.run([sys.executable, "-I", str(SCRIPT), str(d / "r.json"), str(d / "s.json"), "--json", str(out)],
                       check=True, capture_output=True)
        cls.odd = subprocess.run([sys.executable, "-I", str(SCRIPT), str(d / "r.json")], capture_output=True)
        data = json.loads(out.read_text(encoding="utf-8"))
        cls.result = {r["property"]: r for r in data["missing"]}
        cls.present = {p["property"]: p["problems"] for p in data["presentButFailing"]}

    def names(self, prop):
        return [c["name"] for c in self.result[prop]["candidates"]]

    def test_synonyms_in_both_languages_are_found(self):
        self.assertEqual(set(self.names("Pset_WallCommon.FireRating")),
                         {"PSet_Revit_Type_Identity Data.Fire Rating", "Office_Wand.Feuerwiderstand", "Office_Kopie.FW"})

    def test_coverage_and_origin(self):
        c = next(c for c in self.result["Pset_WallCommon.FireRating"]["candidates"] if c["name"].startswith("PSet_Revit"))
        self.assertEqual((c["filled"], c["coverage"], c["origin"]), (3, 1.0, {"type": 3}))
        self.assertEqual(c["perModel"], {"m": {"missingOn": 3, "filled": 3}})

    def test_a_copy_of_a_better_candidate_is_marked(self):
        cands = self.result["Pset_WallCommon.FireRating"]["candidates"]
        copy = next(c for c in cands if c["name"] == "Office_Kopie.FW")
        self.assertIn(copy["copyOf"], {"Office_Wand.Feuerwiderstand", "PSet_Revit_Type_Identity Data.Fire Rating"})

    def test_placeholders_under_the_canonical_name_are_listed_apart(self):
        self.assertEqual(self.present["Pset_DoorCommon.FireRating"], {"placeholder": {'"Fire Rating"': 1}})

    def test_placeholders_do_not_count_as_values(self):
        c = self.result["ePset_Tür.Öffnungsart"]["candidates"][0]
        self.assertEqual((c["name"], c["filled"], c["placeholders"]), ("PSet_Revit_Type_Other.OperationType", 0, 3))

    def test_attributes_are_offered_under_their_at_name(self):
        self.assertIn("@OverallWidth", self.names("ePset_Tür.Türöffnungsbreite"))

    def test_nothing_resembling_gives_no_candidate(self):
        self.assertEqual(self.names("Pset_WallCommon.AcousticRating"), [])

    def test_files_come_in_pairs(self):
        self.assertEqual(self.odd.returncode, 2)

    def test_only_missing_diagnostics_are_searched(self):
        self.assertNotIn("Pset_WallCommon.LoadBearing", self.result)


if __name__ == "__main__":
    unittest.main()
