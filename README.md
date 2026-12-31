# AutomotiveXperts Mobile

Expo-/React-Native-App für Fahrzeugerfassung und Gutachtenentwürfe.

## Funktionen
- Arbeitsübersicht mit offenen Entwürfen, zur Prüfung markierten Vorgängen, zuletzt bearbeiteten Gutachten sowie Fahrzeugverwaltung.
- Fünf frei navigierbare Bereiche je Vorgang: Auftrag (inkl. Anspruchsteller, Versicherung und Schadendaten), Fahrzeug, Besichtigung/Schaden, Fotodokumentation, Übersicht/Prüfung.
- Suche und Filter nach Aktennummer, Kontakt, Schadennummer, Versicherung und Fahrzeug. Trennung von Altschaden und Vorschaden; optionale manuelle Kalkulationswerte.
- „Zur Prüfung“ ist ein lokaler Bearbeitungsstatus, kein fertig erstelltes oder freigegebenes Gutachten. Änderungen setzen den Vorgang wieder auf „Entwurf“.
- Fahrzeugdaten inkl. KBA-Schlüsselnummer (HSN, TSN), Erstzulassung, FIN.
- Fahrzeugschein (Zulassungsbescheinigung Teil I) fotografieren oder aus Galerie auswählen. Lokale Texterkennung mit Apple Vision (Feldpositionen, Ganzbild und überlappende horizontale/vertikale Ausschnitte) und kompatiblem Textscanner als Rückfall. Die Felder der Zulassungsbescheinigung Teil I nach FZV Anlage 6 sind in Gruppen erfasst, einschließlich Haltername/Firma, Vorname, Anschrift, HU, vollständigem Code 2.2, technischen Daten, Reifen und Vermerken. Fehlende Halterdaten lösen eine zusätzliche lokale Texterkennung aus, auch wenn bereits viele technische Daten erkannt wurden. Ein eigener Halterbereich-Scan ergänzt nur C.1.1–C.1.3. Alle drei Halterfelder bleiben bei jeder Vorschau bearbeitbar. Weitere Teilaufnahmen ergänzen die Vorschläge; Konflikte müssen manuell aufgelöst werden. Vorschläge vor Übernahme mit dem Original vergleichen; unbekannte oder unklare Angaben werden nicht automatisch überschrieben. Halter ist nicht automatisch Eigentümer oder Auftraggeber. Sicherheitscodes werden nicht gezielt erfasst; Abdeckung geschlossen lassen.
- Fahrzeug- und Schadenfotos per Kamera oder Galerie mit geführter Aufnahmeliste (Front und Heck je Mitte/links/rechts, FIN, Kilometerstand, Schadensbereiche, Alt- und Vorschaden sowie sonstige Fotos). Permanente Kategoriezuordnung pro Bild, Fortschritt, Vorschau und nachträgliche Zuordnung. Bis zu 30 Bilder pro Datensatz. Bestehende Bilder ohne Kategorie bleiben als „Nicht zugeordnet“ erhalten.
- Bestehende Entwürfe behalten denselben lokalen Storage-Key. Neue Fotos werden beim Speichern in den App-Dokumentordner kopiert. Entfernte Anhänge werden erst nach erfolgreich gespeichertem Entwurf aufgeräumt.

- Automatische lokale Aktennummern (AX-JJJJ-NNNN, editierbar, nicht geräteübergreifend), Kalenderauswahl und kompakte 5-Schritt-Navigation.
- Automatische Zwischenspeicherung von Gutachten einschließlich Schadensmarkierungen und dauerhafter Fotopfade; Fahrzeugformular weiterhin explizit speichern. Bei sofortigem erzwungenem Beenden vor Abschluss der Sicherung können Änderungen verloren gehen.
- Originale, anklickbare Fahrzeug-Draufsicht mit 15 wählbaren Schadenszonen, Mehrfachauswahl und textlicher Liste.
- Diktieren über die vorhandene iPhone-Tastatur (abhängig von iOS-Einstellungen; keine zusätzliche Sprachdienst-Integration).
- Lokaler PDF-Entwurf mit Eingaben, ausgewählten Schadenszonen und beschrifteten Fahrzeug-/Gutachtenfotos. Export über das System-Teilen-Menü; keine Freigabe, Unterschrift oder automatische versicherungsrelevante Kalkulation.
- Neues eigenes AX-App-Symbol.

## Entwicklung
- `npm ci`
- `npm test`: synthetische Parser-, KBA-, Fotokategorie- und Gutachtenablauf-Tests.
- `npx expo-doctor`, `npx expo export --platform ios`
- Für OCR ist ein eigener nativer Entwicklungs- oder TestFlight-Build nötig; Expo Go bietet nur manuelle Dateneingabe.

## iOS-TestFlight
Vorhandenes Expo-Projekt und bestehende App Store Connect-ID bleiben unverändert. `eas build --platform ios --profile production` nutzt die remote verwaltete Buildnummer; `eas submit --platform ios --profile production --latest` übermittelt an das bestehende App Store Connect-Projekt. Vor der Freigabe den richtigen Build und die bestehende Einzeltestgruppe prüfen.

## Beta-Hinweise
Die OCR ist ein Vorschlagswerkzeug, keine Garantie der korrekten Erkennung aller Felder. HSN und die ersten drei Zeichen der TSN werden als Zeichenketten gespeichert, nicht als Anfrage an eine externe Fahrzeugdatenbank. Keine Cloud-Synchronisierung, nur ein als Entwurf gekennzeichnetes PDF, kein fachlich freigegebenes Gutachten, keine produktionsreife Absicherung für echte Kundendaten. Nur fiktive Testdaten verwenden. Vor Freigabe auf einem echten iPhone den neuen nativen OCR-Build mit vollständigen deutschen Teil-I-Mustern und Teilaufnahmen prüfen (insbesondere C.1.1–C.1.3, P.2/P.4, kleine technische Feldcodes, Vollcode 2.2, Konflikte, leere Felder und Korrekturen). Synthetische Parser-Tests ersetzen diesen Kameratest nicht. Vor Freigabe auf einem echten iPhone die neue Schadenskarte (Mehrfachauswahl und Neustart), Kalender, Zwischenspeicherung, PDF mit Fotos und das Teilen-Menü prüfen. Außerdem Kamerazugriff/Verweigerung, Galeriewahl, OCR und manuelle Korrektur, Bildpersistenz nach App-Neustart, Löschen/Abbrechen und Aktualisierung ohne Entwurfsverlust auf einem iPhone testen.


## Büro-Modul (lokale Testversion)
- Eigener Bereich „Büro“ aus Übersicht, Tab-Leiste und dem Prüfschritt eines gespeicherten Gutachtens. Auftraggeberanschrift separat vom Fahrzeughalter; Übernahme der Halteranschrift zur Rechnung nur nach Bestätigung.
- Versionierte eigene, BVSK- oder VKS-Honorartabellen (manuelle Eingabe von Grenzbetrag und Nettohonorar, ein auswählbarer Satz pro Quelle); automatische Klassenberechnung ohne Extrapolation, manuelle Anpassung und Übernahme in die Rechnung. Nebenkosten als frei bepreiste Positionen, Fotoanzahl aus Gutachten als Vorschlag.
- Recherche 31.12.2026: [BVSK-Rechner](https://honorarrechner.bvsk.de/) nennt die Befragung 2024 und definiert die Grundberechnung Reparaturkosten netto plus Wertminderung bzw. WBW brutto im Totalschaden. [VKS](https://www.vks-24.de/honorartableau-honorarumfrage/) veröffentlicht Orientierungen mit anderer Bemessungsgrundlage, daher dort keine automatische Ableitung aus Netto-Reparaturkosten. Verbandsbefragungen sind keine verpflichtenden Tarife. Keine lizenzierten Tabellenwerte mitgeliefert; autorisierte Werte und Tabellenstand vom Büro hinterlegen, Aktualisierung manuell prüfen.
- Lokale individuelle Testrechnungen, fortlaufende lokal einmalige Nummer, Rechnungsdaten und unveränderliche Momentaufnahme der Bürodaten, Netto/Steuer/Brutto, PDF-Teilen (kein automatischer Versand), Teilzahlungen, offene Posten, Überfälligkeit, Zahlungserinnerung und drei manuelle Mahnstufen inkl. prüfbarer Gebühren. Alte Mahnungsentwürfe mit verändertem Saldo können nicht erneut exportiert werden. Kein rechtlicher Verzugsnachweis, keine automatische Mahnung.
- Zusatzdokumente als bearbeitbare Muster und separate Test-PDFs, darunter MwSt.-Überweisungsaufforderung, Vereinbarung/Auftrag, Anschreiben, freier Text und Platzhalter für rechtlich geprüfte Abtretung und Vollmacht.
- [CARTV](https://www.cartv.eu/restwertermittlung/), [AUTOonline](https://www.autoonline.de/) und regionale Restwertangebote: zunächst manuelle Eingabe, Angebotsreferenz/Gültigkeit, bewusstes Übernehmen ins Gutachten inkl. Quellenvermerk. [VALUEpilot](https://www.audatex.de/sachverstaendige/valuepilot) ist getrennt als Wiederbeschaffungswert-Bewertung erfasst. Direkte API-Übermittlung, Abruf und Fotoübertragung noch nicht verbunden. Verträge, Schnittstellendokumentation und freigeschaltete Zugangsdaten (serverseitig geschützt), Kosten- und Datenschutzprüfung erforderlich.
- Eigene lokale Storage-ID für Bürotestdaten; bisherige Fahrzeug- und Gutachtenentwürfe behalten ihre ID. Rechnungsentwürfe werden erst beim expliziten Speichern als Testbeleg abgelegt. Testdaten nicht als Geschäftsbuch führen. Vor Echtdatenbetrieb sind insbesondere serverseitige Zugriffskontrolle, Datenschutz, Backup, manipulationssichere Archivierung, geräteübergreifende Nummern, Buchungskorrektur/Storno, E-Rechnung (XRechnung/ZUGFeRD) und steuerliche Prüfung erforderlich. PDF ist keine strukturierte E-Rechnung; siehe [BMF-FAQ E-Rechnung](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html). Alle Büro-PDFs sind ausdrücklich als Testdokument/Entwurf markiert.
