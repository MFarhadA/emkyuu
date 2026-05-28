'use client';

import { useEffect, useRef, useCallback } from 'react';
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

export default function NodeGraph({ clients, topics, messages, brokerStatus }: NodeGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);

  const buildGraph = useCallback(() => {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];

    nodes.push({
      id: 'broker',
      type: 'broker',
      label: 'MQTT Broker',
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

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    const { nodes, links } = buildGraph();

    const simulation = d3.forceSimulation<GraphNode>(nodes)
      .force('link', d3.forceLink<GraphNode, GraphLink>(links).id(d => d.id).distance(150))
      .force('charge', d3.forceManyBody().strength(-500))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(50));

    const link = g.append('g')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', '#1a3347')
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
        }) as any
      ) as any;

    nodeGroup.filter((d: GraphNode) => d.type === 'broker')
      .append('polygon')
      .attr('points', '0,-25 22,15 -22,15')
      .attr('fill', '#1e88e5')
      .attr('stroke', '#42a5f5')
      .attr('stroke-width', 2)
      .classed('pulse-glow', brokerStatus === 'online');

    nodeGroup.filter((d: GraphNode) => d.type === 'client')
      .append('rect')
      .attr('x', -30)
      .attr('y', -15)
      .attr('width', 60)
      .attr('height', 30)
      .attr('rx', 4)
      .attr('fill', '#0d47a1')
      .attr('stroke', '#1e88e5')
      .attr('stroke-width', 1.5);

    nodeGroup.filter((d: GraphNode) => d.type === 'topic')
      .append('circle')
      .attr('r', 20)
      .attr('fill', '#2e7d32')
      .attr('stroke', '#4caf50')
      .attr('stroke-width', 1.5);

    nodeGroup.append('text')
      .attr('dy', (d: GraphNode) => d.type === 'broker' ? 40 : d.type === 'client' ? 30 : 35)
      .attr('text-anchor', 'middle')
      .attr('fill', '#8899a6')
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
      .text((d: GraphNode) => d.messageCount?.toString() || '');

    // Pulse animation on new messages
    if (messages.length > prevMessageCountRef.current) {
      const lastMessage = messages[messages.length - 1];
      const topicId = `topic:${lastMessage.topic}`;
      
      nodeGroup.filter((d: GraphNode) => d.id === topicId)
        .append('circle')
        .attr('r', 20)
        .attr('fill', 'none')
        .attr('stroke', '#4caf50')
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
  }, [clients, topics, brokerStatus, messages, buildGraph]);

  return (
    <div ref={containerRef} className="w-full h-full dot-grid">
      <svg ref={svgRef} className="w-full h-full" />
    </div>
  );
}