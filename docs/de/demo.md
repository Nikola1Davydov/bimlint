# Demo: Bimlint in 15 Minuten

Ein Ablauf für das erste Gespräch mit einem Planungsbüro. Er braucht nur einen Browser; am
stärksten wirkt er, wenn das Büro im Termin **sein eigenes Modell** in die Sandbox legt — es wird
dabei nicht hochgeladen.

Vorbereitung:

- Sandbox öffnen: <https://nikola1davydov.github.io/bimlint/>
- Beispielmodell bereithalten, falls kein eigenes zur Hand ist:
  [`examples/ifc/model.ifc`](https://github.com/Nikola1Davydov/bimlint/raw/main/examples/ifc/model.ifc)
  (10 Elemente) oder ein größeres öffentliches Modell.
- Für Teil 4 ein Terminal mit Node.js 22 oder neuer.

## 1. Das Problem (2 min)

> „Wie kommt die AIA heute in Ihr Modell? Und wann erfahren Sie, dass etwas fehlt?“

Meist: PDF oder Excel lesen, Parameter und Filter von Hand anlegen, bei jedem Auftraggeber neu;
Fehler fallen bei der Übergabe auf. Zuhören, nicht verkaufen — die Antworten zeigen, welche
Anforderungen das Büro zuerst geprüft haben will.

## 2. Anforderungen und Prüfung ohne Installation (5 min)

1. Oben „BIM für Bundesbauten (Beispiel)“ wählen, Leistungsphase und Disziplin einstellen. Kurz sagen: ein
   inoffizielles Beispiel aus öffentlichen Arbeitshilfen; im Pilot entsteht das Profil aus der AIA des Büros.
2. **Was das Modell enthalten muss** zeigen: je Bauteil, welcher Parameter wofür gebraucht wird, mit Quelle.
   Rechts **Revit-Parameter** und **Excel** herunterladen und öffnen.
3. Unter **Modell prüfen** die IFC-Datei ablegen, **Prüfen**. Darauf hinweisen: *die Datei bleibt im Browser*,
   die Prüfung läuft auf diesem Rechner.
4. Das Ergebnis lesen, von oben nach unten:
   - Zahlen: Fehler, Warnungen, Elemente ohne Befund.
   - **Regeln:** Prozent der Elemente, die jede Anforderung erfüllen. Eine rote Zeile anklicken.
   - **Befunde:** Element mit GUID und Name, Meldung auf Deutsch, **Quelle** mit Abschnitt und
     Seite der Arbeitshilfe — der Link öffnet das Dokument.
5. Phase auf LPH1 stellen, erneut prüfen: Regeln, die erst ab LPH2 gelten, werden übersprungen.

Bei einem Revit-Modell mit IFC2X3-Export erscheint oben eine Warnung, dass das Profil für IFC4
geschrieben ist — ein guter Anlass zu zeigen, dass Bimlint sagt, was es *nicht* sicher weiß.

## 3. Wie eine Anforderung aussieht (3 min)

Eine Regel aus dem Profil zeigen (gekürzt)
([`doors.requirements.yaml`](https://github.com/Nikola1Davydov/bimlint/blob/main/examples/bundesbau/profile/doors.requirements.yaml)):

```yaml
- id: door-fire-rating
  title: Türen haben eine Feuerwiderstandsklasse F30, F60 oder F90
  source: { document: Arbeitshilfe Modellprüfung, edition: Juni 2023, section: "4.2", page: 25 }
  when: { discipline: ARC }
  for:
    class: IfcDoor
  require:
    Pset_DoorCommon.FireRating: [F30, F60, F90]   # einer dieser Werte
```

Punkte: lesbar ohne Programmierkenntnisse; jede Regel hat eine Quelle; Phase und Disziplin
entscheiden, was gilt; das Büro kann Schweregrade anpassen und begründete Ausnahmen eintragen,
ohne das Profil des Auftraggebers zu ändern.

## 4. Im Alltag (3 min)

```bash
npx bimlint init                                  # bimlint.yaml neben dem Projekt
npx bimlint check modell.ifc --lang de            # Bericht in der Konsole
npx bimlint check modell.ifc --lang de -o bericht.json --sarif bericht.sarif
npx bimlint export --lang de                      # Anforderungen als Excel, IDS und Revit-Parameter
```

- In der Sandbox: die **IDS** herunterladen und in Solibri, BIMcollab oder usBIM öffnen.
- Mit einem KI-Assistenten (Claude, ChatGPT, Copilot, Cursor, Gemini …): `npx bimlint skills`
  — ein Skill übersetzt eine AIA in ein Profil, einer erklärt einen Bericht.

## 5. Der Pilot (2 min)

[Pilotangebot](pilot.md) kurz durchgehen: drei Wochen, rund zwei Stunden, kostenlos; das Büro
behält Profil und Unterlagen. Nächsten Termin vereinbaren und darum bitten, die AIA des
Pilotprojekts bereitzulegen.

## Häufige Fragen

**Ersetzt das Solibri?** Nein. Bimlint prüft Merkmale, Klassifikationen, Zuordnungen und Werte —
früh und oft, im Büro. Geometrie, Kollisionen und Regelsätze der Prüfsoftware bleiben dort; die
Anforderungen gehen als IDS hinüber.

**Warum nicht gleich IDS?** IDS ist XML für Programme. Bimlint-Profile sind für Menschen lesbar,
kennen Leistungsphasen, Disziplinen, Ausnahmen und büroeigene Parameternamen — und werden zu IDS
exportiert.

**Wo bleiben unsere Daten?** Auf Ihrem Rechner. Die Sandbox lädt nichts hoch, die Kommandozeile
sendet nichts; es gibt keine Telemetrie. Profile sind reine Daten, kein ausführbarer Code.

**Was kostet es?** Nichts. MIT-Lizenz, Quellcode auf GitHub.

**Revit ohne IFC-Export?** In Arbeit, über das Add-in AnalyseTool. Bis dahin: IFC-Export.

**Wer pflegt die Profile?** Das Büro sein eigenes; Profile öffentlicher Auftraggeber können geteilt
werden. Ein Profil beschreibt Anforderungen und verweist auf Abschnitte, es kopiert keinen Text
der AIA.

**Was, wenn unser Export die Merkmale anders nennt?** Ein Mapping ordnet büroeigene Namen den
Merkmalen des Profils zu (`revit.mapping.yaml`); der Skill `office-mapping` schlägt es aus einem
Bericht vor.
