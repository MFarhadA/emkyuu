'use client';

import { useState, useEffect } from 'react';
import { ConnectedClient, TopicInfo, MessageLog } from '@/lib/mqtt-broker';

interface SidebarProps {
  clients: ConnectedClient[];
  topics: TopicInfo[];
  messages: MessageLog[];
  onViewMessage: (message: MessageLog) => void;
  publishTopic: string;
  onPublishToTopic: (topic: string) => void;
}

type Tab = 'messages' | 'publish' | 'clients' | 'topics';

export default function Sidebar({ clients, topics, messages, onViewMessage, publishTopic, onPublishToTopic }: SidebarProps) {
  const [activeTab, setActiveTab] = useState<Tab>('messages');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'messages', label: 'Messages' },
    { id: 'publish', label: 'Publish' },
    { id: 'clients', label: 'Clients' },
    { id: 'topics', label: 'Topics' },
  ];

  return (
    <div className="flex flex-col h-full bg-[#060d18] border-l border-[#1a3347]">
      {/* Tab bar */}
      <div className="flex border-b border-[#1a3347]">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 px-3 py-2 text-xs font-mono transition-colors ${
              activeTab === tab.id
                ? 'bg-[#0d1f33] text-[#1e88e5] border-b-2 border-[#1e88e5]'
                : 'text-[#8899a6] hover:text-[#e0e6ed]'
            }`}
          >
            {tab.label}
            {tab.id === 'messages' && messages.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-[#1a3347] rounded-full">
                {messages.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'messages' && (
          <MessagesPanel messages={messages} onViewMessage={onViewMessage} />
        )}
        {activeTab === 'publish' && <PublishPanel initialTopic={publishTopic} onTopicChange={onPublishToTopic} />}
        {activeTab === 'clients' && <ClientsPanel clients={clients} />}
        {activeTab === 'topics' && (
          <TopicsPanel topics={topics} onPublishToTopic={onPublishToTopic} />
        )}
      </div>
    </div>
  );
}

function MessagesPanel({ messages, onViewMessage }: { messages: MessageLog[]; onViewMessage: (message: MessageLog) => void }) {
  return (
    <div className="p-2">
      {messages.length === 0 ? (
        <div className="text-[#8899a6] text-sm p-4 text-center">No messages yet</div>
      ) : (
        <div className="space-y-1">
          {[...messages].reverse().map(msg => (
            <div
              key={msg.id}
              onClick={() => onViewMessage(msg)}
              className="p-2 bg-[#0a1625] border border-[#1a3347] rounded cursor-pointer hover:border-[#1e88e5] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[#4caf50] text-xs font-mono truncate flex-1">
                  {msg.topic}
                </span>
                <span className="text-[#8899a6] text-[10px] ml-2">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div className="text-[#e0e6ed] text-xs font-mono mt-1 truncate">
                {msg.payload.length > 50 ? msg.payload.slice(0, 50) + '...' : msg.payload}
              </div>
              <div className="flex gap-2 mt-1">
                {msg.qos > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-[#1a3347] text-[#1e88e5] rounded">
                    QoS {msg.qos}
                  </span>
                )}
                {msg.retain && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-[#1a3347] text-[#4caf50] rounded">
                    RETAIN
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PublishPanel({ initialTopic, onTopicChange }: { initialTopic: string; onTopicChange: (topic: string) => void }) {
  const [topic, setTopic] = useState('test/topic');
  const [payload, setPayload] = useState('');
  const [qos, setQos] = useState(0);
  const [retain, setRetain] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
    }
  }, [initialTopic]);

  const presets = [
    { topic: 'home/living/temp', payload: '{"value": 23.5}' },
    { topic: 'home/living/humidity', payload: '{"value": 65}' },
    { topic: 'home/bedroom/light', payload: '{"state": "on"}' },
    { topic: 'devices/sensor/motion', payload: '{"detected": true}' },
  ];

  const handlePublish = async () => {
    if (!topic) return;
    
    try {
      const res = await fetch('/api/mqtt-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, payload, qos, retain }),
      });
      
      const data = await res.json();
      if (data.success) {
        setStatus({ type: 'success', message: 'Message published!' });
      } else {
        setStatus({ type: 'error', message: data.error || 'Failed to publish' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Failed to publish' });
    }
    
    setTimeout(() => setStatus(null), 3000);
  };

  return (
    <div className="p-3 space-y-3">
      <div>
        <label className="block text-[#8899a6] text-xs mb-1">Topic</label>
        <input
          type="text"
          value={topic}
          onChange={e => setTopic(e.target.value)}
          className="w-full bg-[#0a1625] border border-[#1a3347] rounded px-2 py-1.5 text-xs font-mono text-[#e0e6ed] focus:border-[#1e88e5] outline-none"
          placeholder="topic/name"
        />
      </div>

      <div>
        <label className="block text-[#8899a6] text-xs mb-1">Payload</label>
        <textarea
          value={payload}
          onChange={e => setPayload(e.target.value)}
          className="w-full bg-[#0a1625] border border-[#1a3347] rounded px-2 py-1.5 text-xs font-mono text-[#e0e6ed] focus:border-[#1e88e5] outline-none resize-none"
          rows={3}
          placeholder="Message payload"
        />
      </div>

      <div className="flex gap-3">
        <div className="flex-1">
          <label className="block text-[#8899a6] text-xs mb-1">QoS</label>
          <select
            value={qos}
            onChange={e => setQos(Number(e.target.value))}
            className="w-full bg-[#0a1625] border border-[#1a3347] rounded px-2 py-1.5 text-xs font-mono text-[#e0e6ed] focus:border-[#1e88e5] outline-none"
          >
            <option value={0}>0 - At most once</option>
            <option value={1}>1 - At least once</option>
            <option value={2}>2 - Exactly once</option>
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={retain}
              onChange={e => setRetain(e.target.checked)}
              className="w-4 h-4 accent-[#1e88e5]"
            />
            <span className="text-[#8899a6] text-xs">Retain</span>
          </label>
        </div>
      </div>

      <button
        onClick={handlePublish}
        className="w-full bg-[#1e88e5] hover:bg-[#1976d2] text-white text-xs font-mono py-2 rounded transition-colors"
      >
        Publish
      </button>

      {status && (
        <div className={`text-xs p-2 rounded ${
          status.type === 'success' ? 'bg-[#2e7d32]/20 text-[#4caf50]' : 'bg-[#c62828]/20 text-[#ef5350]'
        }`}>
          {status.message}
        </div>
      )}

      <div>
        <label className="block text-[#8899a6] text-xs mb-2">Quick Payloads</label>
        <div className="space-y-1">
          {presets.map((preset, i) => (
            <button
              key={i}
              onClick={() => {
                setTopic(preset.topic);
                setPayload(preset.payload);
              }}
              className="w-full text-left p-2 bg-[#0a1625] border border-[#1a3347] rounded text-xs hover:border-[#1e88e5] transition-colors"
            >
              <div className="text-[#4caf50] truncate">{preset.topic}</div>
              <div className="text-[#8899a6] truncate">{preset.payload}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ClientsPanel({ clients }: { clients: ConnectedClient[] }) {
  return (
    <div className="p-2 space-y-2">
      {clients.length === 0 ? (
        <div className="text-[#8899a6] text-sm p-4 text-center">No clients connected</div>
      ) : (
        clients.map(client => (
          <div key={client.id} className="p-3 bg-[#0a1625] border border-[#1a3347] rounded">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[#1e88e5] text-xs font-mono truncate flex-1">
                {client.id}
              </span>
              <span className="w-2 h-2 bg-[#4caf50] rounded-full ml-2"></span>
            </div>
            <div className="space-y-1 text-[10px] text-[#8899a6]">
              <div>IP: {client.ip}</div>
              <div>Messages: {client.messageCount}</div>
              <div>Uptime: {formatUptime(client.connectedAt)}</div>
              {client.subscriptions.length > 0 && (
                <div>
                  <div className="text-[#8899a6] mb-1">Subscriptions:</div>
                  {client.subscriptions.map((sub, i) => (
                    <span key={i} className="inline-block px-1.5 py-0.5 bg-[#1a3347] text-[#4caf50] rounded mr-1 mb-1">
                      {sub}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function TopicsPanel({ topics, onPublishToTopic }: { topics: TopicInfo[]; onPublishToTopic: (topic: string) => void }) {
  return (
    <div className="p-2 space-y-2">
      {topics.length === 0 ? (
        <div className="text-[#8899a6] text-sm p-4 text-center">No topics yet</div>
      ) : (
        topics.map(topic => (
          <div
            key={topic.name}
            onClick={() => onPublishToTopic(topic.name)}
            className="p-3 bg-[#0a1625] border border-[#1a3347] rounded cursor-pointer hover:border-[#4caf50] transition-colors"
          >
            <div className="text-[#4caf50] text-xs font-mono mb-1 truncate">
              {topic.name}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#8899a6]">
              <span>{topic.messageCount} msgs</span>
              <span>{topic.subscribers} subs</span>
              {topic.retain && <span className="px-1.5 py-0.5 bg-[#1a3347] text-[#4caf50] rounded">R</span>}
            </div>
            {topic.lastPayload && (
              <div className="text-[10px] text-[#e0e6ed] mt-1 truncate font-mono">
                {topic.lastPayload.length > 40 ? topic.lastPayload.slice(0, 40) + '...' : topic.lastPayload}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function formatUptime(connectedAt: number): string {
  const diff = Date.now() - connectedAt;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}