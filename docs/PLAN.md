# Plan: Groundhopping-Tracker (Mobile Web App / PWA)

## Context
Das Repo `stadion-tracker` ist leer (nur README). Ziel: eine persönliche, futbology-ähnliche App zum Erfassen besuchter Spiele und Stadien – mit Fokus auf **Groundhopping & Amateurfußball**, wo Futbology schwach ist. Entscheidungen bisher:
- **Plattform:** Mobile Web App (PWA, mobile-first, installierbar auf dem Homescreen)
- **Daten:** Hybrid – API für Profiligen, eigene/manuelle Einträge für Amateurfußball
- **Ziel:** Persönliches Projekt (Kosten ≈ 0 €, kleiner Scope, kein App Store)
- **USP:** Groundhopping/Amateur

---

## 1. Tech-Stack (Empfehlung)
| Bereich | Wahl | Warum |
|---|---|---|
| Frontend | **Vite + React + TypeScript**, Tailwind | Schnell, einfach, kein SSR nötig für eine private App |
| PWA | `vite-plugin-pwa` (Workbox) | Offline-Cache, Installierbarkeit |
| Offline-Daten | **IndexedDB via Dexie** + Sync-Queue | Amateurplätze haben oft kein Netz – Erfassen muss offline gehen |
| Backend | **Supabase** (Postgres + PostGIS, Auth, Storage, Edge Functions) | Free Tier reicht, Geo-Abfragen „Grounds in der Nähe“, Supabase-MCP ist hier bereits verbunden |
| Karte | **MapLibre GL** + OpenStreetMap-Tiles (z.B. OpenFreeMap) | Kostenlos, keine Google-Keys |
| Profi-Daten | **football-data.org** (Free Tier) oder **API-Football** (100 Req/Tag frei) – über Edge Function mit Cache | Key bleibt serverseitig, Rate-Limit wird geschont |
| Stadion-Stammdaten | **OpenStreetMap/Overpass** (`leisure=stadium`, `leisure=pitch`+`sport=soccer`) + Wikidata | Deckt auch Dorfsportplätze ab – zentral für den USP |
| Hosting | Vercel / Netlify / Cloudflare Pages | Free |

### Automatischer Spiel-Import (obere Ligen)
- **Umfang:** Bundesliga, 2. BL, 3. Liga, alle 5 Regionalligen, DFB-Pokal, + internationale Wettbewerbe (CL/EL/ECL) und Länderspiele. Liste konfigurierbar in Tabelle `sync_competitions`.
- **Quelle:** API-Football (football-data.org deckt 2. BL abwärts nicht ab). Regionalliga-Abdeckung vor dem Bau mit einem Test-Request prüfen; falls Lücken → diese Spiele per Quick-Add.
- **Ablauf:** Supabase `pg_cron` ruft nachts die Edge Function `sync-fixtures` auf → holt Spiele der letzten 7 + nächsten 14 Tage → Upsert in `matches` (Schlüssel `api_id`), Clubs/Grounds werden mit angelegt bzw. per Koordinaten/Name mit OSM-Grounds verknüpft. Einmaliger **Backfill** vergangener Saisons für Altbesuche.
- **Kosten:** ~10 Ligen × wenige Requests/Tag passt evtl. in den Free-Tier (100 Req/Tag); falls aktuelle Saison im Free-Tier gesperrt ist, Einstiegsplan (~20 $/Monat) oder nur bei Bedarf syncen.
- **Besuch eintragen:** rein **manuell** – Datum/Verein/Liga wählen → Spiel aus der Liste antippen (kein GPS-Vorschlag).

**Kritischer Hinweis Amateurdaten:** fussball.de hat keine offizielle API, und der DFB ist in der Vergangenheit gegen Scraper vorgegangen. → Kein Scraping einplanen. Amateurspiele werden manuell erfasst (schnell gemacht, siehe Quick-Add), Grounds kommen aus OSM.

---

## 2. Datenmodell (Kern)
- `grounds` – id, name, geom (PostGIS point), Stadt, Land, Kapazität, Typ (Stadion/Sportplatz/Kunstrasen), osm_id, status (aktiv/abgerissen), Fotos
- `ground_names` – historische Namen (Weserstadion vs. „wohninvest WESERSTADION“), gültig von/bis
- `clubs` – Name, Land, Logo, api_id (nullable bei Amateuren)
- `club_grounds` – welcher Verein spielt(e) wann wo (Ground-Sharing, Umzüge, Ausweichstadien)
- `competitions` – Liga/Pokal/Testspiel, Ebene (1.–11. Liga), Land
- `matches` – Datum, Heim/Gast, Ergebnis, ground_id, competition_id, source (`api`|`manual`), api_id
- `visits` – user_id, match_id, Notizen, Bewertung, Zuschauer, Ticketpreis, Begleitung, Anreise, **zählt_für_groundhopping (bool, berechnet + überschreibbar)**
- `visit_photos` – Storage-Pfad (Ticket, Stadion, Choreo)
- `hopping_rules` – Nutzerregeln (s.u.)

Wichtig: **Ground ≠ Verein ≠ Spiel** sauber trennen. Das ist der häufigste Fehler in solchen Apps und für Groundhopper entscheidend.

---

## 3. Funktionen – Phasen

### Phase 1 – MVP (das, was du wirklich täglich nutzt)
1. **Login** (Supabase Magic Link)
2. **Spiel erfassen**
   - Spiel bis Regionalliga: liegt dank Nacht-Sync schon in der DB → Datum/Verein/Liga wählen → antippen → fertig (offline durchsuchbar, da lokal gecacht)
   - Amateurspiel **Quick-Add**: „Grounds in meiner Nähe“ (GPS + PostGIS) → Ground wählen → Teams frei eintippen (mit Autocomplete aus eigenen Einträgen) → Ergebnis
   - funktioniert **offline**, Sync später
3. **Meine Grounds** – Liste + **Karte** aller besuchten Grounds
4. **Statistik-Basics** – Anzahl Spiele, Grounds, Länder, Tore gesehen, Spiele pro Saison
5. **CSV-Import/Export** – Altdaten (Excel/Futbology-Export) übernehmen, und nie Daten-Lock-in

### Phase 2 – Groundhopping-Kern (der USP)
6. **Konfigurierbare Hopping-Regeln** – Jeder Hopper zählt anders. Beispiele: nur Pflichtspiele, Mindestens 1 Halbzeit/volles Spiel, Testspiele zählen ja/nein, Damen/Jugend zählen ja/nein, Ground zählt nur mit Zuschauerbereich. App berechnet „Grounds gezählt“ danach.
7. **Länderpunkte & Listen/Challenges** – „alle 56 Profistadien DE“, „alle Grounds der Oberliga Westfalen“, „92 Club“ (England); Fortschrittsbalken
8. **Ground-Historie** – Umbenennungen, abgerissene Stadien („hab ich noch im alten Stadion gesehen“), Ausweichspielstätten
9. **Persönliche Vereinsbilanz** – „Wie oft hat mein Verein gewonnen, wenn ich da war?“ (Glücksbringer/Fluch-Statistik)
10. **Fotos & Ticket-Galerie** pro Besuch

### Phase 3 – Nice to have
11. **Wochenend-Planer** – „Welche neuen Grounds kann ich am Samstag im Umkreis 100 km machen?“ (für Profiligen über API machbar; für Amateure nur, wenn du Spielpläne manuell/per iCal-Import pflegst)
12. **Anreise-Tracking** – km gefahren, Verkehrsmittel, CO₂, Kosten pro Saison
13. **Heatmap / Jahresrückblick** („Dein Hopping-Jahr 2026“ als teilbares Bild)
14. **Teilen per Link** – öffentliches Read-only-Profil statt Social-Netzwerk

---

## 4. Diskussion – Funktionen, die ich hinterfrage
- **Social Feed, Freunde, Likes, Kommentare** → Bei einem persönlichen Projekt der größte Aufwand-/Nutzen-Killer (Moderation, Datenschutz, Privacy-Settings). Vorschlag: nur **Share-Link** (Phase 3). Brauchst du wirklich mehr?
- **Live-Ticker / Live-Scores** → Futbology hat das, aber du trackst Besuche, schaust also eh live zu. API-Kontingent lieber für Spiel-Lookup nutzen. Streichen?
- **Ranglisten zwischen Nutzern** → Ohne Community sinnlos. Wer ist die Zielgruppe außer dir – ein paar Hopper-Kumpels? Dann reicht ein simpler Vergleich zweier Profile.
- **Ticket-OCR (Ticket fotografieren → Spiel erkannt)** → Klingt cool, aber Tickets sind extrem uneinheitlich, Amateure haben oft gar keins. Ein Foto als Beleg reicht.
- **Automatischer GPS-Check-in im Hintergrund** → Im Browser technisch nicht möglich (kein Background-Geolocation in PWAs). Nur manueller „Ich bin hier“-Button.
- **Push-Benachrichtigungen** → Auf iOS nur, wenn die PWA installiert ist; für ein Tracking-Tool kaum nötig.
- **Multi-Sport** → Nicht als USP gewählt, aber Eishockey/Handball-Hallen zählen bei vielen Hoppern mit. Ein `sport`-Feld im Datenmodell von Anfang an kostet nichts und hält die Tür offen. Einverstanden?

## 5. Meine neuen Vorschläge (über Futbology hinaus)
- **Offline-first** als harte Anforderung, nicht als Nachgedanke
- **„Neuer Ground!“-Erkennung** beim Erfassen inkl. kleinem Erfolgsmoment
- **Ground-Steckbrief** mit persönlichen Bewertungen: Stimmung, Bratwurst, Bierpreis, Sicht, Erreichbarkeit
- **Distanz-Ranking** – weitester Ground, nächster unbesuchter Ground zu Hause
- **„Unbesuchte Grounds in der Nähe“-Karte** aus OSM – motiviert und braucht keinerlei Spieldaten
- **Saison-Logik** (Juli–Juni) statt Kalenderjahr für Statistiken, beides umschaltbar

---

## 6. Projektstruktur (geplant)
```
/src
  /features/visits     (Erfassen, Liste, Detail)
  /features/grounds    (Karte, Nähe-Suche, Steckbrief)
  /features/stats      (Statistiken, Challenges)
  /features/import     (CSV)
  /lib/db              (Dexie-Schema, Sync-Queue)
  /lib/supabase        (Client, generierte Typen)
/supabase
  /migrations          (SQL: Tabellen, PostGIS, RLS)
  /functions           (sync-fixtures, osm-ground-import)
```
Row Level Security von Anfang an: Nutzer sehen nur eigene `visits`; `grounds/clubs/matches` sind geteilt lesbar.

## 7. Verifikation
- `npm run dev` + Playwright mit Mobile-Emulation (iPhone): Spiel offline erfassen → online gehen → Sync prüfen
- Lighthouse PWA-Check (installierbar, Offline-Seite)
- SQL-Tests für Hopping-Regeln (gleiche Besuchsdaten, unterschiedliche Regeln → erwartete Ground-Zahl)
- Nähe-Suche gegen bekannte Koordinaten prüfen (z.B. 5 km um einen bekannten Platz)
- CSV-Roundtrip: exportieren → in leeren Account importieren → Statistik identisch

## 8. Erster Umsetzungsschritt nach Freigabe
Vite/React/PWA-Grundgerüst + Supabase-Schema (Migrationen für grounds, clubs, matches, visits inkl. PostGIS & RLS) + OSM-Import für eine Testregion + Quick-Add-Flow für Amateurspiele.
