# Bimlint – Schnellstart

Sie schreiben **einmal** auf, was ein Modell enthalten muss. Daraus macht Bimlint die Dateien, die
alle anderen brauchen, und prüft damit das fertige IFC-Modell.

```text
                       ┌─> anforderungen.xlsx            zum Lesen und Abstimmen
bimlint.yaml ─ export ─┼─> anforderungen.ids             für andere Prüfwerkzeuge
(Anforderungen)        └─> revit-shared-parameters.txt   Parameter für Revit
      │                              │
      │                    in Revit ausfüllen, als IFC exportieren
      │                              │
      └────────── check <── modell.ifc ──> bericht.html  was noch fehlt
```

Bimlint hat kein eigenes Fenster: Es läuft im Terminal, `npx` lädt es beim ersten Aufruf. Geprüft wird auf
Ihrem Rechner, das Modell wird nicht hochgeladen.

**Ohne Installation** geht dasselbe in der [Sandbox](https://nikola1davydov.github.io/bimlint/): Anforderungen auswählen,
eigene Parameter ergänzen, Revit-Parameter, Excel und IDS herunterladen, bei Bedarf ein IFC-Modell prüfen. Die dort
gespeicherte `bimlint.yaml` funktioniert auch hier.

Voraussetzung: [Node.js](https://nodejs.org) 22 oder neuer.

## 1. Anforderungen anlegen

In einem leeren Ordner ein Terminal öffnen (Windows: Rechtsklick, „In Terminal öffnen“):

```bash
npx bimlint init --lang de
```

Es entsteht `bimlint.yaml` mit sechs Beispiel-Anforderungen. Das ist ein Ausgangspunkt: Öffnen Sie die Datei in einem
Texteditor und passen Sie sie an die AIA des Projekts an. Eine Anforderung liest sich so:

```yaml
  - id: door-fire-rating
    title: Türen haben eine Feuerwiderstandsklasse
    for:
      class: IfcDoor                                       # für welche Elemente
    require:
      Pset_DoorCommon.FireRating: { dataType: IfcLabel }   # was sie haben müssen
```

Nach jeder Änderung prüfen, ob die Datei stimmt; Fehler werden mit Zeile gemeldet:

```bash
npx bimlint validate
```

(PowerShell verweigert das Ausführen von Skripten? Dann `npx.cmd` statt `npx` schreiben.)

## 2. Excel, IDS und Revit-Parameter erzeugen

```bash
npx bimlint export --lang de
```

Im Ordner `bimlint-export` liegen dann:

| Datei | Wofür |
| --- | --- |
| `anforderungen.xlsx` | alle Anforderungen als Tabelle, dazu ein Blatt mit den Revit-Parametern und ihren IFC-Klassen |
| `anforderungen.ids` | dieselben Anforderungen als IDS 1.0, für Prüfwerkzeuge, die IDS lesen |
| `revit-shared-parameters.txt` | gemeinsam genutzte Parameter (Shared Parameters) für Revit |
| `revit-property-sets.txt` | nur bei eigenen Eigenschaftensätzen (nicht `Pset_…`): Definition für den IFC-Export aus Revit |

Geändert wird immer `bimlint.yaml`, danach `export` erneut ausführen. Änderungen in der Excel-Datei fließen nicht zurück.

## 3. In Revit verwenden

1. **Verwalten → Gemeinsam genutzte Parameter → Durchsuchen:** `revit-shared-parameters.txt` wählen.
2. **Verwalten → Projektparameter → Neu → Gemeinsam genutzter Parameter:** Parameter wählen, Typ oder Exemplar festlegen und
   die Kategorien ankreuzen (welche, steht im Blatt „Revit-Parameter“).
3. Werte ausfüllen.
4. Als IFC exportieren, mit den allgemeinen IFC-Eigenschaftensätzen. Gibt es `revit-property-sets.txt`, diese Datei in den Einstellungen des
   IFC-Exports unter den Eigenschaftensätzen als benutzerdefinierte Eigenschaftensätze angeben.

Die Parameter heißen wie in IFC (`Pset_DoorCommon.FireRating`): Unter diesem Namen sucht sie der IFC-Export von Revit.
Hat Ihr Büro schon eigene Parameter, siehe [Mapping](#weitere-befehle).

## 4. Modell prüfen

Die IFC-Datei in denselben Ordner legen:

```bash
npx bimlint check modell.ifc --lang de --html bericht.html
```

`bericht.html` im Browser öffnen: Der Bericht zeigt je Anforderung, wie viele Elemente sie erfüllen und was bei welchem Element fehlt.
In Revit korrigieren, neu exportieren, wieder prüfen.

## Die Konfiguration anpassen

VS Code mit der YAML-Erweiterung von Red Hat ergänzt und prüft `bimlint.yaml` beim Schreiben. Die Datei enthält:

- `context`: Leistungsphase (`LPH1` bis `LPH9`) und Fachdisziplin (`ARC`, `TRW`, `HLS`, …), mit denen geprüft
  wird, wenn nichts anderes angegeben ist; für ein anderes Modell: `check modell.ifc --phase LPH5 --discipline HLS`.
  Eine Datei enthält die Anforderungen aller Phasen und Disziplinen. Mit `when` gilt eine Anforderung nur in
  bestimmten, zum Beispiel `when: { phase: { from: LPH5 }, discipline: ARC }`. Exporte enthalten immer alle,
  außer `--phase` oder `--discipline` schränken sie ein.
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

## Mit einem KI-Agenten arbeiten

Die Anforderungen muss niemand von Hand schreiben. Gemeinsamer Punkt ist immer die Datei `bimlint.yaml`: Der Agent ändert sie und
prüft sie mit `validate`, Sie sehen die Änderung und entscheiden.

| Womit | So geht es |
| --- | --- |
| Agent mit Dateizugriff (Claude Code, Codex, Cursor, Gemini CLI, …) | Im Projektordner starten. `init` hat dort `AGENTS.md` angelegt, daraus kennt der Agent Format und Regeln. In einem älteren Projekt: `npx bimlint agents` |
| KI-App mit MCP, ohne Dateizugriff | `npx bimlint mcp` als MCP-Server eintragen (unten) |
| Normaler Chat | `npx bimlint skills show edit-requirements -o anleitung.md`, die Anleitung und `bimlint.yaml` in den Chat geben, die Antwort in die Datei übernehmen und `npx bimlint validate` ausführen |

Aufträge in normaler Sprache genügen:

- „Türen brauchen ab LPH 3 eine lichte Breite von mindestens 90 cm.“
- „Beim Feuerwiderstand der Türen nur T30, T90 und RS erlauben.“
- „Welche Anforderungen an Räume haben wir, und was fehlt gegenüber dieser AIA?“
- „Prüfe modell.ifc und erkläre die Fehler.“

Fehlende Werte soll der Agent erfragen, nicht erfinden. Das steht in `AGENTS.md`; kontrollieren Sie es trotzdem.

MCP-Eintrag in der Konfiguration der App:

```json
{ "mcpServers": { "bimlint": { "command": "npx", "args": ["-y", "bimlint", "mcp", "-c", "C:/Projekte/Campus/bimlint.yaml", "--lang", "de"] } } }
```

**Datenschutz:** Bimlint selbst sendet nichts. Was der Agent liest, geht aber an den Anbieter der KI: die Anforderungen und, wenn er ein
Modell prüft, auch die Namen und Werte im Bericht. Klären Sie vorher, ob das im Projekt erlaubt ist.

## Weitere Befehle

| Befehl | Zweck |
| --- | --- |
| `bimlint check modell.ifc --lang de --html bericht.html` | Bericht als HTML-Seite zum Weitergeben oder als PDF drucken |
| `bimlint check modell.ifc --sarif bericht.sarif` | Bericht im SARIF-Format für GitHub Code Scanning und Editoren |
| `bimlint check modell.ifc -f json -o bericht.json` | Bericht als JSON |
| `bimlint mapping --from-revit-export psets.txt --shared-parameters shared.txt` | Mapping aus den benutzerdefinierten Eigenschaftssätzen des Revit-IFC-Exports |
| `bimlint validate -f json` | prüft `bimlint.yaml` selbst, Ergebnis für Werkzeuge |
| `bimlint agents` | legt `AGENTS.md` und `CLAUDE.md` an oder aktualisiert sie |
| `bimlint export --lang de` | Excel, IDS und Revit-Parameter (oben, Schritt 2) |
| `bimlint ids -o anforderungen.ids` | nur die IDS |
| `bimlint snapshot modell.ifc` | zeigt, was Bimlint im Modell sieht |
| `bimlint check modell.ifc --write-baseline bimlint.baseline.json` | bestehende Probleme als Ausgangsstand festhalten |

Exit-Code 0: keine Fehler, 1: mindestens ein Fehler, 2: Konfigurations- oder Aufruffehler.

## Was ein Bericht aussagt

Bimlint prüft die alphanumerischen Informationen des Modells (Klassen, Attribute, Eigenschaften,
Klassifikationen, räumliche Zuordnung), keine Geometrie. „0 Fehler“ heißt: die geprüften Anforderungen
sind erfüllt, nicht, dass das Modell vollständig ist. Details: Spezifikation, Abschnitt 9.4.

## Testmodelle

Öffentliche IFC-Modelle zum Ausprobieren (von wenigen KB bis 376 MB, darunter deutsche Modelle des KIT) und wie groß ein Modell sein darf (1 GB: etwa 80 s und 8 GB Arbeitsspeicher): [Testmodelle](../test-models.md) (Englisch).

## Pilotbüros

Für die erste Version suchen wir Planungsbüros, die Bimlint an einem echten Projekt ausprobieren:
[Pilotangebot](pilot.md). Ablauf einer Vorführung: [Demo in 15 Minuten](demo.md).
