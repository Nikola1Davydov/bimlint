<!-- A fictional AIA excerpt for testing the skill. Invented for this repository: no client, project
     or document of that name exists. It contains deliberate gaps and contradictions. -->

# AIA Musterschule Nordheim (fiktiv) — Auszug Kapitel 6 „Modellinhalte“

Stand: 2025-02, Version 1.1. Lieferformat: IFC4. Fachmodelle: Architektur (ARC), Tragwerk (TRW).

## 6.1 Allgemeines

6.1.1 Das Modell ist georeferenziert; der Projektbasispunkt liegt im Gauß-Krüger-System.

6.1.2 Alle Bauteile sind dem jeweiligen Geschoss zuzuordnen.

6.1.3 Jedes Bauteil soll nach DIN 276 bis zur 3. Ebene klassifiziert werden.

6.1.4 Proxy-Elemente sind nicht zulässig.

6.1.5 Doppelte Bauteile und Kollisionen sind vor der Übergabe zu bereinigen.

6.1.6 Dateinamen folgen dem Schema PRJ_FM_GS_Index.ifc.

## 6.2 Wände

6.2.1 Bei allen Wänden ist anzugeben, ob sie tragend und ob sie Außenbauteile sind.

6.2.2 Tragende Wände erhalten ab LPH 3 eine Feuerwiderstandsklasse (F30, F60 oder F90).

6.2.3 Außenwände haben ab LPH 3 einen U-Wert gemäß GEG.

## 6.3 Türen

6.3.1 Türen haben eine Typbezeichnung.

6.3.2 Türen in Fluchtwegen haben eine lichte Durchgangsbreite von mindestens 1,00 m.

6.3.3 Der Türanschlag ist im Merkmal „Anschlagrichtung“ mit „DIN-Links“ oder „DIN-Rechts“ anzugeben.

## 6.4 Räume

6.4.1 Raumnummern sind eindeutig und folgen dem Schema Geschoss.Nummer (z. B. 01.023).

6.4.2 Jeder Raum hat einen Raumnamen.

6.4.3 Räume haben ab LPH 4 eine Netto-Raumfläche.

6.4.4 Geplante Aussparungen werden als Proxy-Elemente (Platzhalter) modelliert.

## 6.5 Tragwerk

6.5.1 Im Tragwerksmodell ist bei Stützen und Trägern die Betonfestigkeitsklasse (z. B. C30/37) im Merkmal „Festigkeitsklasse“ des Merkmalsatzes „Tragwerk“ anzugeben.
