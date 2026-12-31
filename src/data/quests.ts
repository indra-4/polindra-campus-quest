import type { QuestDefinition } from '../types/campus';

export const ORIENTATION_QUESTS: QuestDefinition[] = [
  {
    id: 'quest-1-direktorat',
    order: 1,
    targetBuildingId: 'gedung-direktorat',
    title: 'Lapor Diri & Layanan Akademik',
    npcName: 'Bu Sari',
    npcRole: 'Staf BAAK Polindra',
    npcAvatarEmoji: '👩‍💼',
    dialogues: [
      'Selamat datang di Politeknik Negeri Indramayu! Gedung Direktorat / BAAK ini adalah pusat layanan administrasi utama kampus.',
      'Di sini kamu bisa mengurus KRS, kartu tanda mahasiswa (KTM), surat aktif kuliah, hingga informasi jadwal akademik.',
      'Sebelum lanjut keliling kampus, yuk jawab satu kuis singkat biar makin paham layanan di sini!',
    ],
    quiz: {
      question: 'Layanan mana yang diurus di Gedung Direktorat / BAAK?',
      options: [
        'Pengurusan KTM, surat aktif kuliah, dan administrasi akademik',
        'Peminjaman alat bubut dan praktik pengelasan',
        'Pemesanan makanan dan minuman istirahat',
      ],
      correctIndex: 0,
      explanation:
        'Benar! BAAK melayani kebutuhan administrasi akademik dan kemahasiswaan seperti KRS, KTM, dan surat keterangan resmi.',
    },
    xpReward: 100,
    pointReward: 200,
    badgeName: 'Warga Resmi Polindra',
  },
  {
    id: 'quest-2-gsc',
    order: 2,
    targetBuildingId: 'student-center',
    title: 'Kenali Ormawa & Fasilitas Mahasiswa',
    npcName: 'Kak Raka',
    npcRole: 'Pengurus BEM Polindra',
    npcAvatarEmoji: '🧑‍🤝‍🧑',
    dialogues: [
      'Halo Maba! Selamat datang di Student Center (GSC), rumah besarnya seluruh kegiatan mahasiswa Polindra.',
      'Di sini ada ruang sekretariat BEM, Hima, dan berbagai UKM mulai dari olahraga, seni, hingga riset teknologi.',
      'Ikut organisasi bikin kuliah nggak cuma soal tugas, tapi juga memperluas relasi dan soft skill!',
    ],
    quiz: {
      question: 'Apa manfaat utama aktif di Ormawa atau UKM di Student Center?',
      options: [
        'Menghindari kewajiban menghadiri kuliah teori',
        'Mengembangkan kepemimpinan, relasi, dan minat bakat di luar kelas',
        'Mendapatkan nilai ujian otomatis tanpa belajar',
      ],
      correctIndex: 1,
      explanation:
        'Mantap! Ormawa dan UKM menjadi wadah mengasah komunikasi, kerja tim, kepemimpinan, serta hobi positif selama kuliah.',
    },
    xpReward: 120,
    pointReward: 250,
    badgeName: 'Aktivis Kampus Muda',
  },
  {
    id: 'quest-3-ti',
    order: 3,
    targetBuildingId: 'gedung-teknik-informatika',
    title: 'Eksplorasi Lab & Zona Smart Campus',
    npcName: 'Dimas',
    npcRole: 'Asisten Lab Teknik Informatika',
    npcAvatarEmoji: '🧑‍💻',
    dialogues: [
      'Selamat datang di Gedung Teknik Informatika! Di sinilah berbagai praktikum pemrograman, jaringan komputer, dan kecerdasan buatan berlangsung.',
      'Sebagai kampus vokasi berbasis digital, seluruh mahasiswa didorong memanfaatkan sistem akademik daring secara bijak.',
      'Jaga selalu kebersihan ruang lab dan patuhi etika penggunaan komputer serta jaringan kampus ya!',
    ],
    quiz: {
      question: 'Kebiasaan mana yang paling tepat saat menggunakan laboratorium komputer kampus?',
      options: [
        'Membawa minuman terbuka di samping keyboard agar praktis',
        'Membiarkan akun login tetap terbuka setelah selesai praktikum',
        'Menjaga kerapian meja, tidak membawa makanan/minuman, dan logout sebelum keluar',
      ],
      correctIndex: 2,
      explanation:
        'Tepat sekali! Disiplin menjaga perangkat dan keamanan akun membantu seluruh mahasiswa belajar nyaman di laboratorium.',
    },
    xpReward: 140,
    pointReward: 300,
    badgeName: 'Digital Explorer',
  },
  {
    id: 'quest-4-mesin',
    order: 4,
    targetBuildingId: 'gedung-teknik-mesin',
    title: 'Tur Lintas Jurusan & K3 Praktik',
    npcName: 'Pak Hendra',
    npcRole: 'Teknisi Workshop Teknik Mesin',
    npcAvatarEmoji: '👷',
    dialogues: [
      'Salam teknik! Ini adalah area Gedung Teknik Mesin tempat mahasiswa belajar manufaktur, perancangan, dan permesinan langsung di bengkel.',
      'Di semua area praktik vokasi Polindra, keselamatan dan kesehatan kerja (K3) selalu jadi prioritas nomor satu.',
      'Mengenal jurusan lain juga penting karena banyak proyek kampus yang sifatnya kolaborasi lintas disiplin!',
    ],
    quiz: {
      question: 'Apa hal terpenting sebelum memasuki area workshop atau bengkel praktik?',
      options: [
        'Menggunakan APD (Alat Pelindung Diri) sesuai prosedur K3',
        'Langsung menyalakan mesin tanpa membaca instruksi',
        'Memakai sandal jepit agar lebih cepat bergerak',
      ],
      correctIndex: 0,
      explanation:
        'Bagus! Menggunakan APD seperti wearpack, sepatu safety, dan kacamata pelindung wajib untuk mencegah cedera di bengkel.',
    },
    xpReward: 140,
    pointReward: 300,
    badgeName: 'Sahabat K3 Vokasi',
  },
  {
    id: 'quest-5-kantin',
    order: 5,
    targetBuildingId: 'kantin-polindra',
    title: 'Etika Kampus Hijau & Istirahat',
    npcName: 'Nadia',
    npcRole: 'Duta Kampus Hijau',
    npcAvatarEmoji: '🌱',
    dialogues: [
      'Hore, kamu sampai di pos orientasi terakhir: Kantin Polindra! Tempat favorit buat isi ulang tenaga di sela jadwal kuliah.',
      'Sebagai bagian dari gerakan Smart & Green Campus, kita membiasakan buang sampah sesuai jenisnya dan membawa tumbler sendiri.',
      'Selesaikan kuis terakhir ini untuk mengklaim Sertifikat Orientasi Digital Polindra kamu!',
    ],
    quiz: {
      question: 'Langkah sederhana apa yang mendukung budaya Kampus Hijau di area kantin?',
      options: [
        'Meninggalkan bungkus plastik di meja karena ada petugas kebersihan',
        'Membawa tumbler/wadah guna ulang dan memilah sampah pada tempatnya',
        'Membuang sisa makanan dan botol plastik dalam satu kantong sembarangan',
      ],
      correctIndex: 1,
      explanation:
        'Keren! Membawa wadah guna ulang dan memilah sampah mengurangi limbah plastik serta menjaga kenyamanan kampus bersama.',
    },
    xpReward: 150,
    pointReward: 350,
    badgeName: 'Pejuang Kampus Hijau',
  },
];

export function getQuestById(questId: string | null): QuestDefinition | null {
  if (!questId) return null;
  return ORIENTATION_QUESTS.find((q) => q.id === questId) ?? null;
}

export function getQuestByBuildingId(buildingId: string): QuestDefinition | null {
  return ORIENTATION_QUESTS.find((q) => q.targetBuildingId === buildingId) ?? null;
}
