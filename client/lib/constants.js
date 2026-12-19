/** Shared constants for the client. */

/** API base URL (no trailing slash). */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');

/** localStorage keys (the JWT + cached user for instant UI paint). */
export const TOKEN_KEY = 'blood_donation_token';
export const USER_KEY = 'blood_donation_user';

/** The eight blood groups — must match server/src/modules/auth/auth.validation.js. */
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** Application roles — must match the server's role enum. */
export const ROLES = ['donor', 'volunteer', 'admin'];

/** Donation request API path — primary mount (server also serves the
 *  plan's /api/v1/donation-requests alias for the same router). */
export const REQUESTS_API = '/api/v1/donations/requests';

/** User management API path (admin list / role / status). */
export const USERS_API = '/api/v1/users';

/** Dashboard statistics API path (admin + volunteer). */
export const STATS_API = '/api/v1/stats';

/** Funding / SSLCommerz payments API path (public list + payment session). */
export const FUNDING_API = '/api/v1/funding';

/** Chatbot API path (public — the floating blood-donation assistant). */
export const CHATBOT_API = '/api/v1/chatbot/chat';

/** Canonical donation statuses — must match server donations.validation.js. */
export const DONATION_STATUSES = ['pending', 'inprogress', 'done', 'canceled'];

/** Human labels for each donation status. */
export const DONATION_STATUS_LABELS = {
  pending: 'Pending',
  inprogress: 'In Progress',
  done: 'Done',
  canceled: 'Canceled',
};
