# OmborXona Pro — Do'kon va Ombor Boshqaruv Platformasi

To'liq ishlaydigan omborxona va do'kon mahsulotlarini boshqarish tizimi (Backend: Node.js + Express + SQLite, Frontend: Dark/Light theme + O'zbekcha/Ruscha til).

## Imkoniyatlar
- **Autentifikatsiya**: Login va parol bilan kirish, ro'yxatdan o'tish, parolni o'zgartirish (scrypt + JWT).
- **Ombor qoldig'i**: Har bir mahsulot bo'yicha qancha qolgani, minimal zaxira chegarasi, kam qolgan va tugagan mahsulotlar nazorati.
- **Muddat va avtomatik chegirmalar**: Muddati o'tgan va tugashiga oz qolgan mahsulotlarni aniqlash, avtomatik chegirma foizini taklif qilish (`-15%`, `-30%`, `-50%`, `-70%`) va 1 bosish bilan qo'llash yoki hisobdan chiqarish.
- **Kunlik top sotuvlar**: Kuniga qaysi mahsulot ko'proq sotilayotgani bo'yicha reyting, tushum va toifalar kesimida tahlil.
- **Kirim-Chiqim**: Omborga kirim qilish, sotuv/hisobdan chiqarish (tranzaksiyalar atomar tarzda qoldiqni yangilaydi), CSV eksport.
- **Dizayn va til**: Oq / Qora fonlar (`Light / Dark`), `O'zbekcha / Русский` tillarini bir zumda almashtirish.

## Ishga tushirish
1. Terminalda ushbu papkaga kiring:
   ```bash
   cd ombor-platforma
   npm install
   npm start
   ```
   Yoki Windows'da `start.bat` faylini ikki marta bosing.
2. Brauzerda oching: `http://localhost:3050`
3. Tayyor kirish ma'lumotlari:
   - Login: `admin`, Parol: `admin123`
   - Login: `omborchi`, Parol: `ombor123`
