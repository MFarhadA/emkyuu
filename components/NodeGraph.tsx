'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import * as d3 from 'd3';
import { ConnectedClient, TopicInfo, MessageLog } from '@/lib/mqtt-broker';

interface NodeGraphProps {
  clients: ConnectedClient[];
  topics: TopicInfo[];
  messages: MessageLog[];
  brokerStatus: 'online' | 'offline';
}

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  type: 'broker' | 'client' | 'topic';
  label: string;
  messageCount?: number;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: 'subscribes' | 'publishes';
}

// Track previous counts to detect new additions
const prevCountsRef = { clients: 0, topics: 0 };

export default function NodeGraph({ clients, topics, messages, brokerStatus }: NodeGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);
  const jellyAnimationsRef = useRef<Set<string>>(new Set());
  const [jellyNodes, setJellyNodes] = useState<Set<string>>(new Set());
  
  // Detect new nodes
  const detectNewNodes = useCallback(() => {
    const newNodes = new Set<string>();
    
    clients.forEach(client => {
      const clientId = `client:${client.id}`;
      if (prevCountsRef.clients === 0 || !jellyAnimationsRef.current.has(clientId)) {
        if (clients.length > prevCountsRef.clients) {
          newNodes.add(clientId);
          jellyAnimationsRef.current.add(clientId);
        }
      }
    });
    
    topics.forEach(topic => {
      const topicId = `topic:${topic.name}`;
      if (prevCountsRef.topics === 0 || !jellyAnimationsRef.current.has(topicId)) {
        if (topics.length > prevCountsRef.topics) {
          newNodes.add(topicId);
          jellyAnimationsRef.current.add(topicId);
        }
      }
    });
    
    if (newNodes.size > 0) {
      setJellyNodes(prev => new Set([...prev, ...newNodes]));
      
      // Remove jelly state after animation
      setTimeout(() => {
        setJellyNodes(prev => {
          const next = new Set(prev);
          newNodes.forEach(n => next.delete(n));
          return next;
        });
      }, 500);
    }
    
    prevCountsRef.clients = clients.length;
    prevCountsRef.topics = topics.length;
  }, [clients, topics]);

  const buildGraph = useCallback(() => {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];

    nodes.push({
      id: 'broker',
      type: 'broker',
      label: 'emkyuu',
    });

    clients.forEach(client => {
      nodes.push({
        id: `client:${client.id}`,
        type: 'client',
        label: client.id,
        messageCount: client.messageCount,
      });
      links.push({
        source: `client:${client.id}`,
        target: 'broker',
        type: 'subscribes',
      });
    });

    topics.forEach(topic => {
      nodes.push({
        id: `topic:${topic.name}`,
        type: 'topic',
        label: topic.name,
        messageCount: topic.messageCount,
      });
      // Add direct link from topic to broker
      links.push({
        source: `topic:${topic.name}`,
        target: 'broker',
        type: 'publishes',
      });
    });

    clients.forEach(client => {
      client.subscriptions.forEach(sub => {
        const topicNode = nodes.find(n => n.id === `topic:${sub}`);
        if (topicNode) {
          links.push({
            source: `client:${client.id}`,
            target: `topic:${sub}`,
            type: 'subscribes',
          });
        }
      });
    });

    return { nodes, links };
  }, [clients, topics]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    const container = containerRef.current;
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = container.clientWidth;
    const height = container.clientHeight;

    svg.attr('viewBox', [0, 0, width, height]);

    const g = svg.append('g');

    const { nodes, links } = buildGraph();
    
    // Center the broker node
    const brokerNode = nodes.find(n => n.id === 'broker');
    if (brokerNode) {
      brokerNode.x = width / 2;
      brokerNode.y = height / 2;
      brokerNode.fx = width / 2;
      brokerNode.fy = height / 2;
    }

    const simulation = d3.forceSimulation<GraphNode>(nodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(links).id(d => d.id).distance(120))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('collision', d3.forceCollide().radius(30));

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    const link = g.append('g')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', '#333333')
      .attr('stroke-width', 1.5);

    const nodeGroup = g.append('g')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(nodes)
      .join('g')
      .attr('cursor', 'grab')
      .call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
      );

    // Square size that fits well in the panel
    const squareSize = 40;
    const halfSize = squareSize / 2;

    // Broker node - white fill, no border
    nodeGroup.filter((d: GraphNode) => d.type === 'broker')
      .append('rect')
      .attr('x', -halfSize)
      .attr('y', -halfSize)
      .attr('width', squareSize)
      .attr('height', squareSize)
      .attr('rx', 6)
      .attr('fill', '#ffffff')
      .classed('pulse-glow', brokerStatus === 'online');

    // Client nodes - square (gray fill)
    nodeGroup.filter((d: GraphNode) => d.type === 'client')
      .append('rect')
      .attr('x', -halfSize)
      .attr('y', -halfSize)
      .attr('width', squareSize)
      .attr('height', squareSize)
      .attr('rx', 4)
      .attr('fill', '#888888')
      .attr('stroke', '#aaaaaa')
      .attr('stroke-width', 1.5);

    // Topic nodes - white border, no fill (or black fill)
    nodeGroup.filter((d: GraphNode) => d.type === 'topic')
      .append('rect')
      .attr('x', -halfSize)
      .attr('y', -halfSize)
      .attr('width', squareSize)
      .attr('height', squareSize)
      .attr('rx', 4)
      .attr('fill', '#111111')
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1.5);

    // Apply jelly animation to newly added nodes (all types)
    const jellySelection = nodeGroup.filter((d: GraphNode) => jellyNodes.has(d.id));
    
    // Set initial scale(0) for new nodes and animate to scale(1) with elastic easing
    jellySelection.selectAll('rect')
      .attr('transform-origin', 'center')
      .attr('transform', 'scale(0)')
      .transition()
      .duration(400)
      .ease(d3.easeElasticOut.amplitude(1.3).period(0.25))
      .attr('transform', 'scale(1)');
    
    // Detect new nodes and trigger jelly animation
    detectNewNodes();

    nodeGroup.append('text')
      .attr('dy', (d: GraphNode) => d.type === 'broker' ? 35 : d.type === 'client' ? 30 : 35)
      .attr('text-anchor', 'middle')
      .attr('fill', '#888888')
      .attr('font-size', '10px')
      .attr('font-family', 'monospace')
      .text((d: GraphNode) => {
        if (d.type === 'broker') return d.label;
        const maxLen = 20;
        return d.label.length > maxLen ? d.label.slice(0, maxLen) + '...' : d.label;
      });

    nodeGroup.filter((d: GraphNode) => d.type === 'topic' && (d.messageCount ?? 0) > 0)
      .append('text')
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', '#ffffff')
      .attr('font-size', '9px')
      .attr('font-family', 'monospace')
      .text((d: GraphNode) => {
        const count = d.messageCount ?? 0;
        return count > 100 ? '100+' : count.toString();
      });

    // Pulse animation on new messages
    if (messages.length > prevMessageCountRef.current) {
      const lastMessage = messages[messages.length - 1];
      const topicId = `topic:${lastMessage.topic}`;
      
      nodeGroup.filter((d: GraphNode) => d.id === topicId)
        .append('circle')
        .attr('r', 20)
        .attr('fill', 'none')
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 2)
        .transition()
        .duration(1000)
        .attr('r', 40)
        .attr('opacity', 0)
        .remove();
    }
    prevMessageCountRef.current = messages.length;

    simulation.on('tick', () => {
      link
        .attr('x1', d => ((d.source as GraphNode).x ?? 0))
        .attr('y1', d => ((d.source as GraphNode).y ?? 0))
        .attr('x2', d => ((d.target as GraphNode).x ?? 0))
        .attr('y2', d => ((d.target as GraphNode).y ?? 0));

      nodeGroup.attr('transform', (d: GraphNode) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [clients, topics, brokerStatus, messages, buildGraph, detectNewNodes, jellyNodes]);

  return (
    <div className="w-full h-full bg-[#111111] border border-[#333333] rounded-lg overflow-hidden dot-grid">
      <div ref={containerRef} className="w-full h-full relative">
        <svg ref={svgRef} className="w-full h-full" />
        
        {/* Stats overlay in bottom-left */}
        <div className="absolute bottom-3 left-3 flex gap-3">
          <div className="px-2 py-1 bg-[#1a1a1a]/90 border border-[#333333] rounded text-xs">
            <span className="text-[#888888]">Topics </span>
            <span className="text-white">{topics.length}</span>
          </div>
          <div className="px-2 py-1 bg-[#1a1a1a]/90 border border-[#333333] rounded text-xs">
            <span className="text-[#888888]">Messages </span>
            <span className="text-white">{messages.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
