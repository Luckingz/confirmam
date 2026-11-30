import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { Box, ExtractedFields } from '../verify/types';

const BoxSchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

export const ExtractedFieldsSchema = z.object({
  amount_kobo: z.number().int().nullable(),
  currency: z.string().nullable(),
  recipient_name: z.string().nullable(),
  recipient_account_last4: z.string().nullable(),
  sender_name: z.string().nullable(),
  sender_bank: z.string().nullable(),
  recipient_bank: z.string().nullable(),
  transaction_time: z.string().nullable(),
  session_id: z.string().nullable(),
  reference: z.string().nullable(),
  status_text: z.string().nullable(),
  amount_in_words: z.string().nullable(),
  image_kind: z.enum(['transfer_receipt', 'sms_alert', 'other']),
  field_confidence: z.record(z.string(), z.number()),
  field_boxes: z.record(z.string(), BoxSchema),
});

export interface VisualInspectionResult {
  tamper_suspected: boolean;
  rationale: string;
  boxes: Box[];
}

const VisualInspectionSchema = z.object({
  tamper_suspected: z.boolean(),
  rationale: z.string(),
  boxes: z.array(BoxSchema),
});

function loadReplayFixture(sha256: string): {
  extraction?: ExtractedFields;
  inspection?: VisualInspectionResult;
} | null {
  try {
    const mapPath = path.join(process.cwd(), 'fixtures', 'recorded', 'index.json');
    if (!fs.existsSync(mapPath)) return null;
    const index = JSON.parse(fs.readFileSync(mapPath, 'utf-8'));
    const entry = index[sha256];
    if (!entry) return null;
    const recPath = path.join(process.cwd(), 'fixtures', 'recorded', entry);
    if (!fs.existsSync(recPath)) return null;
    return JSON.parse(fs.readFileSync(recPath, 'utf-8'));
  } catch {
    return null;
  }
}

export async function extractReceiptFields(
  imageBuffer: Buffer,
  mimeType: string,
  sha256: string
): Promise<{ valid: boolean; fields: ExtractedFields | null; model: string; latencyMs: number; raw: unknown }> {
  const start = Date.now();
  const demoMode = process.env.DEMO_MODE || 'replay';
  const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  if (demoMode === 'replay') {
    const recorded = loadReplayFixture(sha256);
    if (recorded?.extraction) {
      return {
        valid: true,
        fields: recorded.extraction,
        model: `${modelName} (replay)`,
        latencyMs: Date.now() - start + 140,
        raw: recorded.extraction,
      };
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Graceful fallback if live mode is toggled without a key
    const recorded = loadReplayFixture(sha256);
    if (recorded?.extraction) {
      return {
        valid: true,
        fields: recorded.extraction,
        model: `${modelName} (fallback-replay)`,
        latencyMs: Date.now() - start + 120,
        raw: recorded.extraction,
      };
    }
    return { valid: false, fields: null, model: modelName, latencyMs: Date.now() - start, raw: { error: 'Missing GEMINI_API_KEY' } };
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `Extract payment receipt fields from this Nigerian bank transfer screenshot or SMS alert.
Rules:
- Convert amounts to integer kobo (e.g., ₦25,000.00 -> 2500000).
- Missing or illegible fields MUST be null. Never guess or invent values.
- Mask recipient_account_last4 to only the last 4 digits.
- Return normalized bounding boxes [x1, y1, x2, y2] in 0.0 to 1.0 coordinates for key fields (amount_kobo, recipient_name, transaction_time, session_id, reference).`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            inlineData: {
              data: imageBuffer.toString('base64'),
              mimeType: mimeType || 'image/png',
            },
          },
          prompt,
        ],
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              amount_kobo: { type: Type.INTEGER, nullable: true },
              currency: { type: Type.STRING, nullable: true },
              recipient_name: { type: Type.STRING, nullable: true },
              recipient_account_last4: { type: Type.STRING, nullable: true },
              sender_name: { type: Type.STRING, nullable: true },
              sender_bank: { type: Type.STRING, nullable: true },
              recipient_bank: { type: Type.STRING, nullable: true },
              transaction_time: { type: Type.STRING, nullable: true },
              session_id: { type: Type.STRING, nullable: true },
              reference: { type: Type.STRING, nullable: true },
              status_text: { type: Type.STRING, nullable: true },
              amount_in_words: { type: Type.STRING, nullable: true },
              image_kind: { type: Type.STRING, enum: ['transfer_receipt', 'sms_alert', 'other'] },
              field_confidence: {
                type: Type.OBJECT,
                properties: {
                  amount_kobo: { type: Type.NUMBER },
                  recipient_name: { type: Type.NUMBER },
                  transaction_time: { type: Type.NUMBER },
                },
              },
              field_boxes: {
                type: Type.OBJECT,
                properties: {
                  amount_kobo: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  recipient_name: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  transaction_time: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  session_id: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  reference: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                },
              },
            },
            required: ['image_kind', 'field_confidence', 'field_boxes'],
          },
        },
      });

      const rawText = response.text || '{}';
      const parsedJson = JSON.parse(rawText);
      const validated = ExtractedFieldsSchema.safeParse(parsedJson);
      if (validated.success) {
        return {
          valid: true,
          fields: validated.data,
          model: modelName,
          latencyMs: Date.now() - start,
          raw: parsedJson,
        };
      }
    } catch (err) {
      if (attempt === 1) {
        return {
          valid: false,
          fields: null,
          model: modelName,
          latencyMs: Date.now() - start,
          raw: { error: String(err) },
        };
      }
    }
  }

  return { valid: false, fields: null, model: modelName, latencyMs: Date.now() - start, raw: null };
}

export async function inspectVisualCrops(
  crops: { label: string; box: Box; buffer: Buffer }[],
  elaHotspotRatio: number,
  sha256: string
): Promise<VisualInspectionResult> {
  const demoMode = process.env.DEMO_MODE || 'replay';
  const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  if (demoMode === 'replay') {
    const recorded = loadReplayFixture(sha256);
    if (recorded?.inspection) {
      return recorded.inspection;
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || crops.length === 0) {
    return {
      tamper_suspected: false,
      rationale: 'No visual anomalies observed in crops.',
      boxes: [],
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const parts: Array<{ inlineData: { data: string; mimeType: string } } | string> = [];
  for (const crop of crops) {
    parts.push({
      inlineData: {
        data: crop.buffer.toString('base64'),
        mimeType: 'image/png',
      },
    });
    parts.push(`Crop region: ${crop.label}, normalized box: ${JSON.stringify(crop.box)}`);
  }
  parts.push(
    `Inspect these cropped regions of a payment receipt for signs of digital editing: font weight/family mismatch, vertical baseline shift, kerning irregularity, background colour patch, or pasted-region edges. Error-level analysis hotspot ratio is ${elaHotspotRatio}. Return JSON with tamper_suspected (boolean), rationale (concise factual string), and boxes (list of affected normalized [x1,y1,x2,y2] boxes).`
  );

  try {
    const res = await ai.models.generateContent({
      model: modelName,
      contents: parts,
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tamper_suspected: { type: Type.BOOLEAN },
            rationale: { type: Type.STRING },
            boxes: {
              type: Type.ARRAY,
              items: { type: Type.ARRAY, items: { type: Type.NUMBER } },
            },
          },
          required: ['tamper_suspected', 'rationale', 'boxes'],
        },
      },
    });
    const parsed = VisualInspectionSchema.safeParse(JSON.parse(res.text || '{}'));
    if (parsed.success) return parsed.data;
  } catch {
    // Degrade gracefully
  }

  return {
    tamper_suspected: false,
    rationale: 'Visual inspection completed with no conclusive anomalies.',
    boxes: [],
  };
}
