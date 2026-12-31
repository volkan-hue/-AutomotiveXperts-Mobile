// One schema for OCR, editable vehicle records, review and PDF. Codes follow
// Zulassungsbescheinigung Teil I (FZV Anlage 6). No hidden security code is read.
const field=(key,code,label,kind='text',aliases=[],extra={})=>({key,code,label,kind,aliases,...extra});
const GROUPS=[
 {title:'Fahrzeughalter (laut Fahrzeugschein)',fields:[
  field('holderName','C.1.1','Nachname / Firmenname','name',['HALTER','FAHRZEUGHALTER','NACHNAME','FIRMENNAME']),
  field('holderFirstNames','C.1.2','Vorname(n)','name',['VORNAME','VORNAMEN']),
  field('holderAddress','C.1.3','Anschrift','long',['ANSCHRIFT','ADRESSE'],{multiline:true}),
 ]},
 {title:'Fahrzeug & Zulassung',fields:[
  field('plate','A','Kennzeichen','plate',['KENNZEICHEN']),
  field('make','D.1','Hersteller / Marke','text',['MARKE','HERSTELLER']),
  field('model','D.3','Handelsbezeichnung / Modell','text',['MODELL','HANDELSBEZEICHNUNG']),
  field('vehicleType','D.2','Typ, Variante, Version','long',['TYP','TYP VARIANTE VERSION'],{multiline:true}),
  field('vin','E','Fahrgestellnummer (FIN)','vin',['FIN','VIN','FAHRGESTELLNUMMER']),
  field('firstRegistration','B','Erstzulassung','date',['ERSTZULASSUNG']),
  field('registrationDate','I','Datum der Zulassung','date',['ZULASSUNGSDATUM']),
  field('nextInspection','X','Nächste HU (Monat/Jahr)','month',['NÄCHSTE HU','NAECHSTE HU','HU']),
  field('validUntil','H','Gültigkeit','text',['GÜLTIGKEIT']),
  field('hsn','2.1','HSN (4 Ziffern)','hsn',['HSN'],{keyboardType:'number-pad'}),
  field('tsn','2.2','TSN (erste 3 Zeichen)','tsn',['TSN']),
  field('tsnFull','2.2','Vollständiger Code inkl. Prüfziffer','tsnFull',[],{derived:true}),
  field('manufacturerShort','2','Hersteller-Kurzbezeichnung'),
  field('vinCheck','3','FIN-Prüfziffer','code'),
  field('vehicleClass','J','Fahrzeugklasse','code',['FAHRZEUGKLASSE']),
  field('bodyCode','4','Aufbaucode','code'),
  field('bodyDescription','5','Fahrzeugklasse / Aufbau','long',[],{multiline:true}),
  field('color','R','Farbe','text',['FARBE']),
  field('colorCode','11','Farbcode','code'),
  field('typeApproval','K','Typgenehmigung / ABE','code'),
  field('typeApprovalDate','6','Datum zur Typgenehmigung','date'),
  field('permit','17','Betriebserlaubnismerkmal','code'),
  field('partTwoNumber','16','Nr. Zulassungsbescheinigung Teil II','code'),
  field('mileage','','Kilometerstand (separat erfassen)','manual',[],{keyboardType:'number-pad'}),
 ]},
 {title:'Motor, Umwelt & Fahrleistung',fields:[
  field('fuel','P.3','Kraftstoff / Energiequelle','text',['KRAFTSTOFF','KRAFTSTOFFART']),
  field('fuelCode','10','Kraftstoffcode','code'),
  field('displacement','P.1','Hubraum (cm³)','number',['HUBRAUM']),
  field('powerKw','P.2','Nennleistung (kW)','number',['LEISTUNG','NENNLEISTUNG']),
  field('powerRpm','P.4','Nenndrehzahl (min⁻¹)','number',['NENNDREHZAHL']),
  field('maxSpeed','T','Höchstgeschwindigkeit (km/h)','number'),
  field('powerWeight','Q','Leistungsgewicht (kW/kg)','number'),
  field('emissionEurope','V.9','EU-Schadstoffklasse','text'),
  field('emissionNational','14','Nationale Emissionsklasse','text'),
  field('emissionCode','14.1','Emissionsschlüssel','code'),
  field('co2','V.7','CO₂ kombiniert (g/km)','number'),
  field('stationaryNoise','U.1','Standgeräusch (dB)','number'),
  field('noiseRpm','U.2','Drehzahl zur Geräuschmessung','number'),
  field('drivingNoise','U.3','Fahrgeräusch (dB)','number'),
 ]},
 {title:'Maße, Gewichte & Achsen',fields:[
  field('length','18','Länge (mm)','number'),field('width','19','Breite (mm)','number'),field('height','20','Höhe (mm)','number'),
  field('kerbWeight','G','Masse in Betrieb (kg)','number'),field('maxWeightTechnical','F.1','Technisch zul. Gesamtmasse (kg)','number'),field('maxWeight','F.2','Zul. Gesamtmasse (kg)','number'),
  field('axles','L','Anzahl Achsen','number'),field('drivenAxles','9','Antriebsachsen','number'),
  field('axleTechnical1','7.1','Technische Achslast 1 (kg)','number'),field('axleTechnical2','7.2','Technische Achslast 2 (kg)','number'),field('axleTechnical3','7.3','Technische Achslast 3 (kg)','number'),
  field('axlePermitted1','8.1','Zulässige Achslast 1 (kg)','number'),field('axlePermitted2','8.2','Zulässige Achslast 2 (kg)','number'),field('axlePermitted3','8.3','Zulässige Achslast 3 (kg)','number'),
  field('trailerBraked','O.1','Anhängelast gebremst (kg)','number'),field('trailerUnbraked','O.2','Anhängelast ungebremst (kg)','number'),field('noseWeight','13','Stützlast (kg)','number'),field('tankVolume','12','Tankvolumen Tankfahrzeug (m³)','number'),
  field('seats','S.1','Sitzplätze inkl. Fahrer','number'),field('standing','S.2','Stehplätze','number'),
 ]},
 {title:'Bereifung & Vermerke',fields:[
  field('tires1','15.1','Bereifung Achse 1','text'),field('tires2','15.2','Bereifung Achse 2','text'),field('tires3','15.3','Bereifung Achse 3','text'),
  field('otherNotes','21','Sonstige Vermerke','long',[],{multiline:true}),
  field('remarks','22','Bemerkungen / Ausnahmen','long',[],{multiline:true}),
  field('additionalEntries','','Weitere amtliche Eintragungen','manual',[],{multiline:true}),
 ]},
];
const FIELDS=GROUPS.flatMap(g=>g.fields);
const SCAN_FIELDS=FIELDS.filter(f=>f.code&&!f.derived);
const FIELD_BY_KEY=Object.fromEntries(FIELDS.map(f=>[f.key,f]));
const fieldLabel=f=>f.label+(f.code?' · '+f.code:'');
const emptyVehicleFields=()=>Object.fromEntries(FIELDS.map(f=>[f.key,'']));
const CORE_KEYS=['plate','holderName','holderFirstNames','holderAddress','make','model','vin','firstRegistration','hsn','tsn'];
module.exports={GROUPS,FIELDS,SCAN_FIELDS,FIELD_BY_KEY,fieldLabel,emptyVehicleFields,CORE_KEYS};
