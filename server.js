const express = require('express');
const multer = require('multer');
const Groq = require('groq-sdk');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

if (!process.env.GROQ_API_KEY) {
  console.error('Fout: GROQ_API_KEY ontbreekt in .env');
  process.exit(1);
}

const app = express();

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
}));

// Rate limiting: max 20 uploads per 15 minuten per IP
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Te veel verzoeken. Probeer het over 15 minuten opnieuw.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024,  // 20 MB per bestand
    files: 10,                    // max 10 bestanden per request
    fields: 0,                    // geen extra form fields verwacht
  },
});

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

app.use(express.static('public'));
// Geen express.json() nodig — we ontvangen alleen multipart uploads

const RECEIPT_PROMPT = `Analyseer deze Colruyt kassabon foto en extraheer ALLE gegevens nauwkeurig.

Geef ENKEL geldige JSON terug zonder markdown of andere tekst:

{
  "winkel": {
    "naam": "naam van de winkel (bv. HAD LIDEBERG)",
    "adres": "adres indien zichtbaar of null",
    "datum": "DD/MM/YYYY formaat",
    "tijd": "HH:MM formaat",
    "kassabonNr": "kassabon/ticket nummer als string"
  },
  "artikelen": [
    {
      "artNr": "artikelnummer als string",
      "benaming": "volledige productnaam",
      "hoeveelheid": 1,
      "eenheid": "stuks",
      "eenheidsprijs": 0.00,
      "bedrag": 0.00
    }
  ],
  "totalen": {
    "subtotaal": 0.00,
    "korting": 0.00,
    "totaal": 0.00
  }
}

Regels:
- Gebruik PUNTEN als decimaalteken (1.99 niet 1,99)
- Gewichtsartikelen (GEWICHTSARTIKELEN / EUR/kg sectie): gebruik gewicht in kg als hoeveelheid, "kg" als eenheid, prijs per kg als eenheidsprijs
- Normale artikelen: gebruik aantal stuks als hoeveelheid, "stuks" als eenheid
- Als een waarde niet leesbaar is, gebruik null
- Neem ALLE artikelen mee, ook promotie-artikelen
- artNr is altijd een string (mag null zijn als niet zichtbaar)
- Korting is positief getal (de besparing), 0 als geen korting`;

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

async function parseReceipt(imageBuffer, mediaType) {
  const base64Image = imageBuffer.toString('base64');

  const response = await groq.chat.completions.create({
    model: 'meta-llama/llama-4-scout-17b-16e-instruct',
    max_tokens: 4096,
    temperature: 0.1,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'image_url',
          image_url: { url: `data:${mediaType};base64,${base64Image}` }
        },
        { type: 'text', text: RECEIPT_PROMPT }
      ]
    }]
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error('Geen antwoord van AI');

  let jsonText = content.trim();
  jsonText = jsonText.replace(/^```(?:json)?\s*/m, '').replace(/\s*```\s*$/m, '');
  const match = jsonText.match(/\{[\s\S]*\}/);
  if (match) jsonText = match[0];

  return JSON.parse(jsonText);
}

app.post('/api/parse-receipts', uploadLimiter, upload.array('receipts', 10), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'Geen bestanden geüpload' });
  }

  const results = [];
  const errors = [];

  for (const file of req.files) {
    // Valideer MIME-type op basis van wat multer bepaalt (niet de extensie)
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      errors.push({ filename: file.originalname, error: 'Ongeldig bestandstype. Gebruik JPG, PNG of WebP.' });
      continue;
    }

    // Saneer bestandsnaam voor logging (niet blootstellen aan AI of opslag)
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._\- ]/g, '_').slice(0, 100);

    try {
      const data = await parseReceipt(file.buffer, file.mimetype);
      results.push({ filename: safeName, data });
    } catch (err) {
      errors.push({ filename: safeName, error: err.message });
    }
  }

  res.json({ results, errors });
});

// Vang multer-fouten op (te groot bestand, te veel bestanden)
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Bestand is te groot. Maximaal 20 MB per bestand.' });
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ error: 'Te veel bestanden. Maximaal 10 per keer.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Interne serverfout' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Colruyt OCR draait op http://localhost:${PORT}`);
});
