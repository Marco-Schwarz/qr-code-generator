# QR Studio

QR Studio erstellt QR-Codes für URLs und Freitext direkt im Browser. Farben, Punkt- und Eckformen, Logo, Außenrand, Fehlerkorrektur und Ausgabegröße sind einstellbar. Die Vorschau prüft den erzeugten Code lokal und meldet häufige Probleme mit Kontrast, Rand und Logo.

- [Anwendung auf GitHub Pages öffnen](https://marco-schwarz.github.io/qr-code-generator/) (nach der Veröffentlichung)
- Die Oberfläche passt sich an Desktop- und Mobilansichten an. Einstellungen werden im Browser gespeichert.

## Installation und Start

Vorausgesetzt wird Node.js 24 LTS mit npm. Unter PowerShell die folgenden Befehle im Projektordner ausführen.

```powershell
npm.cmd ci
npm.cmd run dev
```

Die im Terminal angezeigte lokale Adresse im Browser öffnen. Auf macOS und Linux `npm` verwenden.

Den Produktionsstand erzeugen und lokal öffnen.

```powershell
npm.cmd run build
npm.cmd run preview
```

Der Build liegt in `dist/`. Vite zeigt die Vorschau unter dem Basispfad `/qr-code-generator/` an, den auch GitHub Pages verwendet.

## Export für Bildschirm und Druck

- **PNG** exportiert eine quadratische Datei mit 256 bis 4.096 Pixeln je Seite. Die Druckgröße bestimmt die eingebettete Pixeldichte. Druckprogramme können die resultierende Größe beim Import überschreiben oder die Metadaten ignorieren.
- **SVG** enthält den QR-Code als skalierbare Vektorgrafik mit der eingestellten Druckgröße in Millimetern. SVG-Logos bleiben Vektorgrafiken. Der PNG-Export rasterisiert sie in der gewählten Ausgabeauflösung.
- Beide Formate übernehmen die Transparenz und dasselbe Design aus der Vorschau. Das Schachbrett ist eine Vorschauhilfe.
- Rasterlogos aus PNG, JPEG oder WebP mit höchstens 10 MB werden lokal als PNG mit höchstens 512 Pixeln an der längsten Seite eingebettet.
- SVG-Logos bis 1 MB unterstützen statische Vektorformen, Verläufe, Masken und einfache Inline-Formatierung. Skripte, externe Referenzen, Stylesheets, Animationen und eingebettete Bilder werden entfernt. Für Logos mit komplexer Gestaltung empfiehlt sich der Export der sichtbaren Formen als Pfade.
- Bei Transparenz stehen Weiß, Schwarz, Schachbrett und eine eigene HEX-Farbe für die Vorschau zur Wahl. Die lokale Scanprüfung dekodiert den QR-Code auf der gewählten Farbe und weist Weiß und Schwarz separat aus. Beim Schachbrett verwendet sie Weiß als Prüffarbe. Beide Exportformate behalten ihre Transparenz.
- Für Druckprodukte vor der Freigabe auf dem vorgesehenen Material und mit einem echten Scanner testen.

## Prüfungen

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Die Browser-Funktionstests verwenden lokal standardmäßig installiertes Google Chrome. Für einen anderen Chromium-Browser kann `QR_TEST_CHROMIUM` auf dessen ausführbare Datei zeigen. Nach dem Build lassen sich alle Tests gegen die Produktionsvorschau ausführen.

```powershell
$env:QR_TEST_PREVIEW = '1'
npm.cmd test
Remove-Item Env:QR_TEST_PREVIEW
```

GitHub Actions führt die Browser-Tests mit dem von Playwright bereitgestellten Chromium gegen den Produktionsbuild aus. Nach erfolgreicher CI kann der Workflow `dist/` von `main` aus über GitHub Pages veröffentlichen.

## Datenschutz

GitHub Pages liefert die statischen Dateien der Anwendung aus. QR-Inhalte, Logos und Einstellungen verarbeitet die Anwendung direkt im Browser und speichert sie im lokalen Browserspeicher. **Zurücksetzen** stellt die Standardwerte wieder her und entfernt das gespeicherte Logo. Für Erstellung, Scanprüfung und Export sind weder externe APIs noch CDN-Ressourcen, Trackingdienste oder ein Benutzerkonto erforderlich.

## Technologien

- React und TypeScript bilden die Oberfläche, Vite startet die Entwicklungsumgebung und erstellt den statischen Produktionsbuild.
- `qr-code-styling` erzeugt die gestaltete SVG-Grafik.
- `qrcode-generator` ermittelt die Modulzahl des Byte-kodierten Inhalts für den Außenrand.
- `jsqr` prüft die Scanbarkeit lokal.
- `lucide-react` liefert die Symbole der Oberfläche.
- `playwright-core` führt die Browser-Funktionstests aus und wird nur für die Entwicklung benötigt.

## Lizenz

[MIT-Lizenz](LICENSE), Copyright 2026 Marco Schwarz.
