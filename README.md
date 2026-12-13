<div dir="rtl">

# IB Hero

משחק קצב בסגנון גיטרה, בעברית. שירים חופשיים מ-Internet Archive ומ-ccMixter, קבצים מהמכשיר (התווים נוצרים אוטומטית במכשיר), 5 שירי בית מקוריים, ומצב גיטרה אמיתית מול המיקרופון.

- **דף הורדה:** https://israelb014.github.io/ib-hero/
- **שחק בדפדפן:** https://israelb014.github.io/ib-hero/play/

## פיתוח

```bash
npm ci
npm run dev          # http://localhost:4330/ib-hero/play/
npm test             # בדיקות יחידה (מחולל תווים, ניקוד, חלונות תזמון, שירי הבית)
npm run build        # dist (אתר) + dist-app (Electron / Capacitor)
npm run e2e          # בדיקת קצה לקצה על build הדפדפן
node scripts/shots.mjs shots/tour   # צילומי מסך של כל המסכים
npm run songs        # רינדור שירי הבית (Tone.js) ל-public/songs
npm run icons        # אייקונים מהלוגו
```

## גרסה

הגרסה נמצאת רק ב-`package.json`. שחרור: מעלים גרסה, דוחפים תג `vX.Y.Z`, וה-workflow בונה אתר, Windows, Linux, Android ומצרף לשחרור בשמות קבועים:
`IB-Hero-Setup.exe`, `IB-Hero.AppImage`, `IB-Hero.deb`, `IB-Hero.apk`.

## קרדיט

שירים חיצוניים שייכים ליוצריהם ומוצגים לפי רישיון Creative Commons שלהם, עם שם האמן וקישור למקור.

</div>
