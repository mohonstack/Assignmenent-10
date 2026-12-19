/**
 * Stats service — dashboard aggregates for the admin / volunteer home.
 *
 * Collections (raw driver, same style as the users & donations modules):
 *   user             — Better Auth's collection (role: donor …)
 *   donation_requests — donation request documents
 *   funding          — verified SSLCommerz payments (see funding.service.js)
 *
 * totalFunding is the sum of VERIFIED funding records only — pending,
 * failed or canceled payment attempts never contribute (admin + volunteer
 * dashboards show the total verified funding amount).
 *
 * Authorization lives in the routes (requireAuth + requireStaff) — these
 * functions only compute numbers.
 */
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');
const fundingService = require('../funding/funding.service');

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

  const [totalDonors, totalDonationRequests, statusRows, bloodGroupRows, totalFunding] =
    await Promise.all([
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
      fundingService.totalVerifiedFunding(),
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
    // Sum of verified SSLCommerz payments only (funding.service.js).
    totalFunding,
    totalDonationRequests,
    requestsByStatus,
    donorsByBloodGroup,
  };
}

/**
 * Landing-page counters (DEVELOPMENT_PLAN.md §7.7 — GET /stats/home).
 * Public on purpose: three numbers, nothing sensitive. totalFunding is the
 * verified funding sum; pendingRequests powers the "open requests" callout
 * on the home page.
 *
 * @returns {Promise<{totalDonors: number, totalDonationRequests: number,
 *   pendingRequests: number, totalFunding: number}>}
 */
async function home() {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');

  const [totalDonors, totalDonationRequests, pendingRequests, totalFunding] = await Promise.all([
    usersCollection().countDocuments({ role: 'donor' }),
    requestsCollection().countDocuments({}),
    requestsCollection().countDocuments({ donationStatus: 'pending' }),
    fundingService.totalVerifiedFunding(),
  ]);

  return { totalDonors, totalDonationRequests, pendingRequests, totalFunding };
}

module.exports = { dashboard, home, STATUS_KEYS };
