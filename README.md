# emkyuu

A real-time MQTT broker monitoring dashboard built with Next.js. Visualize connected clients, topics, and message flows in an interactive node graph.

![MQTT Monitor](https://img.shields.io/badge/MQTT-3.1.1-blue) ![Next.js](https://img.shields.io/badge/Next.js-16.2-black) ![D3.js](https://img.shields.io/badge/D3.js-7.9-orange)

## Features

- **Interactive Node Graph** - Visual representation of broker, clients, and topics using D3.js force-directed layout
- **Real-time Updates** - Live monitoring via Server-Sent Events (SSE)
- **Message Publishing** - Publish messages to any topic with QoS and retain options
- **Message Logging** - Track all messages with timestamps, QoS levels, and payload details
- **Topics Overview** - Browse all active topics with message counts and last payload
- **Responsive Design** - Works on desktop and mobile devices

## Prerequisites

- **Mosquitto Broker** - This dashboard requires a running Mosquitto MQTT broker
- **Node.js 18+** - For running the Next.js development server

### Setting up Mosquitto

1. Install Mosquitto from [mosquitto.org](https://mosquitto.org/download/) or via your package manager:

   ```bash
   # macOS (Homebrew)
   brew install mosquitto

   # Ubuntu/Debian
   sudo apt-get install mosquitto mosquitto-clients

   # Windows - Download from mosquitto.org
   ```

2. Start the Mosquitto broker:

   ```bash
   # Default configuration (listens on port 1883)
   mosquitto -c mosquitto.conf
   ```

3. Or use the default configuration:

   ```bash
   mosquitto
   ```

4. Verify the broker is running:

   ```bash
   # Subscribe to a test topic in another terminal
   mosquitto_sub -t "test/topic"
   ```

## Installation

1. Clone the repository:

   ```bash
   git clone <repository-url>
   cd emkyuu
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser

## Usage

### Connecting to a Broker

The dashboard connects to `mqtt://localhost:1883` by default. Make sure your Mosquitto broker is running before starting the dashboard.

### Publishing Messages

1. Click the **Publish** tab in the sidebar
2. Enter a topic name (e.g., `home/living/temp`)
3. Enter your payload (e.g., `{"value": 23.5}`)
4. Optionally configure:
   - **QoS Level** - 0 (at most once), 1 (at least once), or 2 (exactly once)
   - **Retain** - Keep the message on the broker after delivery
5. Click **Publish**

Quick payload presets are available for common IoT scenarios.

### Testing with Command Line

Publish a test message using the Mosquitto CLI:

```bash
mosquitto_pub -h localhost -p 1883 -t "test/topic" -m "Hello MQTT"
```

Subscribe to a topic:

```bash
mosquitto_sub -h localhost -p 1883 -t "test/#" -v
```

### Viewing Message Details

Click on any message in the Messages tab to view:
- Full topic name
- Complete payload
- QoS level
- Retain flag
- Timestamp

You can also quickly publish to the same topic from the detail modal.

### Key Files

| File | Description |
|------|-------------|
| `app/page.tsx` | Main dashboard page with layout and state management |
| `components/NodeGraph.tsx` | D3.js force-directed graph visualization |
| `components/Sidebar.tsx` | Tabbed sidebar for messages, publish, and topics |
| `lib/mqtt-broker.ts` | MQTT client connection and state management |
| `lib/mqtt-types.ts` | TypeScript interfaces for data structures |
| `app/api/mqtt-broker/route.ts` | SSE endpoint for real-time state streaming |
| `app/api/mqtt-publish/route.ts` | REST API for publishing messages |
| `app/api/mqtt-clear/route.ts` | API endpoint for clearing messages |

## Configuration

### Changing Broker Address

Edit `lib/mqtt-broker.ts`:

```typescript
const BROKER_URL = 'mqtt://your-broker:1883';
```

### Adjusting Message History

The maximum number of stored messages is set in `lib/mqtt-broker.ts`:

```typescript
const MAX_MESSAGES = 100;
```

## Tech Stack

- **Next.js 16.2** - React framework with App Router
- **React 19** - UI library
- **D3.js 7.9** - Data visualization
- **MQTT.js 5.15** - MQTT client library
- **Tailwind CSS 4** - Styling
- **TypeScript 5** - Type safety

## Development

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linting
npm run lint
```

## Troubleshooting

### "Connection timeout - broker may not be running"

- Verify Mosquitto is installed and running
- Check the broker URL in `lib/mqtt-broker.ts`
- Ensure no firewall is blocking port 1883

### No messages appearing

- Make sure a publisher is sending messages to a topic
- Use `mosquitto_pub` to test manually
- Check browser console for errors

### SSE not updating

- Some ad blockers interfere with SSE connections
- Try disabling browser extensions temporarily
- Check network tab for SSE connection status

## License

MIT
