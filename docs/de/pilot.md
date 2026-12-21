# Pilotbüros gesucht: AIA-Anforderungen prüfen, bevor der Auftraggeber prüft

Bimlint ist ein freies, quelloffenes Werkzeug (MIT-Lizenz), das BIM-Modelle gegen die
Informationsanforderungen des Auftraggebers prüft. Die Anforderungen stehen in lesbaren
YAML-Dateien, nach Leistungsphase und Disziplin geordnet; jede Regel nennt ihre Quelle in der AIA
mit Abschnitt und Seite. Geprüft wird lokal: das Modell verlässt Ihren Rechner nicht.

Für die erste Version suchen wir **drei bis fünf Planungsbüros**, die Bimlint an einem echten
Projekt ausprobieren und uns sagen, was fehlt.

**Sofort ansehen, ohne Installation:** [Sandbox im Browser](https://nikola1davydov.github.io/bimlint/)
— IFC-Datei ablegen, Anforderungen wählen, prüfen.

## Wofür

- Die AIA kommt als PDF oder Excel. Wer das Modell koordiniert, übersetzt sie von Hand in Parameter,
  Filter und Prüfregeln — bei jedem Projekt, bei jedem Auftraggeber anders.
- Fehlende oder falsche Merkmale fallen oft erst bei der Übergabe auf, in der Prüfsoftware des
  Auftraggebers.
- Mit Bimlint wird die AIA einmal zu einem Profil. Danach prüft jede Person im Büro das Modell in
  Sekunden selbst, so oft sie will — vor jeder Übergabe.

## Was Sie bekommen

- **Ihr Profil.** Wir übersetzen gemeinsam die prüfbaren Anforderungen Ihrer AIA (oder eines Teils
  davon) in ein Bimlint-Profil. Das Profil gehört Ihnen und bleibt bei Ihnen.
- **Einen Bericht zu Ihrem Modell:** wie viel Prozent der Elemente jede Anforderung erfüllen, welche
  Elemente nicht, mit GUID und Verweis auf die Stelle in der AIA. Als Konsole, JSON, SARIF; die
  Anforderungen auch als IDS 1.0 für Solibri, BIMcollab, usBIM und andere IDS-fähige Prüfwerkzeuge.
- **Meldungen auf Deutsch** (`--lang de`, in der Sandbox immer).
- **Einfluss:** was Sie im Pilot vermissen, kommt zuerst in die nächste Version.
- Kostenlos, ohne Vertrag, ohne Konto, ohne Telemetrie.

## Was wir von Ihnen brauchen

- **Eine Ansprechperson** aus der BIM-Koordination, rund zwei Stunden über drei Wochen.
- **Eine AIA oder einen BAP**, den Sie für den Pilot verwenden dürfen, und ein Modell dazu (IFC2X3,
  IFC4 oder IFC4.3, z. B. aus Revit oder ArchiCAD exportiert).
- **Ehrliche Rückmeldung:** was hat geholfen, was hat gestört, was fehlt.

Ihre Modelle und Projektunterlagen geben Sie nicht weiter. Wir sehen sie nur, wenn Sie sie im
gemeinsamen Termin auf Ihrem Bildschirm zeigen; sie kommen nie in das öffentliche Repository.

## Ablauf

| Wann | Was | Dauer |
| --- | --- | --- |
| Woche 1 | Kennenlernen: Sandbox mit Ihrem Modell, welche AIA-Anforderungen sind prüfbar | 45 min online |
| Woche 1–2 | Profil aus Ihrer AIA: gemeinsam oder mit einem KI-Assistenten Ihrer Wahl (Skill `aia-to-profile`), Sie prüfen das Ergebnis | 45 min online |
| Woche 2–3 | Sie prüfen selbst, so oft Sie wollen: Sandbox oder `npx bimlint check modell.ifc --lang de` | nach Bedarf |
| Woche 3 | Rückblick: gefundene Probleme, Fehlalarme, was fehlt | 30 min online |

Am Ende des Pilots soll stehen: Ihr Büro hat ein echtes Modell geprüft und echte Probleme gefunden,
bevor der Auftraggeber sie fand.

## Was Bimlint nicht ist

- **Kein Ersatz für Solibri oder andere Prüfsoftware.** Bimlint prüft Merkmale, Klassifikationen,
  Zuordnungen und Werte, keine Geometrie und keine Kollisionen.
- **Kein Ersatz für IDS.** Bimlint ist ein lesbarer Weg zu IDS: es exportiert die Anforderungen als
  IDS 1.0 und gleicht seine Ergebnisse mit ifctester ab.
- **Kein neuer Standard, den Sie einführen müssen.** Ein Ordner mit YAML-Dateien neben dem Projekt
  genügt.

## Stand heute

- Version 0.1 auf npm (`npx bimlint`), Spezifikation, JSON-Schemas, Tests.
- IFC2X3, IFC4 und IFC4.3; Kommandozeile und Sandbox im Browser.
- Beispielprofil aus den öffentlichen Arbeitshilfen von *BIM für Bundesbauten* (inoffiziell).
- Revit direkt (ohne IFC-Export) ist in Arbeit, über das Revit-Add-in AnalyseTool.

## Kontakt

Interesse? Schreiben Sie dem Maintainer über das
[GitHub-Profil](https://github.com/Nikola1Davydov) oder eröffnen Sie ein
[Issue](https://github.com/Nikola1Davydov/bimlint/issues) mit dem Titel „Pilot“. Nennen Sie
bitte Büro, Ansprechperson und ein, zwei Sätze zu Ihrem Projekt — keine Projektunterlagen.
