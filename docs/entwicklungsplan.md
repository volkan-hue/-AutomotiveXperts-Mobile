# AutomotiveXperts – Entwicklungsplan, 02.01.2027

Ausgangspunkt: `feature/office-accounting-beta`, Commit `2de2d2f796302becec3527b5ddc5c4b0e022c174`. Geprüft: vorhandene Quelldateien, README, Expo-Konfiguration, TestFlight-Upload-Workflow und bisherige automatisierte Tests (77/77 lokal bestanden). Dies ist kein Nachweis einer installierbaren iOS-Version.

## Bestand und nächste Ausbaustufen

| Priorität | Bereich | Verifizierter Bestand im Ausgangscode | Nächster Schritt / Abnahmekriterium |
|---|---|---|---|
| P0 | iPhone-Testversion | Expo SDK 54, bestehendes EAS-Projekt, manuelle Upload-Workflow-Konfiguration | Exakten iOS-Build und Commit in Expo/EAS identifizieren, native OCR am iPhone 17 testen, TestFlight-Zuweisung und tatsächliche Installierbarkeit nachweisen. Kein automatischer kostenpflichtiger Build oder Upload. |
| P0 | Fahrzeugscanner | Lokale Apple-Vision-OCR, C.1.1–C.1.3, vollständige Feldgruppen, Konfliktreview | Test mit fiktiven Teil-I-Mustern und unterschiedlichen Aufnahmebedingungen. Halter, Anschrift, FIN, HSN/TSN, technische Codes, manuelle Korrektur und Wiederöffnung einzeln prüfen. |
| P0 | Schaden und Fotos | 15 Kartenbereiche, einzelne Befunde, beschriftete Fotokategorien, lokale Fotopfade | Durchgängigen fiktiven Schadenfall vom Scan bis zum PDF testen; Fotoqualität, Zuordnung, Neustart und Fehlerfall. Gezielte Fotozuordnung im Diktat-Entwicklungszweig implementiert; Geräte-Abnahme noch offen. |
| P0 | Gutachtenentwurf | Bearbeitbare Textbausteine, Prüfung, getrennte Alt-/Vorschäden, PDF-Entwurf | Soll-Gutachten mit dem erzeugten PDF vergleichen (Inhalte, Vollständigkeit, Bildreihenfolge). Fachliche Freigabe und Unterschrift separat konzipieren; keine automatische Freigabe. |
| P1 | Sprache | iOS-Tastaturdiktat in Freitext, strukturierte manuelle Befunde | Dieses Änderungspaket: lokaler strukturierter Diktat-Assistent mit einzeln bestätigten Vorschlägen. Anschließend freiere Sprache nur nach Datenschutz-/Kostenfreigabe und mit strikter Prüfung vor Übernahme. |
| P1 | Sicherheit | Lokaler AsyncStorage-Entwurf, serialisierte Sicherung, Fotos im App-Dokumentordner | Bedrohungsmodell, Zugriffsschutz, verschlüsselte Speicherung, verschlüsseltes Backup und Wiederherstellung testen. Cloud-Synchronisierung erst mit definiertem Datenmodell, Rollen und Datenschutzprüfung. Vor Echtdatenbetrieb erforderlich. |
| P1 | Büro / Honorar | Eigene/autorisiert hinterlegte Tabellen, Nebenkosten, Testrechnungen, Teilzahlungen, Mahnungen und Zusatzdokumente | Fiktive Abrechnungsfälle und Mengen-/Steuerbasisprüfung. BVSK-/VKS-Werte erst mit nachgewiesenen Nutzungsrechten; keine Originalwerte erfinden. Storno/Korrektur, sichere Nummern und Archivierung vor Geschäftsbetrieb. |
| P2 | Restwert und Bewertung | Manuelle CARTV-/AUTOonline-Angebote, VALUEpilot-WBW, Gültigkeit und Steuerbasis | Fiktive Vergleichsfälle testen. Direkte Schnittstellen nur nach Zugang, Dokumentation, Kosten- und Datenschutzfreigabe; keine Fahrzeugdaten ohne Freigabe versenden. |
| P2 | Buchhaltung / Schnittstellen | Lokale Testbelege/PDFs; keine belegte produktive E-Rechnung oder DATEV-Übertragung | E-Rechnungsformat und DATEV-Export mit autorisierten Beispieldaten, fachlicher Validierung und Fehler-/Korrekturfällen konzipieren; Audatex/DAT nur mit offiziellen Verträgen und Dokumentation integrieren. |
| P3 | Bedienung / Erweiterungen | Übersicht, Fallliste, fünf Schritte, Büro | Eigenständige Navigation weiter vereinfachen, später Termine, Wiedervorlagen, Kundenportal und Auswertungen. Keine Kopie einer fremden proprietären Oberfläche. |

## Geräte-Abnahme für den Diktat-Assistenten

Nur fiktive Daten verwenden. Sprachfunktionen des Systems können von Geräteeinstellungen und Systemdiensten abhängen.

1. Im Entwurf „Besichtigung/Schaden“ öffnen und „Befunde diktieren / strukturiert eingeben“ wählen.
2. Zeile eingeben/diktieren: „Tür vorne links, Delle, an der Türkante“. Neue Zeile: „Stoßfänger hinten, Kratzer, 5 cm lang“. Vorschläge anzeigen. Keine Zeile darf vorausgewählt sein.
3. Nur den ersten Vorschlag bestätigen. Übernehmen, im Bestätigungsdialog die nicht übernommenen Zeilen beachten. Prüfen: ein neuer Befund und die richtige Kartenmarkierung; vorhandene Befunde, Freitext, Alt-/Vorschäden bleiben unverändert.
4. App neu öffnen und anhand des PDF-Entwurfs prüfen: nur bestätigter Befund erscheint.
5. „Tür vorne links, keine Delle“, einen unklaren Bereich und einen gleichlautenden bereits vorhandenen Befund eingeben. Keine dieser Zeilen darf als bestätigbarer Vorschlag erscheinen. Originaltext bleibt bis zur Übernahme oder bewusstem Verwerfen sichtbar.
6. Abbruch, Navigation bei geöffnetem Editor, Tastatur-/iOS-Diktierverhalten, Mehrfachauswahl und Zurücksetzen nach Textänderung prüfen. Nach Abbruch keine neuen Befunde.

Automatische Tests prüfen die lokale Auswertung, Auswahl, Duplikate, Grenzen, unveränderte Bestandsdaten und Ausgabe im bestehenden PDF. Sie ersetzen weder einen nativen Build noch den Geräte-Abnahmetest.

## Geräte-Abnahme für verknüpfte Schadenfotos

Nur fiktive Daten verwenden.

1. Schadenfall anlegen, Tür vorne links markieren und zwei bestätigte unterschiedliche Befunde erfassen.
2. In einem Befund „Fotos aufnehmen / zuordnen“ antippen. Prüfen: im Fotobereich ist „Schadensbereiche“ geöffnet und genau dieser Befund für neue Fotos ausgewählt. Ein Testbild mit der Kamera bzw. Galerie aufnehmen, dann abbrechen ohne zweites Bild; nur das erste Bild darf gespeichert werden.
3. Ein allgemeines Schadenfoto nachträglich dem zweiten Befund zuordnen oder über die Karte einem markierten Bereich direkt zuweisen. Einem Altschaden-/Vorschadenfoto darf keine aktuelle Befundverknüpfung angeboten werden.
4. Zum Schadenschritt wechseln: Nummern je Befund und Fotoanzahl je markiertem Kartenbereich vergleichen. Entwurf speichern, App neu öffnen und Zuordnungen erneut kontrollieren. Weitere Fahrzeugfotos hinzufügen; sie dürfen nicht als Beleg zum Befund zählen.
5. PDF exportieren. Fotoverweise im Text müssen auf die tatsächlichen nummerierten Bilder zeigen. Bildbeschriftungen und Kategorien kontrollieren. Prüfung auch mit zwei Bildern pro Befund.
6. Einen Befund ändern bzw. löschen: Das Foto bleibt bestehen, die alte Verbindung wird gelöst und ist neu zuzuordnen. Bereichsmarkierung entfernen: Prüfhinweis, Foto bleibt vorhanden. Kategorie eines verknüpften Fotos auf Altschaden bzw. Vorschaden ändern: aktuelle Verknüpfung wird gelöst. Foto löschen: Referenz darf nicht im PDF verbleiben.
7. Kamerazugriffsverweigerung, Galeriewahl-Abbruch, Gerätedrehung, Navigation, lokale Speicherung und erneute PDF-Erstellung auf dem iPhone 17 prüfen.

Automatische Prüfungen decken Metadaten, Zuordnung, Kreuzverweise, Löschen/Ändern, Kategorien, Alt-/Vorschäden und bestehende Datensätze ab. Die praktische Geräteprüfung bleibt erforderlich.

## Geräte-Abnahme für Auftrag, Unfallgegner und Fotobearbeitung

Nur mit vollständig fiktiven Daten testen:

1. Neues Gutachten → Auftrag → Fahrzeugschein scannen. Fiktiven Schein über Kamera oder Galerie erfassen, Halter und Fahrzeugdaten vergleichen, ggf. Teilaufnahme C.1.1–C.1.3. Geprüfte Daten übernehmen und „Fahrzeug speichern und Halterdaten übernehmen“ wählen. Bestätigen, falls Halter = Auftraggeber; Name und Anschrift müssen erscheinen, Telefon und E-Mail bleiben separat. Beim Ablehnen keine Auftraggeberänderung. Vorhandene abweichende Person und fehlende Felder bewusst prüfen.
2. Unfallgegner: separaten Fahrer und getrennten Halter sowie Kennzeichen/Versicherung/Schadennummer eingeben. Optional gegnerischen Schein scannen; nur Halter- und relevante Fahrzeugfelder dürfen sich ändern. Abbrechen, Wiederöffnung und explizite Halter-zu-Fahrer-Übernahme nur bei identischer Person prüfen.
3. Foto aufnehmen oder auswählen, „Foto bearbeiten“ öffnen. Drehen, Ausschnitt mit zwei Ecken, Pfeil und Rahmen setzen. Markierungen müssen innerhalb des gewählten Ausschnitts liegen. Bearbeitung speichern, Foto vergrößern und prüfen; Miniatur zeigt Original mit Hinweis. Wieder öffnen, letzte Markierung entfernen, alles zurücksetzen oder abbrechen; ursprüngliches Foto bleibt erhalten.
4. App schließen/neu öffnen, zugeordnetes Bild erneut öffnen und PDF teilen. Prüfen: bearbeitete Aufnahme, richtige Orientierung, Ausschnitt und Markierungen, Kennzeichnung und Bildnummer; getrennte Auftraggeber-/Halter-/Gegnerdaten. Zusätzlich Foto des Fahrzeugs (nicht nur Gutachtenfoto) bearbeiten und speichern.
5. Native Bildbearbeitung, Kamera-/Galerieabbruch, Fotozuordnung, Speicherfehler, OCR-Konflikte und die Datenübernahme auf dem echten iPhone 17 prüfen. Automatisierte Tests und Offline-JavaScript-Export ersetzen diese Prüfung nicht.

## Geräte-Abnahme für Nutzungsausfall

Nur fiktive oder ausdrücklich autorisierte Tabellendaten verwenden; keine Originaldaten vorinstalliert.

1. Gutachten → Übersicht & Prüfung → Nutzungsausfall. Eigene fiktive Tabelle mit Quelle und Revision speichern: `TEST;12,34` und `TEST2;23,45`. Optional fiktive HSN/TSN-Zuordnung `1234;ABC;TEST` einfügen. Doppelte Gruppen, ungültige Beträge, unbekannte Gruppen und nicht eindeutige Schlüssel müssen abgelehnt werden. Fremdtabellen ohne Nachweis der Software-Nutzungsfreigabe nicht speichern.
2. Fiktives Fahrzeug mit passendem Schlüssel zuordnen. Eindeutigen Gruppenvorschlag prüfen, zunächst keine Gruppe automatisch übernehmen; Gruppe TEST auswählen und übernehmen. Fahrzeug, Quelle, Version und Tagessatz kontrollieren.
3. Ohne Ausfalltage bleibt Gesamtbetrag offen. Reparaturzeit und 6 geprüfte Kalendertage eingeben: 6 × 12,34 € = 74,04 € (rein fiktive Beträge). Gesamtbetrag, Quelle und Gruppe im PDF prüfen, Honorar und Rechnung bleiben unverändert.
4. App schließen/neu öffnen. Neuen Tabellenstand mit geänderten Testbeträgen speichern; bisheriges Gutachten behält die ursprüngliche Rate und Version. Fahrzeugdaten (technische Identität oder Erstzulassung) ändern: erneute fachliche Übernahme erforderlich. Keine geschätzten Beträge außerhalb der Tabelle.
5. Leere/ungültige Ausfalltage, 0 Tage, anderer Zeitraum ohne Begründung, Abbruch des Übernahmedialogs, Tabellen-Lade-/Speicherfehler sowie Entfernen der optionalen Position und unveränderte Bestandsdaten am iPhone prüfen.

## Freigaberegel

Der Entwicklungszweig darf erst nach Prüfung in die nächste Beta übernommen werden. Projekt-ID, App-ID, Datenschutzkonfiguration und Release-Workflow bleiben unverändert. Keine kostenpflichtigen Bestellungen. Keine produktive Verarbeitung echter Kundendaten, solange die notwendige Absicherung und fachliche Abnahme fehlen.

## Effizienzpaket 1 – Schnellaufnahme und Büroübersicht

- Direkter Einstieg vom Dashboard oder Gutachtenliste in die bestehende Fahrzeugscheinaufnahme. Aktennummer bleibt lokal und eine Übernahme des Halters als Auftraggeber erfolgt nur nach Bestätigung.
- Auftraggeber aus gespeicherten Testvorgängen suchen; Name, Anschrift, Telefon und E-Mail werden zusammen und nur nach Bestätigung übernommen. Keine Schaden-, Gegner- oder Versicherungsdaten aus alten Vorgängen.
- Lokaler Versicherungsschreiben-Scan für ausdrücklich beschriftete Versicherung, Schadennummer und Schadendatum. Bei mehreren Kandidaten keine Vorauswahl; bearbeitbare Vorschläge, keine Übernahme ohne Bestätigung. Nicht beschriftete Felder, Vertragsnummer und Briefdatum nicht interpretieren; manuelle Eingabe bleibt möglich. Nur Foto/Galerie, kein PDF-/Mail-Import.
- Getrennte geplante Besichtigungstermine und Wiedervorlagen im Gutachten. Dashboard zeigt heutige Termine, fällige Wiedervorlagen und acht chronologische Einträge mit Option auf alle Termine sowie tatsächliche lokale Testrechnungssalden/Überfälligkeiten mit Direktlinks. Kein Kalenderabgleich, Push, produktiver Rechnungsbestand oder automatische Mahnung.
- Gespeicherte Entwürfe im ersten offenen Bearbeitungsschritt öffnen; zur Prüfung markierte Entwürfe im Prüfschritt.

### Geräte-Abnahme
1. Schnellaufnahme starten, Scan abbrechen bzw. vorhandene fiktive Fahrzeugdaten kontrolliert übernehmen. Auftraggeberzustimmung ablehnen und bestätigen; kein falscher Auftraggeber. Alte Entwürfe bleiben erhalten.
2. Fiktiven Auftraggeber aus einem anderen Vorgang suchen und auswählbar machen. Abbruch, Übernahme, fehlendes Telefon, fremde Versicherungsnummer: nur die vier Kontaktdaten ändern.
3. Fiktives Versicherungsschreiben mit `Versicherung: Test AG`, `Schadennummer: TEST-123`, `Schadendatum: 02.01.2027` scannen. Vertragsnummer und Briefdatum dürfen nicht eingetragen werden. Mehrdeutige Schadennummern, falsches Datum, manuelle Korrektur, Abbruch, bestehende Daten, keine Kamerafreigabe und Wiederöffnung prüfen. Kein echter Dokumentupload.
4. Geplanten Besichtigungstermin und Wiedervorlage separat vom tatsächlichen Besichtigungsdatum erfassen. Heute-/Fälligkeitszahlen, Links, Erledigen und Wiederöffnung prüfen. Bei geöffnetem Büro Testrechnung und Teilzahlung speichern; zurück zur Übersicht, offenen Saldo und Filter vergleichen.
5. Nächste Phasen: dokumentbezogene Unterschrift mit Abnahme- und Änderungsschutz, Textfavoriten, sicherer Zugriff/Backup und kontrollierte Schnittstellenkosten. Kein Echtbetrieb vor Sicherheits- und Geräteabnahme.

## Digitale Auftragsunterschrift – lokale, fiktive Testfassung

- Vom Auftragsschritt des Gutachtens direkt zur Vorlage „Gutachtenauftrag“. Akte und bekannte Fahrzeugidentität (Kennzeichen/FIN, Marke/Modell) sowie Auftraggeberdaten werden vorgeschlagen. Beim Wechsel der Akte wird ein neuer Auftrag vorbereitet; alter Auftragstext wird nicht weiterverwendet.
- Vor der Testzeichnung werden gespeicherte Bürodaten, Auftraggeber, Aktenzeichen, zugeordnetes Fahrzeug, Datum und vollständig ausgefüllter Auftragstext angezeigt. Auftraggeberdaten und Konditionen prüfen; keine erfundenen Honorarwerte oder vorgefüllten echten Unterschriften. Unterzeichnername, ausdrückliche Bestätigung und eine nicht triviale Fingerzeichnung erforderlich.
- Testzeichnung und angezeigter Dokumentstand werden beim Speichern zusammen in den lokalen Zusatzdokumenten abgelegt. Änderungen an Kunde, Auftrag, Akte, Fahrzeug oder Bürodaten passen nicht zur vorherigen Zeichnung und blockieren ihre Übernahme. Historische Testaufträge behalten ihren ursprünglichen Stand. Unterschrift erscheint nur im zugehörigen Gutachtenauftrag, nicht automatisch im Gutachten, in einer Rechnung oder Abtretung. Testaufträge können gelöscht werden; bereits exportierte PDFs werden dabei nicht entfernt.
- Keine Identitätsprüfung, qualifizierte elektronische Signatur, kryptografisch manipulationssichere Archivierung oder Rechtsfreigabe. Ausschließlich fiktive Daten/Testzeichnungen verwenden, bis Datenschutz, Sicherheit und rechtlich/fachlich geprüfte Auftragsinhalte für Echtbetrieb umgesetzt und freigegeben sind.

### Geräte-Abnahme
1. Fiktiven Vorgang mit vollständigem Namen, Anschrift, Aktennummer und Fahrzeug speichern. Im Auftragsschritt „Auftrag vorbereiten / Testunterschrift“ antippen. Gespeicherte fiktive Bürodaten im Büro einstellen. Alle Felder kontrollieren, Leistungsumfang und Vergütung mit fiktiven Angaben ersetzen. Unvollständige Angaben/Platzhalter müssen den Unterschriftsschritt blockieren.
2. Vorschau öffnen. Bestätigung, Eingabe des fiktiven Unterzeichnernamens und Zeichnen mit Finger testen; Antippen ohne Linie, Zurücknehmen und Löschen, Abbruch, erneut zeichnen, Tastatur und Scrollverhalten, Gerätedrehung prüfen. Keine echten Unterschriften.
3. Unterzeichneten Testauftrag speichern; App neu öffnen. Gespeicherte Zusatzdokumente öffnen und PDF-Entwurf prüfen: richtige Akten-/Fahrzeug-/Kontakt-/Bürodaten, Text, Testzeichnung und Gerätezeit; keine Signatur in anderen Dokumenten. Das System-Teilen-Menü bewusst nur mit fiktiven Dokumenten testen.
4. Stammdaten des ursprünglichen Gutachtens oder Bürodaten ändern. Das historische Test-PDF behält die ursprünglichen Werte. Neuer Testauftrag benötigt neue Zeichnung; keine erneute Nutzung der alten Unterschrift. Anderen Vorgang auswählen und kontrollieren, dass Auftragstext und Kontaktdaten neu vorbereitet werden. Fehlerfall beim Speichern und Löschung testen.
5. Native iPhone-Bedienung sowie tatsächliche PDF-SVG-Darstellung, PDF-Seitenumbruch und Speicher-/Wiederöffnungsverhalten müssen noch geprüft werden. Keine Produktivfreigabe.

## Effizienzpaket 2 – Dokumentenpaket und eigene Textfavoriten

- Vom Gutachten-Prüfschritt oder im Büro „Dokumentenpaket“ öffnen. Anschreiben aus der gewählten Akte vorbereiten: Versicherung und Schadennummer aus gespeicherten Angaben, Akte, Auftraggeber und Fahrzeug als eindeutiger Bezug im PDF; keine Adresse erraten, keine automatische Haftungs-/Zahlungsaussage. Empfängeranschrift, Betreff, Datum und Text vor Export prüfen. Anschreiben separat als lokalen, auch unvollständigen Entwurf pro Akte speichern; Belegauswahl wird nicht dauerhaft gespeichert.
- Gutachtenentwurf und vorhandene, beschriftete Gutachten-/Fahrzeugfotos werden in ein einzelnes Test-PDF mit dem Anschreiben aufgenommen. Grundangaben müssen vollständig sein, fachliche Hinweise werden separat angezeigt. Nur gespeicherte Testrechnungen und Zusatzdokumente derselben Akte sind für zusätzliche Auswahl verfügbar. Rechnungsentwürfe, andere Akten, ältere Versicherungsanschreiben, nicht zugeordnete Belege und nicht vorhandene Original-Kalkulationen/Marktnachweise werden nicht automatisch beigefügt. Keine Vorauswahl von Zusatzbelegen; Unterlagen mit Testunterschrift zusätzlich bestätigen. Unvollständige oder abweichende Dokumente, ungültige Unterschriften und veraltete Rechnungsbezüge blockieren ihre Auswahl.
- Anschreiben enthält eine aus den tatsächlich gewählten Belegen abgeleitete Anlagenliste. Seite für Seite mit eingebetteten Fotos und Zeichnungen als ein lokaler Test-PDF-Entwurf über das System-Teilen-Menü; keine automatische Übermittlung und kein Versandstatus. Kein externer Dienst.
- Eigene benannte Textfavoriten pro Gutachten-Themenbereich und Versicherungsanschreiben in separatem lokalen Speicher; hinzufügen, bearbeiten, löschen, nach ausdrücklicher Bestätigung anhängen. Keine vorhandenen Texte ersetzen, keine doppelten mehrzeiligen Einfügungen, Löschen verändert alte Gutachten nicht. Keine personenbezogenen Daten in Vorlagen erfassen. Bestehende Original-Vorlagen bleiben erhalten.

### Geräte-Abnahme
1. Einen vollständigen fiktiven Vorgang mit Fotos öffnen. Testversicherer und Schadennummer mit der Originalangabe vergleichen; Adresse muss manuell ergänzt werden. Anschreiben bearbeiten und als Entwurf speichern, wechseln, App erneut öffnen. Die gespeicherte Fassung gehört ausschließlich zur gewählten Akte.
2. Fiktive Testrechnung, Zusatzdokument und unterzeichneten Testauftrag für dieselbe Akte erstellen; einen Beleg für eine andere Akte und einen ungesicherten Rechnungsentwurf bereithalten. Prüfübersicht muss nur korrekte Belege zeigen, keine Vorauswahl. Andere Akte, veralteter Rechnungsbezug, falscher Dokumentstand, offene Platzhalter, geänderte Fahrzeug-/Auftraggeberdaten beim Testauftrag und ungültige Zeichnung müssen gesperrt bleiben.
3. Ohne Zusatzbelege exportieren. Dann bewusst Rechnung und Testauftrag auswählen, deren Empfänger und Aktenbezug prüfen, als Test-PDF exportieren. Seitenreihenfolge Anschreiben → Gutachten mit Fotos → gewählte Belege, Anlagenliste, Bildreferenzen, Testzeichnung, PDF-Seitenumbrüche und alle Testmarkierungen vergleichen; nicht ausgewählte oder fremde Belege dürfen nicht enthalten sein. Teilen abbrechen, Fehler bei fehlender Fotodatei, Speicherplatz und Neustart prüfen. Keine echten Daten und kein Versicherungsversand.
4. Eigenen mehrzeiligen Favoriten in einem Themenbereich anlegen, erneut öffnen und einfügen, doppelte Einfügung darf nichts ändern. Im anderen Themenbereich darf er nicht angezeigt werden. Bearbeitung und Löschung ändern bereits gespeicherten Gutachtentext nicht. Anschreiben-Favoriten separat prüfen.
5. Native iPhone-Kontrolle der Schnittstellen, Zeichenlängen, Tastatur, Navigation, PDF-Layout, Bild- und SVG-Darstellung steht aus. Keine Produktivfreigabe, kein kostenpflichtiger Anbieterzugang.
