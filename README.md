# Colruyt Kassabon OCR

Laad een foto van een Colruyt kassabon op en download automatisch een `.csv`-bestand met alle artikelen, hoeveelheden en prijzen.

## Wat doet het?

1. Je sleept of kiest een foto van een kassabon (JPG, PNG, WebP)
2. Op **mobiel** kun je ook meteen een foto nemen via de camera
3. De afbeelding wordt via de **Groq API** (Llama 4 Scout vision-model) uitgelezen
4. Alle artikelen, gewichtsartikelen, prijzen en totalen worden herkend
5. Je downloadt een puntkomma-gescheiden `.csv` die je direct in Excel (NL/BE) kunt openen

## Vereisten

- [Node.js](https://nodejs.org/) v18 of hoger
- Een gratis [Groq API-sleutel](https://console.groq.com/)

## Installatie

```bash
# 1. Kloon of kopieer de map
cd colruyt-ocr

# 2. Installeer afhankelijkheden
npm install

# 3. Maak een .env-bestand aan op basis van het voorbeeld
cp .env.example .env
```

Vul daarna je Groq API-sleutel in in `.env`:

```
GROQ_API_KEY=gsk_...
PORT=3000
```

## Starten

```bash
npm start
```

Open vervolgens [http://localhost:3000](http://localhost:3000) in je browser.

Gebruik `npm run dev` voor automatisch herstarten bij bestandswijzigingen (vereist Node.js v18+).

## CSV-formaat

Het gedownloade bestand gebruikt **puntkomma** als scheidingsteken en **komma** als decimaalteken (Belgische/Nederlandse instelling). Het kan direct worden geopend in Microsoft Excel via *Gegevens → Uit tekst/CSV*.

| Kolom | Voorbeeld |
|---|---|
| Datum | 30/03/2026 |
| Winkel | HAD LIDEBERG |
| Kassabon Nr | 1260.2 |
| Art.Nr | 15882 |
| Benaming | IPRO pudding vanille 200g |
| Hoeveelheid | 2 |
| Eenheid | stuks |
| Eenheidsprijs (€) | 2,39 |
| Bedrag (€) | 4,78 |

## Technische stack

| Laag | Technologie |
|---|---|
| Backend | Node.js + Express |
| AI / OCR | Groq API — `meta-llama/llama-4-scout-17b-16e-instruct` |
| Bestandsupload | Multer (geheugenopslag, max 20 MB) |
| Beveiliging | Helmet (security headers) + express-rate-limit |
| Frontend | Vanilla HTML/CSS/JS — huisstijl gebaseerd op [colruyt-prijzen.nasaj.be](https://colruyt-prijzen.nasaj.be/) |

## Beveiliging

- **Rate limiting**: maximaal 20 verzoeken per IP per 15 minuten
- **Helmet**: strenge HTTP-beveiligingsheaders (CSP, X-Frame-Options, …)
- **Bestandsvalidatie**: alleen `image/jpeg`, `image/png`, `image/webp` en `image/gif` worden geaccepteerd
- **Geen opslag**: afbeeldingen worden enkel in het geheugen verwerkt en nooit op schijf opgeslagen
- **Geen logging van inhoud**: bestandsnamen worden gesaneerd voor gebruik in foutmeldingen

## Disclaimer

Deze applicatie is niet gelieerd aan Colruyt of Colruyt Group. Controleer de resultaten altijd voor gebruik.
