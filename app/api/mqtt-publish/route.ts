import { NextRequest, NextResponse } from 'next/server';
import { publishMessage } from '@/lib/mqtt-broker';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body - must be valid JSON' },
      { status: 400 }
    );
  }

  const { topic, payload, qos = 0, retain = false } = body;

  if (!topic) {
    return NextResponse.json(
      { error: 'Topic is required' },
      { status: 400 }
    );
  }

  // Validate qos
  if (typeof qos !== 'number' || qos < 0 || qos > 2) {
    return NextResponse.json(
      { error: 'QoS must be 0, 1, or 2' },
      { status: 400 }
    );
  }

  // Validate retain
  if (typeof retain !== 'boolean') {
    return NextResponse.json(
      { error: 'retain must be a boolean' },
      { status: 400 }
    );
  }

  try {
    const success = await publishMessage(topic as string, (payload as string) || '', qos as number, retain as boolean);

    if (success) {
      return NextResponse.json({ success: true, message: 'Message published' });
    } else {
      return NextResponse.json(
        { error: 'Failed to publish message' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[API] Publish error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json(
      { error: `Publish failed: ${errorMessage}` },
      { status: 500 }
    );
  }
}
