# Project: Polindra Campus Quest (3D Smart Campus RPG)

## Tech Stack (WAJIB DIPATUHI)
- Frontend: React + Vite + TypeScript + Tailwind CSS
- 3D Map Engine: MapLibre GL JS (Open Source, TIDAK pakai Mapbox berbayar / API key Mapbox)
- Geospatial Helper: @turf/turf
- State Management: Zustand (ringan untuk state game, quest, XP, dan chat)
- Backend (Fase lanjut): Python FastAPI + Supabase (PostgreSQL + pgvector) + Gemini API

## Aturan Arsitektur Penting
1. Pisahkan logika MapLibre GL JS ke dalam custom hook/service tersendiri agar tidak terjadi re-render/re-init map setiap kali state UI React berubah.
2. Semua HUD game (XP bar, daftar quest, dialog NPC, chat AI) HARUS dibuat sebagai komponen React HTML overlay di atas kanvas map, BUKAN digambar di dalam kanvas.
3. Algoritma A* pathfinding harus ditulis sebagai pure TypeScript function di `src/utils/astar.ts` (tanpa ketergantungan React/UI) agar mudah diuji dan dijelaskan.
4. Data gedung dan jaringan jalan disimpan terpisah di folder `public/data/` dalam format GeoJSON standar.
5. Gunakan bahasa Indonesia yang natural dan ramah mahasiswa untuk seluruh teks UI.