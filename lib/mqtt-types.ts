export interface ConnectedClient {
  id: string;
  ip: string;
  subscriptions: string[];
  messageCount: number;
  connectedAt: number;
}

export interface TopicInfo {
  name: string;
  lastPayload: string;
  messageCount: number;
  subscribers: number;
  retain: boolean;
}

export interface MessageLog {
  id: string;
  topic: string;
  payload: string;
  qos: number;
  retain: boolean;
  clientId: string;
  timestamp: number;
}

export interface BrokerState {
  status: 'online' | 'offline';
  tcpAddress: string;
  clients: Map<string, ConnectedClient>;
  topics: Map<string, TopicInfo>;
  messages: MessageLog[];
  totalConnections: number;
  startedAt: number;
}