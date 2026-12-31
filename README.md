# AutomotiveXperts Mobile

Expo-/React-Native-App für Fahrzeugerfassung und Gutachtenentwürfe.

## Funktionen
- Fahrzeugdaten inkl. KBA-Schlüsselnummer (HSN, TSN), Erstzulassung, FIN.
- Fahrzeugschein (Zulassungsbescheinigung Teil I) fotografieren oder aus Galerie auswählen. Lokale Texterkennung; erkannte Vorschläge werden erst nach ausdrücklicher Übernahme in die editierbaren Felder eingefügt.
- Fahrzeug- und Schadenfotos per Kamera oder Galerie mit geführter Aufnahmeliste (Front und Heck je Mitte/links/rechts, FIN, Kilometerstand, Schadensbereiche, Alt- und Vorschaden sowie sonstige Fotos). Permanente Kategoriezuordnung pro Bild, Fortschritt, Vorschau und nachträgliche Zuordnung. Bis zu 30 Bilder pro Datensatz. Bestehende Bilder ohne Kategorie bleiben als „Nicht zugeordnet“ erhalten.
- Bestehende Entwürfe behalten denselben lokalen Storage-Key. Neue Fotos werden beim Speichern in den App-Dokumentordner kopiert. Entfernte Anhänge werden erst nach erfolgreich gespeichertem Entwurf aufgeräumt.

## Entwicklung
- `npm ci`
- `npm test`: synthetische Parser-, KBA- und Fotokategorie-Tests.
- `npx expo-doctor`, `npx expo export --platform ios`
- Für OCR ist ein eigener nativer Entwicklungs- oder TestFlight-Build nötig; Expo Go bietet nur manuelle Dateneingabe.

## iOS-TestFlight
Vorhandenes Expo-Projekt und bestehende App Store Connect-ID bleiben unverändert. `eas build --platform ios --profile production` nutzt die remote verwaltete Buildnummer; `eas submit --platform ios --profile production --latest` übermittelt an das bestehende App Store Connect-Projekt. Vor der Freigabe den richtigen Build und die bestehende Einzeltestgruppe prüfen.

## Beta-Hinweise
Die OCR ist ein Vorschlagswerkzeug, keine Garantie der korrekten Erkennung aller Felder. HSN und die ersten drei Zeichen der TSN werden als Zeichenketten gespeichert, nicht als Anfrage an eine externe Fahrzeugdatenbank. Keine Cloud-Synchronisierung, kein fertiges PDF-Gutachten, keine produktionsreife Absicherung für echte Kundendaten. Nur fiktive Testdaten verwenden. Vor Freigabe Kamerazugriff/Verweigerung, Galeriewahl, OCR und manuelle Korrektur, Bildpersistenz nach App-Neustart, Löschen/Abbrechen und Aktualisierung ohne Entwurfsverlust auf einem iPhone testen.

## Neuer mobiler Gutachtenablauf
Die App hat eine eigenständige Arbeitsoberfläche für Sachverständige: Übersicht mit letzten Vorgängen und Status, Suche/Filter, sieben Gutachtenarten und Arbeitsbereiche Auftrag, Beteiligte, Fahrzeug, Befund & Bilder, Kalkulation & Werte, Honorar und Prüfung. Die bestehende Fahrzeugerfassung (einschließlich OCR, KBA und Fotoansichten) bleibt integriert. Neue Felder werden beim Öffnen älterer Datensätze ergänzt; Fotos und bestehende Inhalte bleiben erhalten. Bei Änderungen an einem zur Prüfung markierten Datensatz oder am zugeordneten Fahrzeug wird der Status zurückgesetzt.

- Geldwerte werden manuell erfasst, ohne Tausendertrennzeichen (z. B. 1250,50); Honorarvorschau berechnet Netto/USt/Brutto. Steuersatz ist editierbar, keine steuerliche Prüfung oder Rechnung.
- „Zur Prüfung“ prüft die Basis-Erfassungsbereiche und einfache Zahlen-/Datumsformate, nicht fachliche, juristische oder technische Richtigkeit. Optionale Fotoansichten und Honorar blockieren die Prüfung nicht.
- Nächste Ausbaustufen: frei bearbeitbare Fotoanmerkungen, digitale Unterschrift, Gutachten-PDF und Rechnung, Versand, sichere Mehrgeräte-Synchronisation / Rollen sowie lizenzierte Kalkulations-, FIN-, Marktwert- und Restwertschnittstellen. Noch nicht implementiert.
- Manuelle Abnahme am iPhone: vorhandenen Entwurf öffnen und unverändert speichern; neues Gutachten anlegen, zwischen Bereichen wechseln, Fahrzeug scannen/zuordnen, Fotos in mehreren Ansichten hinzufügen, Beträge mit Komma prüfen, Entwurf speichern und App neu starten. Status „Zur Prüfung“ nur bei vollständig erfassten Basisbereichen; danach Fahrzeug/Gutachten ändern und Statusrücksetzung prüfen. Keine echten Kundendaten in der Beta.
