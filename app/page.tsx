'use client';

import { useState, useEffect, useCallback } from 'react';
import NodeGraph from '@/components/NodeGraph';
import Sidebar from '@/components/Sidebar';
import { ConnectedClient, TopicInfo, MessageLog } from '@/lib/mqtt-broker';

interface BrokerState {
  status: 'online' | 'offline';
  tcpAddress: string;
  clients: ConnectedClient[];
  topics: TopicInfo[];
  messages: MessageLog[];
  totalConnections: number;
  startedAt: number;
  uptime: number;
}

function MessageDetailModal({
  message,
  onClose,
  onPublishToTopic,
}: {
  message: MessageLog;
  onClose: () => void;
  onPublishToTopic: (topic: string) => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-[#0d1f33] border border-[#1a3347] rounded-lg p-5 max-w-md w-full mx-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[#1e88e5] text-sm font-mono">Message Detail</h3>
          <button onClick={onClose} className="text-[#8899a6] hover:text-[#e0e6ed] text-lg">
            &times;
          </button>
        </div>
        <div className="space-y-3 text-xs font-mono">
          <div>
            <span className="text-[#8899a6]">Topic:</span>
            <div className="text-[#4caf50] mt-1">{message.topic}</div>
          </div>
          <div>
            <span className="text-[#8899a6]">Payload:</span>
            <div className="text-[#e0e6ed] mt-1 bg-[#0a1625] p-2 rounded break-all">
              {message.payload}
            </div>
          </div>
          <div className="flex gap-4">
            <div>
              <span className="text-[#8899a6]">QoS:</span>
              <span className="text-[#e0e6ed] ml-1">{message.qos}</span>
            </div>
            <div>
              <span className="text-[#8899a6]">Retain:</span>
              <span className="text-[#e0e6ed] ml-1">{message.retain ? 'Yes' : 'No'}</span>
            </div>
            <div>
              <span className="text-[#8899a6]">Client:</span>
              <span className="text-[#e0e6ed] ml-1">{message.clientId}</span>
            </div>
          </div>
          <div>
            <span className="text-[#8899a6]">Time:</span>
            <span className="text-[#e0e6ed] ml-1">
              {new Date(message.timestamp).toLocaleString()}
            </span>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button
            onClick={() => onPublishToTopic(message.topic)}
            className="flex-1 bg-[#1e88e5] hover:bg-[#1976d2] text-white text-xs font-mono py-2 rounded transition-colors"
          >
            Publish to this topic
          </button>
          <button
            onClick={onClose}
            className="px-4 bg-[#1a3347] hover:bg-[#243f57] text-[#8899a6] text-xs font-mono py-2 rounded transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function ConnectionInfoOverlay({
  tcpAddress,
  onClose,
}: {
  tcpAddress: string;
  onClose: () => void;
}) {
  const exampleCommand = `mosquitto_pub -h localhost -p 1883 -t "test/topic" -m "Hello MQTT"`;

  return (
    <div className="absolute top-4 left-4 z-10 bg-[#0d1f33]/90 border border-[#1a3347] rounded-lg p-4 max-w-sm backdrop-blur-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[#1e88e5] text-xs font-mono">Connection Info</h3>
        <button onClick={onClose} className="text-[#8899a6] hover:text-[#e0e6ed]">
          &times;
        </button>
      </div>
      <div className="space-y-2 text-xs font-mono">
        <div>
          <span className="text-[#8899a6]">Broker:</span>
          <span className="text-[#e0e6ed] ml-2">{tcpAddress}</span>
        </div>
        <div>
          <span className="text-[#8899a6]">CLI Example:</span>
          <div className="mt-1 bg-[#0a1625] p-2 rounded text-[#4caf50] break-all">
            {exampleCommand}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [brokerState, setBrokerState] = useState<BrokerState>({
    status: 'offline',
    tcpAddress: 'mqtt://localhost:1883',
    clients: [],
    topics: [],
    messages: [],
    totalConnections: 0,
    startedAt: 0,
    uptime: 0,
  });

  const [showConnectionInfo, setShowConnectionInfo] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<MessageLog | null>(null);
  const [publishTopic, setPublishTopic] = useState('');

  useEffect(() => {
    const eventSource = new EventSource('/api/mqtt-broker');

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setBrokerState(data);
      } catch {
        // Ignore parse errors
      }
    };

    eventSource.onerror = () => {
      console.error('SSE connection error');
    };

    return () => {
      eventSource.close();
    };
  }, []);

  const handleViewMessage = useCallback((message: MessageLog) => {
    setSelectedMessage(message);
  }, []);

  const handlePublishToTopic = useCallback((topic: string) => {
    setPublishTopic(topic);
    setSelectedMessage(null);
  }, []);

  const formatUptime = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h`;
    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  };

  return (
    <div className="h-screen flex flex-col bg-[#040b14] text-[#e0e6ed] font-mono">
      <div className="flex items-center gap-4 px-4 py-2 bg-[#060d18] border-b border-[#1a3347] text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              brokerState.status === 'online' ? 'bg-[#4caf50] live-indicator' : 'bg-[#ef5350]'
            }`}
          ></span>
          <span className="text-[#8899a6]">
            {brokerState.status === 'online' ? 'LIVE' : 'OFFLINE'}
          </span>
        </div>

        <div className="h-4 w-px bg-[#1a3347]"></div>

        <button
          onClick={() => setShowConnectionInfo(!showConnectionInfo)}
          className="text-[#1e88e5] hover:text-[#42a5f5] transition-colors"
        >
          {brokerState.tcpAddress}
        </button>

        <div className="h-4 w-px bg-[#1a3347]"></div>

        <div className="flex items-center gap-4">
          <div>
            <span className="text-[#8899a6]">Clients: </span>
            <span className="text-[#1e88e5]">{brokerState.clients.length}</span>
          </div>
          <div>
            <span className="text-[#8899a6]">Topics: </span>
            <span className="text-[#4caf50]">{brokerState.topics.length}</span>
          </div>
          <div>
            <span className="text-[#8899a6]">Messages: </span>
            <span className="text-[#e0e6ed]">{brokerState.messages.length}</span>
          </div>
          <div>
            <span className="text-[#8899a6]">Connections: </span>
            <span className="text-[#e0e6ed]">{brokerState.totalConnections}</span>
          </div>
          <div>
            <span className="text-[#8899a6]">Uptime: </span>
            <span className="text-[#e0e6ed]">{formatUptime(brokerState.uptime)}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 relative">
          <NodeGraph
            clients={brokerState.clients}
            topics={brokerState.topics}
            messages={brokerState.messages}
            brokerStatus={brokerState.status}
          />

          {showConnectionInfo && (
            <ConnectionInfoOverlay
              tcpAddress={brokerState.tcpAddress}
              onClose={() => setShowConnectionInfo(false)}
            />
          )}
        </div>

        <div className="w-80 flex-shrink-0">
          <Sidebar
            clients={brokerState.clients}
            topics={brokerState.topics}
            messages={brokerState.messages}
            onViewMessage={handleViewMessage}
            publishTopic={publishTopic}
            onPublishToTopic={handlePublishToTopic}
          />
        </div>
      </div>

      {selectedMessage && (
        <MessageDetailModal
          message={selectedMessage}
          onClose={() => setSelectedMessage(null)}
          onPublishToTopic={handlePublishToTopic}
        />
      )}
    </div>
  );
}
