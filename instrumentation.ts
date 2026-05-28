// This file intentionally has no top-level imports to avoid Edge Runtime analysis
// All Node.js modules are dynamically imported at runtime

declare global {
  // eslint-disable-next-line no-var
  var __mqttBroker: unknown;
  // eslint-disable-next-line no-var
  var __mqttServer: unknown;
}

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      // Dynamic imports to prevent Edge Runtime from analyzing Node.js modules
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { Aedes } = await import('aedes') as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { createServer } = await import('net') as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { randomUUID } = await import('crypto') as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AedesPersistenceModule = await import('aedes-persistence') as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mqttBrokerModule = await import('@/lib/mqtt-broker') as any;

      // Create persistence instance required for retained message support
      // aedes-persistence exports the factory as the default export (CommonJS)
      const AedesPersistence = AedesPersistenceModule.default || AedesPersistenceModule;
      const persistenceInstance = AedesPersistence();

      const broker = new Aedes({
        id: 'emkyuu-broker',
        persistence: persistenceInstance,
      });

      const server = createServer(broker.handle);
      const port = 1883;

      // Store broker in global to share with mqtt-broker.ts
      globalThis.__mqttBroker = broker;
      globalThis.__mqttServer = server;

      // Get the broker state and helper functions from the module
      const getBrokerState = mqttBrokerModule.getBrokerState;
      const broadcastState = mqttBrokerModule.broadcastState;
      const brokerState = getBrokerState();

      // Update broker state to online BEFORE listening so SSE clients see correct state
      brokerState.status = 'online';
      brokerState.startedAt = Date.now();

      server.listen(port, () => {
        console.log(`[MQTT] Broker started on mqtt://localhost:${port}`);
        broadcastState();
      });

      server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          console.error(`[MQTT] Port ${port} is already in use`);
        } else {
          console.error('[MQTT] Server error:', err);
        }
      });

      // Track client connections
      broker.on('client', (client: { id: string }) => {
        console.log(`[MQTT] Client connected: ${client.id}`);
        const conn = broker.connections[client.id];
        if (conn) {
          const remoteAddress = (conn as Record<string, unknown>).remoteAddress as string || 'unknown';
          brokerState.clients.set(client.id, {
            id: client.id,
            ip: remoteAddress,
            subscriptions: [],
            messageCount: 0,
            connectedAt: Date.now(),
          });
          brokerState.totalConnections++;
          broadcastState();
        }
      });

      // Track client disconnections
      broker.on('clientDisconnect', (client: { id: string }) => {
        console.log(`[MQTT] Client disconnected: ${client.id}`);
        brokerState.clients.delete(client.id);
        broadcastState();
      });

      // Track subscriptions
      broker.on('subscribe', (subscriptions: { topic: string; qos: number }[], client: { id: string }) => {
        console.log(`[MQTT] Client ${client.id} subscribed to:`, subscriptions.map((s: { topic: string }) => s.topic).join(', '));
        const clientState = brokerState.clients.get(client.id);
        if (clientState) {
          subscriptions.forEach((sub: { topic: string }) => {
            if (!clientState.subscriptions.includes(sub.topic)) {
              clientState.subscriptions.push(sub.topic);
            }
            // Update topic subscribers
            let topicInfo = brokerState.topics.get(sub.topic);
            if (!topicInfo) {
              topicInfo = {
                name: sub.topic,
                lastPayload: '',
                messageCount: 0,
                subscribers: 0,
                retain: false,
              };
              brokerState.topics.set(sub.topic, topicInfo);
            }
            topicInfo.subscribers++;
          });
          broadcastState();
        }
      });

      // Track unsubscriptions
      broker.on('unsubscribe', (subscriptions: { topic: string }[], client: { id: string }) => {
        console.log(`[MQTT] Client ${client.id} unsubscribed from:`, subscriptions.map((s: { topic: string }) => s.topic).join(', '));
        const clientState = brokerState.clients.get(client.id);
        if (clientState) {
          subscriptions.forEach((sub: { topic: string }) => {
            clientState.subscriptions = clientState.subscriptions.filter((s: string) => s !== sub.topic);
            const topicInfo = brokerState.topics.get(sub.topic);
            if (topicInfo && topicInfo.subscribers > 0) {
              topicInfo.subscribers--;
            }
          });
          broadcastState();
        }
      });

      // Track published messages
      broker.on('publish', async (packet: { topic: string; payload?: Buffer; qos: number; retain: boolean }, client: { id: string } | undefined) => {
        const topic = packet.topic;
        const payload = packet.payload ? packet.payload.toString() : '';
        const clientId = client?.id || 'server';

        console.log(`[MQTT] Message published to "${topic}" by ${clientId}`);

        // Update topic info
        let topicInfo = brokerState.topics.get(topic);
        if (!topicInfo) {
          topicInfo = {
            name: topic,
            lastPayload: payload,
            messageCount: 0,
            subscribers: 0,
            retain: packet.retain || false,
          };
          brokerState.topics.set(topic, topicInfo);
        }
        topicInfo.messageCount++;
        topicInfo.lastPayload = payload;
        if (packet.retain) {
          topicInfo.retain = true;
        }

        // Update client message count
        const clientState = brokerState.clients.get(clientId);
        if (clientState) {
          clientState.messageCount++;
        }

        // Add message to log
        const messageLog = {
          id: randomUUID(),
          topic,
          payload,
          qos: packet.qos || 0,
          retain: packet.retain || false,
          clientId,
          timestamp: Date.now(),
        };

        // Keep only last 200 messages
        brokerState.messages.push(messageLog);
        if (brokerState.messages.length > 200) {
          brokerState.messages = brokerState.messages.slice(-200);
        }

        broadcastState();
      });

      console.log('[MQTT] Broker initialized via instrumentation');
    } catch (err) {
      console.error('[MQTT] Failed to start broker via instrumentation:', err);
    }
  }
}