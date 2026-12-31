"""Skrip seeding 12 dokumen pengetahuan kampus Polindra ke Supabase pgvector."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

# Pastikan backend/ ada di sys.path saat dijalankan dari root proyek.
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import BUILDINGS_CATALOG, chunk_text, embed_text, get_supabase_client  # noqa: E402

SEED_DOCUMENTS: list[dict[str, str | None]] = [
    {
        "source_title": "Layanan BAAK: Surat Aktif Kuliah & KRS",
        "building_id": "gedung-direktorat",
        "content_text": (
            "Pengurusan surat keterangan aktif kuliah, perbaikan KRS, dan transkrip nilai "
            "dilayani di loket BAAK lantai 1 Gedung Direktorat / BAAK. Layanan buka Senin "
            "sampai Jumat pukul 08.00–15.30 WIB (istirahat 12.00–13.00). Siapkan NIM, KTM, "
            "dan formulir permohonan dari portal akademik agar proses selesai dalam 1–2 hari kerja."
        ),
    },
    {
        "source_title": "Layanan BAAK: KTM, Beasiswa & Legalisir",
        "building_id": "gedung-direktorat",
        "content_text": (
            "Informasi beasiswa KIP-Kuliah, penggantian KTM hilang, serta legalisir dokumen "
            "akademik berada di bagian kemahasiswaan Gedung Direktorat / BAAK. Mahasiswa yang "
            "kehilangan KTM wajib membawa surat keterangan kehilangan dari kepolisian sebelum "
            "mengajukan cetak ulang di loket administrasi."
        ),
    },
    {
        "source_title": "Fasilitas & Aturan Laboratorium Teknik Informatika",
        "building_id": "gedung-teknik-informatika",
        "content_text": (
            "Gedung Teknik Informatika memiliki laboratorium pemrograman, jaringan komputer, "
            "basis data, dan kecerdasan buatan. Jam praktikum mengikuti jadwal akademik "
            "Senin–Jumat pukul 07.30–16.30 WIB. Mahasiswa dilarang membawa makanan/minuman "
            "terbuka ke ruang lab dan wajib logout akun serta merapikan kursi sebelum keluar."
        ),
    },
    {
        "source_title": "Zona Smart Campus & Riset TI Polindra",
        "building_id": "gedung-teknik-informatika",
        "content_text": (
            "Mahasiswa Jurusan Teknik Informatika aktif mengerjakan proyek aplikasi web, "
            "mobile, IoT, dan kecerdasan buatan untuk mendukung digitalisasi kampus Polindra. "
            "Konsultasi asisten lab atau dosen pembimbing tugas akhir dilakukan pada jam kerja "
            "di ruang dosen lantai 2 Gedung Teknik Informatika."
        ),
    },
    {
        "source_title": "Workshop Teknik Pendingin dan Tata Udara (TPTU)",
        "building_id": "gedung-teknik-tptu",
        "content_text": (
            "Gedung Teknik TPTU menjadi pusat perkuliahan dan praktik sistem refrigerasi, "
            "tata udara (HVAC), serta perawatan unit pendingin industri. Sebelum masuk ruang "
            "praktik, mahasiswa wajib memakai wearpack, sepatu safety, dan mengikuti arahan "
            "instruktur laboratorium."
        ),
    },
    {
        "source_title": "Bengkel Manufaktur & K3 Teknik Mesin",
        "building_id": "gedung-teknik-mesin",
        "content_text": (
            "Gedung Teknik Mesin dilengkapi workshop bubut, frais, pengelasan, dan perancangan "
            "manufaktur. Keselamatan dan Kesehatan Kerja (K3) wajib dipatuhi: gunakan APD "
            "lengkap seperti kacamata pelindung, wearpack, dan sepatu safety, serta dilarang "
            "mengoperasikan mesin tanpa izin dosen atau teknisi bengkel."
        ),
    },
    {
        "source_title": "Ruang Praktik & Simulasi Gedung Kesehatan",
        "building_id": "gedung-kesehatan",
        "content_text": (
            "Gedung Kesehatan menaungi kegiatan kuliah dan laboratorium simulasi praktik "
            "keperawatan bagi mahasiswa jurusan kesehatan Polindra. Ruang simulasi menyerupai "
            "fasilitas klinik sehingga mahasiswa wajib menjaga kebersihan, sterilitas alat, "
            "dan mengenakan seragam praktik lengkap."
        ),
    },
    {
        "source_title": "Organisasi Mahasiswa & UKM di Student Center",
        "building_id": "student-center",
        "content_text": (
            "Student Center (GSC) adalah pusat kegiatan kemahasiswaan Polindra. Di gedung ini "
            "terdapat sekretariat BEM, Himpunan Mahasiswa (Hima), serta berbagai Unit Kegiatan "
            "Mahasiswa (UKM) di bidang olahraga, seni, kerohanian, jurnalistik, dan riset "
            "teknologi. Mahasiswa baru dapat mendaftar UKM saat masa open recruitment."
        ),
    },
    {
        "source_title": "Peminjaman Ruang Kegiatan Student Center",
        "building_id": "student-center",
        "content_text": (
            "Peminjaman aula atau ruang rapat di Student Center untuk seminar, rapat ormawa, "
            "dan acara kampus wajib diajukan minimal 7 hari sebelumnya dengan melampirkan "
            "proposal kegiatan dan surat izin yang disetujui pembina atau bagian kemahasiswaan "
            "di Gedung Direktorat / BAAK."
        ),
    },
    {
        "source_title": "Jam Buka Kantin Polindra & Budaya Kampus Hijau",
        "building_id": "kantin-polindra",
        "content_text": (
            "Kantin Polindra buka setiap Senin–Sabtu pukul 07.00–16.30 WIB dan menyediakan "
            "berbagai pilihan makanan berat, camilan, serta minuman dengan harga ramah mahasiswa. "
            "Untuk mendukung gerakan Kampus Hijau, biasakan membawa tumbler sendiri dan buang "
            "sampah sesuai kategori organik dan anorganik."
        ),
    },
    {
        "source_title": "Lokasi Musola & Fasilitas Ibadah Kampus",
        "building_id": "musola",
        "content_text": (
            "Musola Polindra terletak di area depan kampus dekat gerbang utama sehingga mudah "
            "dijangkau oleh mahasiswa, dosen, dan tamu. Tersedia tempat wudhu terpisah putra "
            "dan putri, mukena, serta sajadah. Harap menjaga ketenangan dan merapikan kembali "
            "perlengkapan ibadah setelah digunakan."
        ),
    },
    {
        "source_title": "Tips Navigasi & Rute Teduh Kampus Polindra",
        "building_id": None,
        "content_text": (
            "Untuk berpindah antar gedung di Polindra dengan nyaman saat siang hari di Indramayu, "
            "gunakan mode rute Teduh pada Navigasi Cerdas A*. Jalur koridor teduh di sisi utara "
            "belakang Direktorat dan area pepohonan barat lebih rindang meskipun sedikit lebih "
            "jauh dibanding rute Tercepat."
        ),
    },
]


def seed(reset: bool = False) -> None:
    sb = get_supabase_client()

    if reset:
        print("Menghapus data lama di knowledge_chunks...")
        sb.table("knowledge_chunks").delete().gt("id", 0).execute()

    existing_res = sb.table("knowledge_chunks").select("source_title").execute()
    existing_titles = {
        str(row.get("source_title"))
        for row in (existing_res.data or [])
        if row.get("source_title")
    }

    inserted_total = 0
    skipped_total = 0

    for doc in SEED_DOCUMENTS:
        title = str(doc["source_title"])
        building_id = doc["building_id"]
        if building_id is not None and building_id not in BUILDINGS_CATALOG:
            raise ValueError(
                f"building_id '{building_id}' pada '{title}' tidak cocok dengan GeoJSON!"
            )

        if not reset and title in existing_titles:
            print(f"[SKIP] {title} (sudah ada)")
            skipped_total += 1
            continue

        chunks = chunk_text(str(doc["content_text"]), max_chars=400)
        rows: list[dict[str, Any]] = []
        for part in chunks:
            rows.append(
                {
                    "source_title": title,
                    "building_id": building_id,
                    "content_text": part,
                    "embedding": embed_text(part),
                }
            )

        sb.table("knowledge_chunks").insert(rows).execute()
        inserted_total += len(rows)
        print(f"[OK]   {title} ({len(rows)} chunk, building={building_id or 'umum'})")

    print(
        f"\nSelesai seeding: {inserted_total} chunk ditambahkan, {skipped_total} dokumen dilewati."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed knowledge base Polindra ke Supabase.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Kosongkan tabel knowledge_chunks terlebih dahulu sebelum seeding.",
    )
    args = parser.parse_args()
    seed(reset=args.reset)
