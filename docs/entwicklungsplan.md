# AutomotiveXperts – Entwicklungsplan, 02.01.2027

Ausgangspunkt: `feature/office-accounting-beta`, Commit `2de2d2f796302becec3527b5ddc5c4b0e022c174`. Geprüft: vorhandene Quelldateien, README, Expo-Konfiguration, TestFlight-Upload-Workflow und bisherige automatisierte Tests (77/77 lokal bestanden). Dies ist kein Nachweis einer installierbaren iOS-Version.

## Bestand und nächste Ausbaustufen

| Priorität | Bereich | Verifizierter Bestand im Ausgangscode | Nächster Schritt / Abnahmekriterium |
|---|---|---|---|
| P0 | iPhone-Testversion | Expo SDK 54, bestehendes EAS-Projekt, manuelle Upload-Workflow-Konfiguration | Exakten iOS-Build und Commit in Expo/EAS identifizieren, native OCR am iPhone 17 testen, TestFlight-Zuweisung und tatsächliche Installierbarkeit nachweisen. Kein automatischer kostenpflichtiger Build oder Upload. |
| P0 | Fahrzeugscanner | Lokale Apple-Vision-OCR, C.1.1–C.1.3, vollständige Feldgruppen, Konfliktreview | Test mit fiktiven Teil-I-Mustern und unterschiedlichen Aufnahmebedingungen. Halter, Anschrift, FIN, HSN/TSN, technische Codes, manuelle Korrektur und Wiederöffnung einzeln prüfen. |
| P0 | Schaden und Fotos | 15 Kartenbereiche, einzelne Befunde, beschriftete Fotokategorien, lokale Fotopfade | Durchgängigen fiktiven Schadenfall vom Scan bis zum PDF testen; Fotoqualität, Zuordnung, Neustart und Fehlerfall. Gezielte Zuordnung einzelner Fotos zu Befunden als nächste Softwareverbesserung. |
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

## Freigaberegel

Der Entwicklungszweig darf erst nach Prüfung in die nächste Beta übernommen werden. Projekt-ID, App-ID, Datenschutzkonfiguration und Release-Workflow bleiben unverändert. Keine kostenpflichtigen Bestellungen. Keine produktive Verarbeitung echter Kundendaten, solange die notwendige Absicherung und fachliche Abnahme fehlen.
