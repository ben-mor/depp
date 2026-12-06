// Phase 1 entry point: the page served by the local proxy.

import { createClient } from './api/client.js';
import { proxyTransport } from './api/transports.js';
import { getKey } from './storage.js';
import { startApp } from './ui/app.js';

const client = createClient({ transport: proxyTransport, getKey });
startApp({ root: document.getElementById('app'), client });
