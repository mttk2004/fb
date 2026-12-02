export const API_BASE_URL = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8080';
export const WS_BASE_URL = import.meta.env.VITE_WS_GATEWAY_URL || 'ws://localhost:8080/ws/notifications';
export const ENABLE_DEMO_LOGIN =
  import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true' ||
  (import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false');
