import { NextResponse } from 'next/server';
import { clearMessages } from '@/lib/mqtt-broker';

export const runtime = 'nodejs';

export async function POST() {
  await clearMessages();
  return NextResponse.json({ success: true });
}
