# EcoGuard AHU Monitoring System

Sistem monitoring AHU (Air Handling Unit) dengan fitur deteksi anomali real-time dan notifikasi.

## 🚀 Persiapan Lokal (VS Code)

0.  **Prasyarat**: Pastikan Anda telah menginstal [Node.js](https://nodejs.org/) (versi LTS direkomendasikan). Setelah instalasi, restart VS Code Anda.
1.  **Clone atau Unduh** project ini ke direktori lokal Anda.
2.  **Buka Folder**: Pastikan Anda membuka folder `PARAS.CO` langsung di VS Code (klik File > Open Folder > pilih folder `PARAS.CO`).
3.  **Install Ekstensi**: VS Code akan menyarankan instalasi ekstensi (ESLint, Prettier, Tailwind). Instal semuanya untuk pengalaman terbaik.
4.  **Jalankan Install**: Buka terminal di VS Code (`Ctrl + ` atau `Cmd + `), lalu ketik:
    ```bash
    npm install
    ```

## 🛠️ Solusi Error di VS Code
Jika di VS Code masih ada garis merah atau peringatan kuning:

1.  **Hapus baseUrl**: Saya sudah menghapus `baseUrl` dari `tsconfig.json` karena itu sudah usang (deprecated) di versi baru.
2.  **Gunakan Path Relatif**: Jika Anda menambah alias baru di `paths`, pastikan diawali dengan `./` (contoh: `"@/*": ["./src/*"]`).
3.  **Reload Window (WAJIB)**: Jika masih merah, tekan `Ctrl + Shift + P` (Windows) atau `Cmd + Shift + P` (Mac), ketik **Developer: Reload Window**, lalu Enter. Ini akan me-refresh semua error di VS Code.
4.  **Cek node_modules**: Jika ada error "Module not found", pastikan sudah jalankan `npm install`.
5.  **Pilih Versi TypeScript**: Tekan `Ctrl + Shift + P`, ketik **TypeScript: Select TypeScript Version**, pilih **Use Workspace Version**.

## 🚀 Cara Menjalankan Aplikasi
1.  Buka terminal, ketik:
    ```bash
    npm run dev
    ```
2.  Klik link yang muncul (biasanya `http://localhost:3000`) untuk melihat aplikasi.

## 📁 Struktur Proyek
- `/src/App.tsx`: UI Utama dan logika monitoring.
- `/src/services/`: Logika alarm dan notifikasi.
- `/src/components/`: Komponen UI modular.
- `/public/sw.js`: Service Worker untuk notifikasi.

## 💡 Fitur
- Monitoring anomali AHU real-time.
- Notifikasi push untuk peringatan bahaya.
- Visualisasi statistik 24 jam.
- Desain modern dengan Tailwind CSS.
