"""Downloads the public Revit IFC models of README.md into a folder and checks their SHA-256.

  python -I fetch.py <folder>
"""

import hashlib
import sys
import urllib.parse
import urllib.request
from pathlib import Path

COMMIT = "9246c02f479e39f928ce11545f89c9b53023a932"
BASE = f"https://media.githubusercontent.com/media/buildingsmart-community/Community-Sample-Test-Files/{COMMIT}/"
MODELS = {
    "IFC 2.3.0.1 (IFC 2x3)/Duplex Apartment/Duplex_A_20110907.ifc": "b347a2c8aa8fff6db896a4417a9c50c22ac0ccd7c5cfc22b99b8d29336c606ed",
    "IFC 2.3.0.1 (IFC 2x3)/Medical-Dental Clinic/Clinic_Architectural.ifc": "2ac970ce065ecac4e0c9e5f453a257169e90d0067f419b7e33533a64ef837880",
}

folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=True)
for path, sha in MODELS.items():
    target = folder / Path(path).name
    if not target.exists() or hashlib.sha256(target.read_bytes()).hexdigest() != sha:
        urllib.request.urlretrieve(BASE + urllib.parse.quote(path), target)
    actual = hashlib.sha256(target.read_bytes()).hexdigest()
    if actual != sha:
        sys.exit(f"{target}: SHA-256 {actual}, expected {sha}")
    print(target)
