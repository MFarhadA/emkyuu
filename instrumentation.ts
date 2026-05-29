import { startBroker } from './lib/mqtt-broker';

export async function register() {
  console.log('[Mosquitto] Starting MQTT monitor - connecting to Mosquitto broker on port 1883');
  
  // Initial connection attempt
  startBroker()
    .then(() => {
      console.log('[Mosquitto] Initial connection successful');
    })
    .catch(err => {
      console.error('[Mosquitto] Initial connection failed:', err);
    });
}
