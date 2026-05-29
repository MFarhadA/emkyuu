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
        className="bg-[#111111] border border-[#333333] rounded-lg p-5 max-w-md w-full mx-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white text-sm font-mono">Message Detail</h3>
          <button onClick={onClose} className="text-[#888888] hover:text-white text-lg">
            &times;
          </button>
        </div>
        <div className="space-y-3 text-xs font-mono">
          <div>
            <span className="text-[#888888]">Topic:</span>
            <div className="text-white mt-1">{message.topic}</div>
          </div>
          <div>
            <span className="text-[#888888]">Payload:</span>
            <div className="text-white mt-1 bg-[#1a1a1a] p-2 rounded break-all">
              {message.payload}
            </div>
          </div>
          <div className="flex gap-4">
            <div>
              <span className="text-[#888888]">QoS:</span>
              <span className="text-white ml-1">{message.qos}</span>
            </div>
            <div>
              <span className="text-[#888888]">Retain:</span>
              <span className="text-white ml-1">{message.retain ? 'Yes' : 'No'}</span>
            </div>
          </div>
          <div>
            <span className="text-[#888888]">Time:</span>
            <span className="text-white ml-1">
              {new Date(message.timestamp).toLocaleString()}
            </span>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button
            onClick={() => onPublishToTopic(message.topic)}
            className="flex-1 bg-white hover:bg-gray-200 text-black text-xs font-mono py-2 rounded transition-colors"
          >
            Publish to this topic
          </button>
          <button
            onClick={onClose}
            className="px-4 bg-[#333333] hover:bg-[#444444] text-white text-xs font-mono py-2 rounded transition-colors"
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
    <div className="absolute top-4 left-4 z-10 bg-[#111111]/90 border border-[#333333] rounded-lg p-4 max-w-sm backdrop-blur-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-white text-xs font-mono">Connection Info</h3>
        <button onClick={onClose} className="text-[#888888] hover:text-white">
          &times;
        </button>
      </div>
      <div className="space-y-2 text-xs font-mono">
        <div>
          <span className="text-[#888888]">Broker:</span>
          <span className="text-white ml-2">{tcpAddress}</span>
        </div>
        <div>
          <span className="text-[#888888]">CLI Example:</span>
          <div className="mt-1 bg-[#1a1a1a] p-2 rounded text-white break-all">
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
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);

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
    <div className="h-screen flex flex-col bg-[#0a0a0a] text-white font-mono">
      {/* Header bar */}
      <div className="flex items-center gap-2 sm:gap-4 px-2 sm:px-4 py-2 bg-[#111111] border-b border-[#333333] text-xs">
        {brokerState.status === 'online' && (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 bg-white rounded-full live-indicator"></span>
            <span className="text-white font-medium hidden sm:inline">LIVE</span>
          </div>
        )}

        <div className="h-4 w-px bg-[#333333] hidden sm:block"></div>

        <button
          onClick={() => setShowConnectionInfo(!showConnectionInfo)}
          className="text-white hover:text-gray-300 transition-colors truncate max-w-[120px] sm:max-w-none"
        >
          {brokerState.tcpAddress}
        </button>

        <div className="h-4 w-px bg-[#333333] hidden sm:block"></div>

        <div className="hidden sm:block">
          <span className="text-[#888888]">Uptime: </span>
          <span className="text-white">{formatUptime(brokerState.uptime)}</span>
        </div>

        {/* Mobile sidebar toggle */}
        <button
          onClick={() => setShowMobileSidebar(!showMobileSidebar)}
          className="ml-auto sm:hidden text-white p-1"
        >
          {showMobileSidebar ? '✕' : '☰'}
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Preview Panel */}
        <div className="flex-1 min-w-0 p-3">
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

        {/* Sidebar - Right side (desktop) / Full panel (mobile) */}
        <div className={`${showMobileSidebar ? 'fixed inset-0 z-40' : 'hidden'} sm:block sm:relative sm:z-auto w-full sm:w-80 flex-shrink-0 sm:border-l sm:border-[#333333] bg-[#111111]`}>
          {showMobileSidebar && (
            <div className="sm:hidden absolute top-0 left-0 right-0 h-12 flex items-center justify-between px-4 border-b border-[#333333]">
              <span className="text-white text-sm">Menu</span>
              <button onClick={() => setShowMobileSidebar(false)} className="text-white">✕</button>
            </div>
          )}
          <div className={showMobileSidebar ? 'pt-12 sm:pt-0' : ''}>
            <Sidebar
              topics={brokerState.topics}
              messages={brokerState.messages}
              onViewMessage={handleViewMessage}
              publishTopic={publishTopic}
              onPublishToTopic={handlePublishToTopic}
            />
          </div>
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
