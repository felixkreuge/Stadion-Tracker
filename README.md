# Stadion-Tracker

Groundhopping-Tagebuch als Mobile Web App (PWA) – für Profi- **und** Amateurfußball, offline-first.
Der vollständige Plan inkl. Roadmap und offener Diskussionspunkte steht in [docs/PLAN.md](docs/PLAN.md).

## Stand (Phase 1, erster Schritt)
- Amateurspiel-Quick-Add: Grounds in der Nähe per GPS, neuen Ground am Standort anlegen, Teams mit Autocomplete, „Neuer Ground!“-Erkennung
- Spieleliste, Grounds-Liste + Karte (MapLibre/OpenFreeMap), Basis-Statistik mit Saison-Logik (Juli–Juni)
- Offline: alle Daten in IndexedDB (Dexie), Änderungen landen in einer Outbox und werden zu Supabase synchronisiert, sobald online + angemeldet
- Supabase-Schema mit PostGIS, RLS und Nähe-Suche (`supabase/migrations/0001_init.sql`)
- Edge Function `osm-ground-import`: Stadien/Fußballplätze aus OpenStreetMap für eine Bounding Box importieren

## Starten
```bash
npm install
npm run dev
```
Ohne Konfiguration läuft die App im lokalen Modus (Daten nur auf dem Gerät).
Für Sync `.env.example` nach `.env.local` kopieren und Supabase-URL + Publishable Key eintragen,
dann die Migration im Supabase-Projekt anwenden.

## Noch offen (nächste Schritte)
- `sync-fixtures`: nächtlicher Import Bundesliga bis Regionalliga über API-Football
- Spiel-Suche für importierte Spiele (Datum/Verein/Liga)
- Pull-Sync (Daten von Supabase auf ein neues Gerät laden), CSV-Import/Export
- Hopping-Regeln, Challenges, Ground-Historie (Phase 2)

Kartendaten © OpenStreetMap-Mitwirkende.
