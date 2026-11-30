import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params;
  const safeKey = path.basename(key);
  const filePath = path.join(process.cwd(), 'storage', 'uploads', safeKey);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
  const buffer = fs.readFileSync(filePath);
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': safeKey.endsWith('.jpg') || safeKey.endsWith('.jpeg') ? 'image/jpeg' : 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
