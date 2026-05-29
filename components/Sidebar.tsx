'use client';

import { useState, useEffect } from 'react';
import { TopicInfo, MessageLog } from '@/lib/mqtt-broker';

interface SidebarProps {
  topics: TopicInfo[];
  messages: MessageLog[];
  onViewMessage: (message: MessageLog) => void;
  publishTopic: string;
  onPublishToTopic: (topic: string) => void;
}

type Tab = 'messages' | 'publish' | 'topics';

export default function Sidebar({ topics, messages, onViewMessage, publishTopic, onPublishToTopic }: SidebarProps) {
  const [activeTab, setActiveTab] = useState<Tab>('messages');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'messages', label: 'Messages' },
    { id: 'publish', label: 'Publish' },
    { id: 'topics', label: 'Topics' },
  ];

  return (
    <div className="flex flex-col h-full bg-[#111111] border-l border-[#333333]">
      {/* Tab bar */}
      <div className="flex border-b border-[#333333]">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 px-3 py-2 text-xs font-mono transition-colors ${
              activeTab === tab.id
                ? 'bg-[#1a1a1a] text-white border-b-2 border-white'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'messages' && messages.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-[#333333] rounded-full">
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
        {activeTab === 'topics' && (
          <TopicsPanel topics={topics} onPublishToTopic={onPublishToTopic} />
        )}
      </div>
    </div>
  );
}

function MessagesPanel({ messages, onViewMessage }: { messages: MessageLog[]; onViewMessage: (message: MessageLog) => void }) {
  const handleClearAll = async () => {
    if (confirm('Clear all messages?')) {
      try {
        await fetch('/api/mqtt-clear', { method: 'POST' });
      } catch (err) {
        console.error('Failed to clear messages:', err);
      }
    }
  };

  return (
    <div className="p-2">
      {messages.length > 0 && (
        <div className="mb-2">
          <button
            onClick={handleClearAll}
            className="w-full text-xs font-mono py-1.5 px-3 bg-white/10 text-white border border-white/30 rounded hover:bg-white/20 transition-colors"
          >
            Clear All Messages
          </button>
        </div>
      )}
      {messages.length === 0 ? (
        <div className="text-[#888888] text-sm p-4 text-center">No messages yet</div>
      ) : (
        <div className="space-y-1">
          {messages.map(msg => (
            <div
              key={msg.id}
              onClick={() => onViewMessage(msg)}
              className="p-2 bg-[#1a1a1a] border border-[#333333] rounded cursor-pointer hover:border-white transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-white text-xs font-mono truncate flex-1">
                  {msg.topic}
                </span>
                <span className="text-[#888888] text-[10px] ml-2">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div className="text-white text-xs font-mono mt-1 truncate">
                {msg.payload.length > 50 ? msg.payload.slice(0, 50) + '...' : msg.payload}
              </div>
              <div className="flex gap-2 mt-1">
                {msg.qos > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-[#333333] text-white rounded">
                    QoS {msg.qos}
                  </span>
                )}
                {msg.retain && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-[#333333] text-white rounded">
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
        <label className="block text-[#888888] text-xs mb-1">Topic</label>
        <input
          type="text"
          value={topic}
          onChange={e => setTopic(e.target.value)}
          className="w-full bg-[#1a1a1a] border border-[#333333] rounded px-2 py-1.5 text-xs font-mono text-white focus:border-white outline-none"
          placeholder="topic/name"
        />
      </div>

      <div>
        <label className="block text-[#888888] text-xs mb-1">Payload</label>
        <textarea
          value={payload}
          onChange={e => setPayload(e.target.value)}
          className="w-full bg-[#1a1a1a] border border-[#333333] rounded px-2 py-1.5 text-xs font-mono text-white focus:border-white outline-none resize-none"
          rows={3}
          placeholder="Message payload"
        />
      </div>

      <div className="flex gap-3">
        <div className="flex-1">
          <label className="block text-[#888888] text-xs mb-1">QoS</label>
          <select
            value={qos}
            onChange={e => setQos(Number(e.target.value))}
            className="w-full bg-[#1a1a1a] border border-[#333333] rounded px-2 py-1.5 text-xs font-mono text-white focus:border-white outline-none"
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
              className="w-4 h-4 accent-white"
            />
            <span className="text-[#888888] text-xs">Retain</span>
          </label>
        </div>
      </div>

      <button
        onClick={handlePublish}
        className="w-full bg-white hover:bg-gray-200 text-black text-xs font-mono py-2 rounded transition-colors"
      >
        Publish
      </button>

      {status && (
        <div className={`text-xs p-2 rounded ${
          status.type === 'success' ? 'bg-white/10 text-white' : 'bg-white/10 text-white'
        }`}>
          {status.message}
        </div>
      )}

      <div>
        <label className="block text-[#888888] text-xs mb-2">Quick Payloads</label>
        <div className="space-y-1">
          {presets.map((preset, i) => (
            <button
              key={i}
              onClick={() => {
                setTopic(preset.topic);
                setPayload(preset.payload);
              }}
              className="w-full text-left p-2 bg-[#1a1a1a] border border-[#333333] rounded text-xs hover:border-white transition-colors"
            >
              <div className="text-white truncate">{preset.topic}</div>
              <div className="text-[#888888] truncate">{preset.payload}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TopicsPanel({ topics, onPublishToTopic }: { topics: TopicInfo[]; onPublishToTopic: (topic: string) => void }) {
  return (
    <div className="p-2 space-y-2">
      {topics.length === 0 ? (
        <div className="text-[#888888] text-sm p-4 text-center">No topics yet</div>
      ) : (
        topics.map(topic => (
          <div
            key={topic.name}
            onClick={() => onPublishToTopic(topic.name)}
            className="p-3 bg-[#1a1a1a] border border-[#333333] rounded cursor-pointer hover:border-white transition-colors"
          >
            <div className="text-white text-xs font-mono mb-1 truncate">
              {topic.name}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#888888]">
              <span>{topic.messageCount} msgs</span>
              {topic.retain && <span className="px-1.5 py-0.5 bg-[#333333] text-white rounded">R</span>}
            </div>
            {topic.lastPayload && (
              <div className="text-[10px] text-white mt-1 truncate font-mono">
                {topic.lastPayload.length > 40 ? topic.lastPayload.slice(0, 40) + '...' : topic.lastPayload}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
