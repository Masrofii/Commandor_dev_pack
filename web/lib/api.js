'use client';
const API_URL = process.env.NEXT_PUBLIC_API_URL !== undefined ? process.env.NEXT_PUBLIC_API_URL : '';
function getToken(){try{return typeof window!=='undefined'?localStorage.getItem('session_token'):null;}catch{return null;}}

function toQueryString(params = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '' && v !== 'undefined' && v !== 'null') {
      clean[k] = v;
    }
  }
  const q = new URLSearchParams(clean).toString();
  return q ? `?${q}` : '';
}

async function apiFetch(path, opts = {}) {
  const token = getToken();
  const isFormData = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...opts.headers
  };
  const res = await fetch(`${API_URL}${path}`, { ...opts, headers, credentials: 'include' });
  const data = await res.json().catch(() => null);
  if (res.status === 401) {
    // Auth endpoints return meaningful errors (e.g. "Invalid username or
    // password" on login). Surface those instead of masking every 401 as an
    // expired session, and never redirect away from the login attempt.
    if (path.startsWith('/api/auth/')) {
      throw new Error(data?.error || `API error ${res.status}`);
    }
    try { localStorage.removeItem('session_token'); } catch {}
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Session expired');
  }
  if (!res.ok) throw new Error(data?.error || `API error ${res.status}`);
  return data;
}

export const api = {
  getAuthConfig: () => apiFetch('/api/auth/config'),
  loginWithToken: (token) => apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ token }) }),
  loginWithLocal: (username, password) => apiFetch('/api/auth/local/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  loginWithTelegram: (i, t) => apiFetch('/api/auth/telegram', { method: 'POST', body: JSON.stringify({ initData: i, totpToken: t }) }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  updateProfile: (d) => apiFetch('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(d) }),
  getAliases: (p = {}) => apiFetch('/api/aliases' + toQueryString(p)),
  createAlias: (d) => apiFetch('/api/aliases', { method: 'POST', body: JSON.stringify(d) }),
  createBurner: (domain) => apiFetch('/api/aliases/burner', { method: 'POST', body: JSON.stringify({ domain }) }),
  deleteAlias: (a) => apiFetch(`/api/aliases/${encodeURIComponent(a)}`, { method: 'DELETE' }),
  renewAlias: (a, minutes = 60) => apiFetch(`/api/aliases/${encodeURIComponent(a)}/renew`, { method: 'POST', body: JSON.stringify({ minutes }) }),
  updateAlias: (a, d) => apiFetch(`/api/aliases/${encodeURIComponent(a)}`, { method: 'PATCH', body: JSON.stringify(d) }),
  getAliasQr: (a, opts = {}) => {
    const token = getToken();
    const params = new URLSearchParams();
    if (token) params.set('token', token);
    if (opts && typeof opts === 'object') {
      if (opts.format) params.set('format', opts.format);
      if (opts.width) params.set('width', String(opts.width));
    } else if (typeof opts === 'string') {
      params.set('format', opts);
    }
    const q = params.toString();
    return `${API_URL}/api/aliases/${encodeURIComponent(a)}/qr${q ? `?${q}` : ''}`;
  },
  bulkAliasAction: (addresses, action) => apiFetch('/api/aliases/bulk', { method: 'POST', body: JSON.stringify({ addresses, action }) }),
  getDomains: () => apiFetch('/api/aliases/domains'),
  getEmails: (p = {}) => apiFetch('/api/emails' + toQueryString(p)),
  getEmail: (id) => apiFetch(`/api/emails/${id}`),
  markRead: (id) => apiFetch(`/api/emails/${id}/read`, { method: 'PATCH' }),
  starEmail: (id, starred) => apiFetch(`/api/emails/${id}/star`, { method: 'PATCH', body: JSON.stringify({ starred }) }),
  deleteEmail: (id) => apiFetch(`/api/emails/${id}`, { method: 'DELETE' }),
  sendReply: (emailId, text, html) => apiFetch('/api/replies', { method: 'POST', body: JSON.stringify({ emailId, text, html }) }),
  getAttachmentUrl: (id) => {
    const token = getToken();
    return `${API_URL}/api/attachments/${id}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  },
  getWebhooks: () => apiFetch('/api/webhooks'),
  createWebhook: (d) => apiFetch('/api/webhooks', { method: 'POST', body: JSON.stringify(d) }),
  deleteWebhook: (id) => apiFetch(`/api/webhooks/${id}`, { method: 'DELETE' }),
  getWebhookDeliveries: (id) => apiFetch(`/api/webhooks/${id}/deliveries`),
  getSessions: () => apiFetch('/api/sessions'),
  revokeSession: (id) => apiFetch(`/api/sessions/${id}`, { method: 'DELETE' }),
  revokeAllSessions: () => apiFetch('/api/sessions', { method: 'DELETE' }),
  getApiKeys: () => apiFetch('/api/api-keys'),
  createApiKey: (name, scopes) => apiFetch('/api/api-keys', { method: 'POST', body: JSON.stringify({ name, scopes }) }),
  revokeApiKey: (id) => apiFetch(`/api/api-keys/${id}`, { method: 'DELETE' }),
  getContacts: (s) => apiFetch('/api/contacts' + (s ? `?search=${encodeURIComponent(s)}` : '')),
  createContact: (d) => apiFetch('/api/contacts', { method: 'POST', body: JSON.stringify(d) }),
  deleteContact: (id) => apiFetch(`/api/contacts/${id}`, { method: 'DELETE' }),
  getDomainList: () => apiFetch('/api/domains'),
  addDomain: (domain) => apiFetch('/api/domains', { method: 'POST', body: JSON.stringify({ domain }) }),
  verifyDomain: (id) => apiFetch(`/api/domains/${id}/verify`, { method: 'POST' }),
  getDomainHealth: (id) => apiFetch(`/api/domains/${id}/health`),
  deleteDomain: (id) => apiFetch(`/api/domains/${id}`, { method: 'DELETE' }),
  startExport: (format, filters) => apiFetch('/api/export', { method: 'POST', body: JSON.stringify({ format, filters }) }),
  getExportJob: (id) => apiFetch(`/api/export/${id}`),
  getExportDownloadUrl: (id) => {
    const token = getToken();
    return `${API_URL}/api/export/${id}/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  },
  getAutomations: () => apiFetch('/api/automations'),
  createAutomation: (d) => apiFetch('/api/automations', { method: 'POST', body: JSON.stringify(d) }),
  deleteAutomation: (id) => apiFetch(`/api/automations/${id}`, { method: 'DELETE' }),
  getAdminUsers: (p) => apiFetch('/api/admin/users' + toQueryString(p)),
  updateUser: (tgId, d) => apiFetch(`/api/admin/users/${tgId}`, { method: 'PATCH', body: JSON.stringify(d) }),
  banUser: (tgId, reason) => apiFetch(`/api/admin/users/${tgId}/ban`, { method: 'POST', body: JSON.stringify({ reason }) }),
  unbanUser: (tgId) => apiFetch(`/api/admin/users/${tgId}/unban`, { method: 'POST' }),
  setUserSubscription: (tgId, d) => apiFetch(`/api/admin/users/${tgId}/subscription`, { method: 'POST', body: JSON.stringify(d) }),
  getSubscriptionPlans: () => apiFetch('/api/admin/subscription-plans'),
  getAdminRedeemCodes: (p = {}) => apiFetch('/api/admin/redeem-codes' + toQueryString(p)),
  createRedeemCode: (d) => apiFetch('/api/admin/redeem-codes', { method: 'POST', body: JSON.stringify(d) }),
  toggleRedeemCode: (id) => apiFetch(`/api/admin/redeem-codes/${id}/toggle`, { method: 'POST' }),
  deleteRedeemCode: (id) => apiFetch(`/api/admin/redeem-codes/${id}`, { method: 'DELETE' }),
  getRedeemLogs: (p = {}) => apiFetch('/api/admin/redeem-codes/logs' + toQueryString(p)),
  getCurrentSubscription: () => apiFetch('/api/subscription/current'),
  redeemVoucher: (code) => apiFetch('/api/subscription/redeem', { method: 'POST', body: JSON.stringify({ code }) }),
  getAuditLogs: (p = {}) => apiFetch('/api/monitoring/logs' + toQueryString(p)).catch(() => apiFetch('/api/admin/logs' + toQueryString(p))),
  getAdminStats: () => apiFetch('/api/admin/stats'),
  getGlobalStorageMetrics: (p = {}) => apiFetch('/api/admin/storage/metrics' + toQueryString(p)),
  getAdminEmails: (p = {}) => apiFetch('/api/admin/emails' + toQueryString(p)),
  deleteAdminEmail: (id) => apiFetch(`/api/admin/emails/${id}`, { method: 'DELETE' }),
  getAdminAliases: (p = {}) => apiFetch('/api/admin/aliases' + toQueryString(p)),
  getAdminSubdomains: (p = {}) => apiFetch('/api/admin/subdomains' + toQueryString(p)),
  updateAdminSubdomain: (id, d) => apiFetch(`/api/admin/subdomains/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteAdminSubdomain: (id) => apiFetch(`/api/admin/subdomains/${id}`, { method: 'DELETE' }),
  getAdminSites: (p = {}) => apiFetch('/api/admin/sites' + toQueryString(p)),
  deleteAdminSite: (id) => apiFetch(`/api/admin/sites/${id}`, { method: 'DELETE' }),
  getAdminNodes: () => apiFetch('/api/admin/nodes'),
  addAdminNode: (d) => apiFetch('/api/admin/nodes', { method: 'POST', body: JSON.stringify(d) }),
  addAdminNodesBulk: (d) => apiFetch('/api/admin/nodes/bulk', { method: 'POST', body: JSON.stringify(d) }),
  deleteAdminNode: (id) => apiFetch(`/api/admin/nodes/${id}`, { method: 'DELETE' }),
  getAdminSecurityLogs: (p = {}) => apiFetch('/api/admin/security-logs' + toQueryString(p)),
  sendAdminBroadcast: (d) => apiFetch('/api/admin/broadcast', { method: 'POST', body: JSON.stringify(d) }),
  vacuumDatabase: () => apiFetch('/api/admin/system/vacuum', { method: 'POST' }),
  getSubdomains: (p = {}) => apiFetch('/api/subdomains' + toQueryString(p)),
  claimSubdomain: (d) => apiFetch('/api/subdomains', { method: 'POST', body: JSON.stringify(d) }),
  updateSubdomain: (id, d) => apiFetch(`/api/subdomains/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteSubdomain: (id) => apiFetch(`/api/subdomains/${id}`, { method: 'DELETE' }),
  getSubdomainRequests: (id) => apiFetch(`/api/subdomains/${id}/requests`),
  checkSubdomain: (name) => apiFetch(`/api/subdomains/check/${encodeURIComponent(name)}`),
  getSubdomainBases: () => apiFetch('/api/subdomains/bases'),
  // Subdomain Guided Wizard
  validateSubdomainWizard: (d) => apiFetch('/api/subdomains/wizard/validate', { method: 'POST', body: JSON.stringify(d) }),
  previewSubdomainWizard: (d) => apiFetch('/api/subdomains/wizard/preview', { method: 'POST', body: JSON.stringify(d) }),
  deploySubdomainWizard: (d) => apiFetch('/api/subdomains/wizard/deploy', { method: 'POST', body: JSON.stringify(d) }),
  verifySubdomainRoute: (id) => apiFetch(`/api/subdomains/${id}/verify`, { method: 'POST' }),
  repairSubdomainRoute: (id) => apiFetch(`/api/subdomains/${id}/repair-route`, { method: 'POST' }),
  safeDeleteSubdomain: (id, options = {}) => apiFetch(`/api/subdomains/${id}`, { method: 'DELETE', body: JSON.stringify(options) }),

  // Domain Inventory & DNS
  addDomainInventory: (d) => apiFetch('/api/domains', { method: 'POST', body: JSON.stringify(d) }),
  updateDomainInventory: (id, d) => apiFetch(`/api/domains/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  getDomainDnsRecords: (id, p = {}) => apiFetch(`/api/domains/${id}/records` + toQueryString(p)),
  createDomainDnsRecord: (id, d) => apiFetch(`/api/domains/${id}/records`, { method: 'POST', body: JSON.stringify(d) }),

  // Applications Platform & Deployments
  getApplications: (p = {}) => apiFetch('/api/applications' + toQueryString(p)),
  getApplication: (id) => apiFetch(`/api/applications/${id}`),
  createApplication: (d) => apiFetch('/api/applications', { method: 'POST', body: JSON.stringify(d) }),
  updateApplication: (id, d) => apiFetch(`/api/applications/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deployApplication: (id) => apiFetch(`/api/applications/${id}/deploy`, { method: 'POST' }),
  getApplicationDeployments: (appId) => apiFetch(`/api/applications/${appId}/deployments`),
  getApplicationDeployment: (appId, depId) => apiFetch(`/api/applications/${appId}/deployments/${depId}`),
  rollbackApplication: (id, deploymentId) => apiFetch(`/api/applications/${id}/rollback`, { method: 'POST', body: JSON.stringify({ deployment_id: deploymentId }) }),
  controlApplication: (id, action) => apiFetch(`/api/applications/${id}/control`, { method: 'POST', body: JSON.stringify({ action }) }),
  getApplicationHealth: (id) => apiFetch(`/api/applications/${id}/health`),
  getApplicationLogs: (id, maxBytes) => apiFetch(`/api/applications/${id}/logs${maxBytes ? `?maxBytes=${encodeURIComponent(maxBytes)}` : ''}`),
  deleteApplication: (id) => apiFetch(`/api/applications/${id}`, { method: 'DELETE' }),

  // Subdomain & Service Templates
  getTemplates: (category) => apiFetch('/api/templates' + (category ? `?category=${encodeURIComponent(category)}` : '')),
  getTemplate: (key) => apiFetch(`/api/templates/${encodeURIComponent(key)}`),
  previewTemplate: (d) => apiFetch('/api/templates/preview', { method: 'POST', body: JSON.stringify(d) }),
  createTemplate: (d) => apiFetch('/api/templates', { method: 'POST', body: JSON.stringify(d) }),
  updateTemplate: (id, d) => apiFetch(`/api/templates/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteTemplate: (id) => apiFetch(`/api/templates/${id}`, { method: 'DELETE' }),

  // Commandor Launchpad (Create Service Workflow)
  getLaunchpadWorkflows: () => apiFetch('/api/launchpad'),
  getLaunchpadWorkflow: (id) => apiFetch(`/api/launchpad/${id}`),
  createLaunchpadWorkflow: (d) => apiFetch('/api/launchpad', { method: 'POST', body: JSON.stringify(d) }),
  updateLaunchpadStep: (id, step, d) => apiFetch(`/api/launchpad/${id}/step/${step}`, { method: 'PUT', body: JSON.stringify(d) }),
  executeLaunchpadWorkflow: (id) => apiFetch(`/api/launchpad/${id}/execute`, { method: 'POST' }),
  resumeLaunchpadWorkflow: (id) => apiFetch(`/api/launchpad/${id}/resume`, { method: 'POST' }),
  deleteLaunchpadWorkflow: (id) => apiFetch(`/api/launchpad/${id}`, { method: 'DELETE' }),

  // Monitoring & Infrastructure Topology
  getSystemOverview: () => apiFetch('/api/monitoring/overview'),
  getHostMetrics: () => apiFetch('/api/monitoring/host'),
  getInfrastructureTopology: () => apiFetch('/api/monitoring/topology'),

  // Backups
  getBackups: (p = {}) => apiFetch('/api/backups' + toQueryString(p)),
  createBackup: (d) => apiFetch('/api/backups', { method: 'POST', body: JSON.stringify(d) }),
  verifyBackup: (id) => apiFetch(`/api/backups/${id}/verify`, { method: 'POST' }),
  testRestoreBackup: (id) => apiFetch(`/api/backups/${id}/test-restore`, { method: 'POST' }),
  restoreBackup: (id, confirmation_accepted = true) => apiFetch(`/api/backups/${id}/restore`, { method: 'POST', body: JSON.stringify({ confirmation_accepted }) }),
  deleteBackup: (id, force = false) => apiFetch(`/api/backups/${id}${force ? '?force=true' : ''}`, { method: 'DELETE' }),
  pruneBackups: () => apiFetch('/api/backups/prune', { method: 'POST' }),
  getBackupDownloadUrl: (id) => {
    const token = getToken();
    return `${API_URL}/api/backups/${id}/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  },

  // Webhook Delivery Retry
  retryWebhookDelivery: (webhookId, deliveryId) => apiFetch(`/api/webhooks/${webhookId}/deliveries/${deliveryId}/retry`, { method: 'POST' }),

  // Hosting & Nodes
  testNodeConnection: (data) => apiFetch('/api/hosting/nodes/test', { method: 'POST', body: JSON.stringify(data) }),
  updateHostingNode: (id, data) => apiFetch(`/api/hosting/nodes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  toggleNodeStatus: (id, isActive) => apiFetch(`/api/hosting/nodes/${id}/status`, { method: 'PATCH', body: JSON.stringify({ is_active: isActive }) }),
  provisionNodeServices: (id) => apiFetch(`/api/hosting/nodes/${id}/provision`, { method: 'POST' }),
  validateBulkNodes: (data) => apiFetch('/api/hosting/nodes/bulk/validate', { method: 'POST', body: JSON.stringify(data) }),
  getHostingTOS: () => apiFetch('/api/hosting/tos'),
  getHostingPlans: () => apiFetch('/api/hosting/plans'),
  getHostingLimits: () => apiFetch('/api/hosting/limits'),
  getHostingSites: () => apiFetch('/api/hosting/sites'),
  getHostingSite: (id) => apiFetch(`/api/hosting/sites/${id}`),
  deployHostingSite: (data) => apiFetch('/api/hosting/sites', {
    method: 'POST',
    body: typeof FormData !== 'undefined' && data instanceof FormData ? data : JSON.stringify(data)
  }),
  deleteHostingSite: (id) => apiFetch(`/api/hosting/sites/${id}`, { method: 'DELETE' }),
  getHostingNodes: () => apiFetch('/api/hosting/nodes'),
  getNodeWithSites: (id) => apiFetch(`/api/hosting/nodes/${id}`),
  pingHostingNode: (id) => apiFetch(`/api/hosting/nodes/${id}/ping`, { method: 'POST' }),
  execNodeCommand: (id, command) => apiFetch(`/api/hosting/nodes/${id}/exec`, { method: 'POST', body: JSON.stringify({ command }) }),
  addHostingNode: (data) => apiFetch('/api/hosting/nodes', { method: 'POST', body: JSON.stringify(data) }),
  addHostingNodesBulk: (data) => apiFetch('/api/hosting/nodes/bulk', { method: 'POST', body: JSON.stringify(data) }),
  deleteHostingNode: (id) => apiFetch(`/api/hosting/nodes/${id}`, { method: 'DELETE' }),
  getHostingSecurityLogs: (p = {}) => apiFetch('/api/hosting/security-logs' + toQueryString(p)),

  // Node FTP & File Management
  getNodeFtp: (id) => apiFetch(`/api/hosting/nodes/${id}/ftp`),
  detectNodeFtp: (id) => apiFetch(`/api/hosting/nodes/${id}/ftp/detect`, { method: 'POST' }),
  provisionNodeFtp: (id, data) => apiFetch(`/api/hosting/nodes/${id}/ftp/provision`, { method: 'POST', body: JSON.stringify(data || {}) }),
  controlNodeFtp: (id, action) => apiFetch(`/api/hosting/nodes/${id}/ftp/control`, { method: 'POST', body: JSON.stringify({ action }) }),
  testNodeFtp: (id, data) => apiFetch(`/api/hosting/nodes/${id}/ftp/test`, { method: 'POST', body: JSON.stringify(data || {}) }),
  getNodeFtpUsers: (id) => apiFetch(`/api/hosting/nodes/${id}/ftp/users`),
  createNodeFtpUser: (id, data) => apiFetch(`/api/hosting/nodes/${id}/ftp/users`, { method: 'POST', body: JSON.stringify(data) }),
  deleteNodeFtpUser: (id, userId) => apiFetch(`/api/hosting/nodes/${id}/ftp/users/${userId}`, { method: 'DELETE' }),
  bulkDetectFtp: (nodeIds) => apiFetch('/api/hosting/nodes/bulk/ftp/detect', { method: 'POST', body: JSON.stringify({ node_ids: nodeIds }) })
};

export default api;
