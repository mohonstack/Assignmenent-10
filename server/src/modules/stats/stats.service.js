/**
 * Stats service — dashboard aggregates for the admin / volunteer home.
 *
 * Collections (raw driver, same style as the users & donations modules):
 *   user             — Better Auth's collection (role: donor …)
 *   donation_requests — donation request documents
 *
 * totalFunding is 0 while the funding module is a scaffold (no campaigns or
 * payments exist yet); once /api/v1/funding lands this reads the payments
 * collection instead. Everything else is a live count/aggregation.
 *
 * Authorization lives in the routes (requireAuth + requireStaff) — these
 * functions only compute numbers.
 */
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');

/** Canonical statuses — must match donations.validation.js STATUSES. */
const STATUS_KEYS = ['pending', 'inprogress', 'done', 'canceled'];

function usersCollection() {
  return mongoose.connection.db.collection('user');
}

function requestsCollection() {
  return mongoose.connection.db.collection('donation_requests');
}

/**
 * Dashboard statistics: totals for the stat cards plus the two chart
 * distributions (requests by status, donors by blood group).
 *
 * @returns {Promise<{totalDonors: number, totalFunding: number,
 *   totalDonationRequests: number,
 *   requestsByStatus: Record<string, number>,
 *   donorsByBloodGroup: Record<string, number>}>}
 */
async function dashboard() {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');

  const [totalDonors, totalDonationRequests, statusRows, bloodGroupRows] = await Promise.all([
    usersCollection().countDocuments({ role: 'donor' }),
    requestsCollection().countDocuments({}),
    requestsCollection()
      .aggregate([{ $group: { _id: '$donationStatus', count: { $sum: 1 } } }])
      .toArray(),
    usersCollection()
      .aggregate([
        { $match: { role: 'donor' } },
        { $group: { _id: '$bloodGroup', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
  ]);

  // Every canonical status is present (0-filled) so charts stay stable.
  const requestsByStatus = Object.fromEntries(STATUS_KEYS.map((key) => [key, 0]));
  for (const row of statusRows) {
    if (Object.hasOwn(requestsByStatus, row._id)) requestsByStatus[row._id] = row.count;
  }

  const donorsByBloodGroup = {};
  for (const row of bloodGroupRows) {
    if (row._id) donorsByBloodGroup[row._id] = row.count;
  }

  return {
    totalDonors,
    // Funding module not built yet — no campaigns/payments exist.
    totalFunding: 0,
    totalDonationRequests,
    requestsByStatus,
    donorsByBloodGroup,
  };
}

/**
 * Landing-page counters (DEVELOPMENT_PLAN.md §7.7 — GET /stats/home).
 * Public on purpose: three numbers, nothing sensitive. totalFunding stays 0
 * while the funding module is a scaffold; pendingRequests powers the
 * "open requests" callout on the home page.
 *
 * @returns {Promise<{totalDonors: number, totalDonationRequests: number,
 *   pendingRequests: number, totalFunding: number}>}
 */
async function home() {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');

  const [totalDonors, totalDonationRequests, pendingRequests] = await Promise.all([
    usersCollection().countDocuments({ role: 'donor' }),
    requestsCollection().countDocuments({}),
    requestsCollection().countDocuments({ donationStatus: 'pending' }),
  ]);

  return { totalDonors, totalDonationRequests, pendingRequests, totalFunding: 0 };
}

module.exports = { dashboard, home, STATUS_KEYS };
