// Soft-disable switches for self-hosted host connections (default OFF).
// Set VITE_ENABLE_HOST_CLOUD=true / VITE_ENABLE_FLOW_AGENT=true / VITE_ENABLE_OPENCLAW=true to re-enable.
export const HOST_CLOUD_ENABLED = import.meta.env.VITE_ENABLE_HOST_CLOUD === 'true';
export const FLOW_AGENT_ENABLED = import.meta.env.VITE_ENABLE_FLOW_AGENT === 'true';
export const OPENCLAW_ENABLED = import.meta.env.VITE_ENABLE_OPENCLAW === 'true';
