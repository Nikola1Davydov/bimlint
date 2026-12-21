# Bimlint – Schnellstart

Bimlint prüft BIM-Modelle gegen die Informationsanforderungen des Auftraggebers (AIA). Die
Anforderungen stehen in lesbaren YAML-Dateien; geprüft wird offline, das Modell verlässt den Rechner nicht.

## Ohne Installation

In der [Sandbox](https://nikola1davydov.github.io/bimlint/) eine IFC-Datei ablegen, Anforderungen wählen, prüfen. Die Prüfung läuft im
Browser; das Modell wird nicht hochgeladen.

## Voraussetzung

[Node.js](https://nodejs.org) 22 oder neuer.

## In zwei Schritten

```bash
npx bimlint init                 # legt bimlint.yaml mit typischen Anforderungen an
npx bimlint check modell.ifc --lang de   # prüft ein IFC-Modell (IFC2X3, IFC4, IFC4.3), Meldungen auf Deutsch
```

Ausgabe (gekürzt):

```text
Geprüft gegen die Projektanforderungen (Leistungsphase LPH3, Disziplin ARC)
178 von 178 geprüften Elementen erfüllen alle Anforderungen (100 %).

  ✓ 100 % Building elements are on a storey  [157 von 157]
  ✓ 100 % Walls say whether they are load-bearing  [57 von 57]
  …
```

`bimlint.yaml` beginnt mit einem Verweis auf das JSON-Schema: VS Code mit der YAML-Erweiterung
von Red Hat ergänzt und prüft die Datei beim Schreiben.

Exit-Code 0: keine Fehler, 1: mindestens ein Fehler, 2: Konfigurations- oder Aufruffehler.

## Die Konfiguration anpassen

`bimlint.yaml` enthält:

- `context`: Leistungsphase (`LPH1` bis `LPH9`) und Fachdisziplin (`ARC`, `TRW`, `HLS`, …). Anforderungen
  mit `when` gelten nur in bestimmten Phasen oder Disziplinen.
- `requirements`: eigene Anforderungen des Projekts. Eine Anforderung sagt, für welche Elemente sie
  gilt (`for`) und was sie verlangt (`require`):

  ```yaml
  - id: wall-fire-rating
    title: Tragende Wände haben eine Feuerwiderstandsklasse
    for:
      class: IfcWall
      where: { Pset_WallCommon.LoadBearing: true }
    require:
      Pset_WallCommon.FireRating: { pattern: "(F|REI)[0-9]{2,3}" }
  ```

- `extends`: Profile mit den Anforderungen eines Auftraggebers, als Pfad zu einem Profilordner
  (z. B. das [Bundesbau-Beispiel](../../examples/bundesbau)). Profile über eine Registry-Kennung
  (`@de/…`) kommen später.
- `rules`: Schweregrad je Regel (`error`, `warning`, `info`, `off`), z. B. wenn mit dem Auftraggeber
  eine Abweichung vereinbart ist.

Die vollständige Beschreibung steht in der [Spezifikation](../../spec/v0.1/README.md) (Englisch).

## Weitere Befehle

| Befehl | Zweck |
| --- | --- |
| `bimlint check modell.ifc --lang de --html bericht.html` | Bericht als HTML-Seite zum Weitergeben oder als PDF drucken |
| `bimlint check modell.ifc --sarif bericht.sarif` | Bericht im SARIF-Format für GitHub Code Scanning und Editoren |
| `bimlint check modell.ifc -f json -o bericht.json` | Bericht als JSON |
| `bimlint mapping --from-revit-export psets.txt --shared-parameters shared.txt` | Mapping aus den benutzerdefinierten Eigenschaftssätzen des Revit-IFC-Exports |
| `bimlint ids -o anforderungen.ids` | Anforderungen als IDS 1.0 für andere Prüfwerkzeuge |
| `bimlint snapshot modell.ifc` | zeigt, was Bimlint im Modell sieht |
| `bimlint check modell.ifc --write-baseline bimlint.baseline.json` | bestehende Probleme als Ausgangsstand festhalten |

## Was ein Bericht aussagt

Bimlint prüft die alphanumerischen Informationen des Modells (Klassen, Attribute, Eigenschaften,
Klassifikationen, räumliche Zuordnung), keine Geometrie. „0 Fehler“ heißt: die geprüften Anforderungen
sind erfüllt, nicht, dass das Modell vollständig ist. Details: Spezifikation, Abschnitt 9.4.

## Testmodelle

Öffentliche IFC-Modelle zum Ausprobieren (von wenigen KB bis 376 MB, darunter deutsche Modelle des KIT) und wie groß ein Modell sein darf (1 GB: etwa 80 s und 8 GB Arbeitsspeicher): [Testmodelle](../test-models.md) (Englisch).

## Pilotbüros

Für die erste Version suchen wir Planungsbüros, die Bimlint an einem echten Projekt ausprobieren:
[Pilotangebot](pilot.md). Ablauf einer Vorführung: [Demo in 15 Minuten](demo.md).
