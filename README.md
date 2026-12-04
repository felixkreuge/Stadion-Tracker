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

## Datenquellen für Spiele
| Quelle | Wofür | Ligen |
|---|---|---|
| OpenLigaDB (gratis) | laufende Saison, nächtlich 04:17 UTC | BL1–3, DFB-Pokal, CL, EL, ECL, Regionalliga Nord + Nordost |
| API-Football (Free) | Saisons 2022–2024 nachtragen | zusätzlich Regionalliga Bayern, Südwest, West |

Regionalliga Bayern/Südwest/West der laufenden Saison: manuell erfassen.
Supabase-Helfer: `scripts/supabase.sh` (sql, migrate, deploy).

## Noch offen (nächste Schritte)
- Migrationen 0005/0006 + `sync-openligadb` einspielen, Backfill 2024 für Heim-Grounds
- CSV-Import/Export
- Hopping-Regeln, Challenges, Ground-Historie (Phase 2)

Kartendaten © OpenStreetMap-Mitwirkende.
