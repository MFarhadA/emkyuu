import { ConnectedClient, TopicInfo, MessageLog, BrokerState } from './mqtt-types';

// Re-export types for backwards compatibility
export type { ConnectedClient, TopicInfo, MessageLog, BrokerState };

// Use globalThis to share state across module instances
declare global {
  // eslint-disable-next-line no-var
  var __brokerState: BrokerState | undefined;
  // eslint-disable-next-line no-var
  var __sseListeners: Set<(data: string) => void> | undefined;
}

function getGlobalBrokerState(): BrokerState {
  if (!globalThis.__brokerState) {
    globalThis.__brokerState = {
      status: 'offline',
      tcpAddress: 'mqtt://localhost:1883',
      clients: new Map(),
      topics: new Map(),
      messages: [],
      totalConnections: 0,
      startedAt: 0,
    };
  }
  return globalThis.__brokerState;
}

function getSSEListeners(): Set<(data: string) => void> {
  if (!globalThis.__sseListeners) {
    globalThis.__sseListeners = new Set();
  }
  return globalThis.__sseListeners;
}

export function broadcastState() {
  const brokerState = getGlobalBrokerState();
  const listeners = getSSEListeners();
  const stateData = JSON.stringify({
    status: brokerState.status,
    tcpAddress: brokerState.tcpAddress,
    clients: Array.from(brokerState.clients.values()),
    topics: Array.from(brokerState.topics.values()),
    messages: brokerState.messages,
    totalConnections: brokerState.totalConnections,
    startedAt: brokerState.startedAt,
    uptime: brokerState.startedAt ? Date.now() - brokerState.startedAt : 0,
  });

  const sseMessage = `data: ${stateData}\n\n`;
  listeners.forEach(listener => {
    try {
      listener(sseMessage);
    } catch {
      // Listener may have disconnected
    }
  });
}

export function addSSEListener(listener: (data: string) => void) {
  const listeners = getSSEListeners();
  listeners.add(listener);
  const brokerState = getGlobalBrokerState();
  const stateData = JSON.stringify({
    status: brokerState.status,
    tcpAddress: brokerState.tcpAddress,
    clients: Array.from(brokerState.clients.values()),
    topics: Array.from(brokerState.topics.values()),
    messages: brokerState.messages,
    totalConnections: brokerState.totalConnections,
    startedAt: brokerState.startedAt,
    uptime: brokerState.startedAt ? Date.now() - brokerState.startedAt : 0,
  });
  listener(`data: ${stateData}\n\n`);
}

export function removeSSEListener(listener: (data: string) => void) {
  const listeners = getSSEListeners();
  listeners.delete(listener);
}

export function getBrokerState(): BrokerState {
  return getGlobalBrokerState();
}

export function publishMessage(topic: string, payload: string, qos: number = 0, retain: boolean = false): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const broker = (globalThis as any).__mqttBroker || null;
  if (!broker) {
    console.error('[MQTT] Broker not available');
    return Promise.resolve(false);
  }
  
  return new Promise((resolve, reject) => {
    // Validate parameters
    if (!topic || topic.length === 0) {
      reject(new Error('Topic cannot be empty'));
      return;
    }
    
    if (qos < 0 || qos > 2) {
      reject(new Error(`Invalid QoS level: ${qos}. Must be 0, 1, or 2`));
      return;
    }
    
    // Build the publish packet
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const packet: any = {
      cmd: 'publish',
      topic,
      payload: Buffer.from(payload),
      qos,
      retain,
      dup: false,
    };
    
    // messageId is required for QoS 1 and 2
    if (qos > 0) {
      packet.messageId = Math.floor(Math.random() * 65535) + 1;
    }
    
    try {
      // aedes publish signature: publish(packet, client, callback)
      // When publishing from server (not a client), pass null as client
      broker.publish(packet, null, (err: Error | undefined) => {
        if (err) {
          console.error('[MQTT] Publish error:', err);
          reject(err);
        } else {
          console.log(`[MQTT] Published to "${topic}" with qos=${qos}, retain=${retain}`);
          resolve(true);
        }
      });
    } catch (err) {
      console.error('[MQTT] broker.publish() threw exception:', err);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export function startBroker(): Promise<void> {
  console.log('[MQTT] startBroker called - broker should be started via instrumentation.ts');
  return Promise.resolve();
}

export function stopBroker(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const server = (globalThis as any).__mqttServer || null;
  return new Promise((resolve) => {
    if (server) {
      server.close(() => {
        (globalThis as Record<string, unknown>).__mqttBroker = null;
        (globalThis as Record<string, unknown>).__mqttServer = null;
        getGlobalBrokerState().status = 'offline';
        console.log('[MQTT] Broker stopped');
        resolve();
      });
    } else {
      resolve();
    }
  });
}