import { ConnectedClient, TopicInfo, MessageLog, BrokerState } from './mqtt-types';
import mqtt, { MqttClient, IClientOptions } from 'mqtt';

// Re-export types for backwards compatibility
export type { ConnectedClient, TopicInfo, MessageLog, BrokerState };

// Use globalThis to share state across module instances
declare global {
  // eslint-disable-next-line no-var
  var __brokerState: BrokerState | undefined;
  // eslint-disable-next-line no-var
  var __sseListeners: Set<(data: string) => void> | undefined;
  // eslint-disable-next-line no-var
  var __mqttClient: MqttClient | undefined;
  // eslint-disable-next-line no-var
  var __mqttConnecting: boolean | undefined;
}

const BROKER_URL = 'mqtt://localhost:1883';
const MAX_MESSAGES = 100;

function getGlobalBrokerState(): BrokerState {
  if (!globalThis.__brokerState) {
    globalThis.__brokerState = {
      status: 'offline',
      tcpAddress: BROKER_URL,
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

function serializeState() {
  const brokerState = getGlobalBrokerState();
  return JSON.stringify({
    status: brokerState.status,
    tcpAddress: brokerState.tcpAddress,
    clients: Array.from(brokerState.clients.values()),
    topics: Array.from(brokerState.topics.values()),
    messages: brokerState.messages,
    totalConnections: brokerState.totalConnections,
    startedAt: brokerState.startedAt,
    uptime: brokerState.startedAt ? Date.now() - brokerState.startedAt : 0,
  });
}

export function broadcastState() {
  const listeners = getSSEListeners();
  const stateData = serializeState();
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
  const stateData = serializeState();
  listener(`data: ${stateData}\n\n`);
}

export function removeSSEListener(listener: (data: string) => void) {
  const listeners = getSSEListeners();
  listeners.delete(listener);
}

export function getBrokerState(): BrokerState {
  return getGlobalBrokerState();
}

export async function clearMessages(): Promise<void> {
  const state = getGlobalBrokerState();
  const client = globalThis.__mqttClient;
  
  // Clear retained messages from Mosquitto broker
  if (client && client.connected) {
    const topicsToClear = Array.from(state.topics.values()).filter(t => t.retain);
    const clearPromises = topicsToClear.map(topic => {
      return new Promise<void>((resolve) => {
        client.publish(topic.name, '', { qos: 1 as const, retain: true }, (err) => {
          if (err) {
            console.error('[Mosquitto] Failed to clear retained message:', topic.name, err);
          }
          resolve();
        });
      });
    });
    await Promise.all(clearPromises);
  }
  
  state.messages = [];
  state.topics.clear();
  broadcastState();
}

export function publishMessage(topic: string, payload: string, qos: number = 0, retain: boolean = false): Promise<boolean> {
  const client = globalThis.__mqttClient;
  if (!client || client.connected !== true) {
    console.error('[Mosquitto] Not connected to broker');
    return Promise.resolve(false);
  }
  
  return new Promise((resolve, reject) => {
    if (!topic || topic.length === 0) {
      reject(new Error('Topic cannot be empty'));
      return;
    }
    
    if (qos < 0 || qos > 2) {
      reject(new Error(`Invalid QoS level: ${qos}. Must be 0, 1, or 2`));
      return;
    }
    
    try {
      client.publish(topic, payload, { qos: qos as 0 | 1 | 2, retain }, (err) => {
        if (err) {
          console.error('[Mosquitto] Publish error:', err);
          reject(err);
        } else {
          console.log(`[Mosquitto] Published to "${topic}" with qos=${qos}, retain=${retain}`);
          
          // Update local state directly since MQTT.js won't echo our own published
          // messages back through the 'message' event on the same client connection
          const state = getGlobalBrokerState();
          
          // Update topic info
          const topicInfo = state.topics.get(topic);
          if (topicInfo) {
            topicInfo.lastPayload = payload;
            topicInfo.messageCount++;
            topicInfo.retain = retain;
          } else {
            state.topics.set(topic, {
              name: topic,
              lastPayload: payload,
              messageCount: 1,
              subscribers: 0,
              retain,
            });
          }
          
          // Add to message log
          const messageLog: MessageLog = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            topic,
            payload,
            qos,
            retain,
            timestamp: Date.now(),
          };
          
          state.messages.unshift(messageLog);
          
          // Keep only last MAX_MESSAGES
          if (state.messages.length > MAX_MESSAGES) {
            state.messages = state.messages.slice(0, MAX_MESSAGES);
          }
          
          broadcastState();
          resolve(true);
        }
      });
    } catch (err) {
      console.error('[Mosquitto] client.publish() threw exception:', err);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export function startBroker(): Promise<void> {
  return new Promise((resolve) => {
    const state = getGlobalBrokerState();
    
    // If already connected, don't reconnect
    if (globalThis.__mqttClient && globalThis.__mqttClient.connected) {
      console.log('[Mosquitto] Already connected');
      resolve();
      return;
    }
    
    // Prevent multiple simultaneous connection attempts
    if (globalThis.__mqttConnecting) {
      console.log('[Mosquitto] Connection already in progress...');
      resolve();
      return;
    }
    
    globalThis.__mqttConnecting = true;
    console.log(`[Mosquitto] Connecting to Mosquitto broker at ${BROKER_URL}...`);
    
    // Connect to the external Mosquitto broker
    const clientOptions: IClientOptions = {
      clientId: `emkyuu_monitor_${Math.random().toString(16).slice(2, 10)}`,
      keepalive: 60,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
      clean: true,
      protocol: 'mqtt',
    };
    
    const client = mqtt.connect(BROKER_URL, clientOptions);
    
    // Set a connection timeout
    const connectionTimeout = setTimeout(() => {
      if (!client.connected) {
        console.error('[Mosquitto] Connection timeout - broker may not be running');
        state.status = 'offline';
        broadcastState();
      }
    }, 15000);
    
    client.on('connect', () => {
      clearTimeout(connectionTimeout);
      console.log('[Mosquitto] Connected to broker');
      state.status = 'online';
      state.startedAt = Date.now();
      state.tcpAddress = BROKER_URL;
      globalThis.__mqttClient = client;
      globalThis.__mqttConnecting = false;
      
      // Subscribe to all topics to monitor messages
      client.subscribe('#', { qos: 0 as const }, (err) => {
        if (err) {
          console.error('[Mosquitto] Subscribe error:', err);
        } else {
          console.log('[Mosquitto] Subscribed to all topics (#)');
        }
        broadcastState();
        resolve();
      });
    });
    
    client.on('message', (topic, messageBuffer, packet) => {
      const payload = messageBuffer.toString();
      // Log full packet for debugging
      console.log('[Mosquitto] Message packet:', JSON.stringify(packet));
      const qos = (packet as any)?.qos ?? 0;
      const retain = (packet as any)?.retain ?? false;
      
      const topicInfo = state.topics.get(topic);
      
      // Update topic info
      if (topicInfo) {
        topicInfo.lastPayload = payload;
        topicInfo.messageCount++;
        topicInfo.retain = retain;
      } else {
        state.topics.set(topic, {
          name: topic,
          lastPayload: payload,
          messageCount: 1,
          subscribers: 0,
          retain,
        });
      }
      
      // Add to message log
      const messageLog: MessageLog = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        topic,
        payload,
        qos,
        retain,
        timestamp: Date.now(),
      };
      
      state.messages.unshift(messageLog);
      
      // Keep only last MAX_MESSAGES
      if (state.messages.length > MAX_MESSAGES) {
        state.messages = state.messages.slice(0, MAX_MESSAGES);
      }
      
      broadcastState();
    });
    
    client.on('error', (err) => {
      clearTimeout(connectionTimeout);
      console.error('[Mosquitto] Connection error:', err.message);
      state.status = 'offline';
      globalThis.__mqttConnecting = false;
      broadcastState();
    });
    
    client.on('close', () => {
      console.log('[Mosquitto] Connection closed');
      state.status = 'offline';
      globalThis.__mqttConnecting = false;
      broadcastState();
    });
    
    client.on('reconnect', () => {
      console.log('[Mosquitto] Reconnecting...');
      globalThis.__mqttConnecting = true;
    });
    
    client.on('offline', () => {
      console.log('[Mosquitto] Client offline');
      state.status = 'offline';
      globalThis.__mqttConnecting = false;
      broadcastState();
    });
  });
}

export function stopBroker(): Promise<void> {
  return new Promise((resolve) => {
    const client = globalThis.__mqttClient;
    const state = getGlobalBrokerState();
    
    if (client) {
      client.end(true, {}, () => {
        console.log('[Mosquitto] Disconnected from broker');
        globalThis.__mqttClient = undefined;
        state.status = 'offline';
        state.startedAt = 0;
        broadcastState();
        resolve();
      });
    } else {
      resolve();
    }
  });
}
