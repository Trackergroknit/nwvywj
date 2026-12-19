// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { defineConfig } from 'tsup';

export default defineConfig({ entry: ['src/server.ts'], format: 'esm', clean: true, banner: { js: '#!/usr/bin/env node' } });
