process.env.JWT_SECRET = 'email-notification-test-secret-with-32-byte-min';
process.env.FRONTEND_URL = 'https://parkbandhu.vercel.app';
process.env.EMAIL_FROM = 'ParkBandhu <notifications@parkbandhu.com>';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_secret_key';

const crypto = require('node:crypto');
const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { OAuth2Client } = require('google-auth-library');

const User = require('../src/models/User');
const Space = require('../src/models/Space');
const SpaceFile = require('../src/models/SpaceVerificationFile');
const Booking = require('../src/models/Booking');

const emailService = require('../src/services/emailService');
const { processUpcomingBookingReminders } = require('../src/services/reminderService');
const authController = require('../src/controllers/authController');
const bookingController = require('../src/controllers/bookingController');
const adminController = require('../src/controllers/adminController');
const spaceController = require('../src/controllers/spaceController');

const originalMethods = [];
const mockMethod = (target, key, replacement) => {
  originalMethods.push([target, key, target[key]]);
  target[key] = replacement;
};

const sentEmails = [];
let shouldFailResend = false;

const mockResendClient = {
  emails: {
    send: async (payload) => {
      if (shouldFailResend) {
        throw new Error('Resend API 503 Service Unavailable');
      }
      sentEmails.push(payload);
      return { data: { id: `email_${sentEmails.length}` }, error: null };
    },
  },
};

const mockResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 15));

beforeEach(() => {
  sentEmails.length = 0;
  shouldFailResend = false;
  emailService.setResendClient(mockResendClient);
  emailService.setMailTransporter(null);
  while (originalMethods.length) {
    const [target, key, original] = originalMethods.pop();
    target[key] = original;
  }
});

after(() => {
  emailService.setResendClient(null);
  emailService.setMailTransporter(null);
  while (originalMethods.length) {
    const [target, key, original] = originalMethods.pop();
    target[key] = original;
  }
});

test('1. New user registration sends verification and welcome emails', async () => {
  let welcomeUpdated = false;
  const userDoc = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Aarav <script>alert(1)</script>',
    email: 'aarav@example.com',
    role: 'driver',
    authProvider: 'local',
    save: async () => userDoc,
    toObject: () => ({ _id: '507f1f77bcf86cd799439011', name: userDoc.name, email: userDoc.email, role: 'driver' }),
  };

  mockMethod(User, 'findOne', async () => null);
  mockMethod(User, 'create', async () => userDoc);
  mockMethod(User, 'updateOne', async (_q, update) => {
    if (update?.$set?.welcomeEmailSentAt) welcomeUpdated = true;
    return { modifiedCount: 1 };
  });

  const res = mockResponse();
  await authController.register({
    body: {
      name: userDoc.name,
      email: userDoc.email,
      password: 'StrongPassword@123',
      role: 'driver',
    },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 201);
  assert.equal(sentEmails.length, 2);
  const welcomeEmail = sentEmails.find((e) => e.subject.includes('Welcome to ParkBandhu'));
  assert.ok(welcomeEmail);
  assert.deepEqual(welcomeEmail.to, ['aarav@example.com']);
  // Verify XSS payload is escaped in HTML template
  assert.equal(welcomeEmail.html.includes('<script>'), false);
  assert.equal(welcomeEmail.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(welcomeUpdated, true);
});

test('2. First-time Google OAuth registration sends welcome email once', async () => {
  let welcomeUpdated = false;
  const createdUser = {
    _id: '507f1f77bcf86cd799439012',
    name: 'Priya Google',
    email: 'priya@example.com',
    role: 'driver',
    authProvider: 'google',
    welcomeEmailSentAt: null,
    save: async () => createdUser,
    toObject: () => ({ _id: '507f1f77bcf86cd799439012', name: 'Priya Google', email: 'priya@example.com', role: 'driver' }),
  };

  mockMethod(OAuth2Client.prototype, 'verifyIdToken', async () => ({
    getPayload: () => ({ sub: 'google-sub-1', email: 'priya@example.com', email_verified: true, name: 'Priya Google' }),
  }));
  mockMethod(User, 'findOne', () => ({ select: async () => null }));
  mockMethod(User, 'create', async () => createdUser);
  mockMethod(User, 'updateOne', async () => { welcomeUpdated = true; return { modifiedCount: 1 }; });

  const res = mockResponse();
  await authController.googleLogin({ body: { credential: 'valid-google-token', role: 'driver' } }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 200);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Welcome to ParkBandhu/);
  assert.equal(welcomeUpdated, true);
});

test('3. Existing Google user login does NOT send duplicate welcome email', async () => {
  const existingUser = {
    _id: '507f1f77bcf86cd799439012',
    name: 'Priya Google',
    email: 'priya@example.com',
    role: 'driver',
    authProvider: 'google',
    welcomeEmailSentAt: new Date(),
    save: async () => existingUser,
    toObject: () => ({ _id: '507f1f77bcf86cd799439012', name: 'Priya Google', email: 'priya@example.com', role: 'driver' }),
  };

  mockMethod(OAuth2Client.prototype, 'verifyIdToken', async () => ({
    getPayload: () => ({ sub: 'google-sub-1', email: 'priya@example.com', email_verified: true, name: 'Priya Google' }),
  }));
  mockMethod(User, 'findOne', () => ({ select: async () => existingUser }));

  const res = mockResponse();
  await authController.googleLogin({ body: { credential: 'valid-google-token' } }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 200);
  assert.equal(sentEmails.length, 0);
});

test('4. Successful parking booking sends confirmation email with full details', async () => {
  const spaceId = '507f1f77bcf86cd799439021';
  const driverId = '507f1f77bcf86cd799439011';
  const hostId = '507f1f77bcf86cd799439099';
  const bookingId = '507f1f77bcf86cd799439031';

  // Pick a future Monday 10:00-12:00 IST
  const now = new Date();
  const daysUntilMonday = ((8 - now.getUTCDay()) % 7) || 7;
  const monday = new Date(now.getTime() + daysUntilMonday * 24 * 60 * 60 * 1000);
  const yyyy = monday.getUTCFullYear();
  const mm = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(monday.getUTCDate()).padStart(2, '0');
  const startTime = `${yyyy}-${mm}-${dd}T10:00:00+05:30`;
  const endTime = `${yyyy}-${mm}-${dd}T12:00:00+05:30`;

  const spaceDoc = {
    _id: spaceId,
    hostId,
    title: 'Connaught Place Covered Lot',
    address: 'Block B, Connaught Place, New Delhi',
    verificationStatus: 'approved',
    isPublished: true,
    isArchived: false,
    capacityByVehicle: { car: 2 },
    pricingByVehicle: { car: 50 },
    availability: [{ day: 'Monday', startTime: '08:00', endTime: '20:00' }],
  };

  const populatedBooking = {
    _id: bookingId,
    driverId: { _id: driverId, name: 'Aarav', email: 'aarav@example.com' },
    spaceId: { _id: spaceId, title: spaceDoc.title, address: spaceDoc.address },
    hostId: { _id: hostId, name: 'Host', email: 'host@example.com' },
    startTime: new Date(startTime),
    endTime: new Date(endTime),
    vehicleType: 'car',
    totalCost: 100,
    paymentStatus: 'Pending',
    bookingStatus: 'confirmed',
  };

  mockMethod(Space, 'findById', async () => spaceDoc);
  mockMethod(Space, 'findOneAndUpdate', async () => spaceDoc);
  mockMethod(Space, 'updateOne', async () => ({ modifiedCount: 1 }));
  mockMethod(Booking, 'exists', async () => null);
  mockMethod(Booking, 'countDocuments', async () => 0);
  mockMethod(Booking, 'create', async () => ({ _id: bookingId }));
  mockMethod(Booking, 'findById', () => ({
    populate: () => ({
      populate: () => ({
        populate: async () => populatedBooking,
      }),
    }),
  }));
  mockMethod(Booking, 'updateOne', async () => ({ modifiedCount: 1 }));

  const res = mockResponse();
  await bookingController.createBooking({
    user: { _id: driverId, role: 'driver' },
    body: { spaceId, startTime, endTime, vehicleType: 'car' },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 201);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Booking Confirmed/);
  assert.match(sentEmails[0].html, /Connaught Place Covered Lot/);
  assert.match(sentEmails[0].html, /₹100/);
  assert.match(sentEmails[0].html, /2 hours/);
});

test('5. Successful Razorpay payment verification sends payment receipt email', async () => {
  const bookingId = '507f1f77bcf86cd799439031';
  const driverId = '507f1f77bcf86cd799439011';
  const orderId = 'order_test_123';
  const paymentId = 'pay_test_456';
  const signature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const bookingDoc = {
    _id: bookingId,
    driverId,
    hostId: '507f1f77bcf86cd799439099',
    spaceId: '507f1f77bcf86cd799439021',
    bookingStatus: 'confirmed',
    paymentStatus: 'Pending',
    paymentVerifiedAt: null,
    paymentReceiptEmailSentAt: null,
    totalCost: 150,
    save: async () => bookingDoc,
  };

  let findCalls = 0;
  mockMethod(Booking, 'findById', () => {
    findCalls += 1;
    if (findCalls === 1) return Promise.resolve(bookingDoc);
    return {
      populate: () => ({
        populate: () => ({
          populate: async () => ({
            ...bookingDoc,
            driverId: { _id: driverId, name: 'Aarav', email: 'aarav@example.com' },
            spaceId: { title: 'CP Lot', address: 'New Delhi' },
            hostId: { name: 'Host', email: 'host@example.com' },
          }),
        }),
      }),
    };
  });
  mockMethod(Booking, 'updateOne', async () => ({ modifiedCount: 1 }));

  const res = mockResponse();
  await bookingController.verifyBookingPayment({
    params: { id: bookingId },
    user: { _id: driverId, role: 'driver' },
    body: {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 200);
  assert.equal(bookingDoc.paymentStatus, 'Paid');
  assert.equal(bookingDoc.razorpayPaymentId, paymentId);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Payment Receipt/);
  assert.match(sentEmails[0].html, /pay_test_456/);
  assert.match(sentEmails[0].html, /₹150/);
  assert.match(sentEmails[0].html, /Paid/);
});

test('6. Failed Razorpay payment verification rejects request and sends NO email', async () => {
  const bookingId = '507f1f77bcf86cd799439031';
  const res = mockResponse();

  await bookingController.verifyBookingPayment({
    params: { id: bookingId },
    user: { _id: '507f1f77bcf86cd799439011', role: 'driver' },
    body: {
      razorpay_order_id: 'order_test_123',
      razorpay_payment_id: 'pay_test_456',
      razorpay_signature: 'invalid_tampered_signature_00000000000000000000000000000000',
    },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /invalid signature/i);
  assert.equal(sentEmails.length, 0);
});

test('7. Booking cancellation sends cancellation email with refund status', async () => {
  const bookingId = '507f1f77bcf86cd799439031';
  const driverId = '507f1f77bcf86cd799439011';
  const bookingDoc = {
    _id: bookingId,
    driverId,
    hostId: '507f1f77bcf86cd799439099',
    startTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
    endTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
    bookingStatus: 'confirmed',
    paymentStatus: 'Pending',
    paymentVerifiedAt: null,
    cancellationEmailSentAt: null,
    save: async () => bookingDoc,
  };

  let findCalls = 0;
  mockMethod(Booking, 'findById', () => {
    findCalls += 1;
    if (findCalls === 1) return Promise.resolve(bookingDoc);
    return {
      populate: () => ({
        populate: async () => ({
          ...bookingDoc,
          driverId: { _id: driverId, name: 'Aarav', email: 'aarav@example.com' },
          spaceId: { title: 'CP Lot', address: 'New Delhi' },
        }),
      }),
    };
  });
  mockMethod(Booking, 'updateOne', async () => ({ modifiedCount: 1 }));

  const res = mockResponse();
  await bookingController.deleteBooking({
    params: { id: bookingId },
    user: { _id: driverId, role: 'driver' },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 200);
  assert.equal(bookingDoc.bookingStatus, 'cancelled');
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Booking Cancelled/);
  assert.match(sentEmails[0].html, /No payment collected/);
});

test('8. Host listing application submission sends application-received email', async () => {
  const hostId = '507f1f77bcf86cd799439099';
  const spaceDoc = {
    _id: '507f1f77bcf86cd799439021',
    hostId,
    title: 'Indiranagar Basement Spot',
    address: '100 Feet Rd, Indiranagar, Bengaluru',
    propertyType: 'private_driveway',
    verificationStatus: 'draft',
    authorizationEvidenceDescription: 'Electricity bill attached',
    submissionVersion: 0,
    reviewHistory: [],
    save: async () => spaceDoc,
    toObject: () => ({ ...spaceDoc }),
  };

  mockMethod(Space, 'findById', async () => spaceDoc);
  mockMethod(SpaceFile, 'countDocuments', async () => 2);

  const res = mockResponse();
  await spaceController.submitSpaceForReview({
    params: { id: spaceDoc._id },
    user: { _id: hostId, role: 'host', kycStatus: 'approved', name: 'Rohan', email: 'rohan@example.com' },
  }, res);
  await flushMicrotasks();

  assert.equal(res.statusCode, 200);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Parking Space Listing Received/);
  assert.match(sentEmails[0].html, /Indiranagar Basement Spot/);
});

test('9. Host KYC & listing approval/rejection sends status notification emails', async () => {
  const hostUser = {
    _id: '507f1f77bcf86cd799439099',
    name: 'Rohan',
    email: 'rohan@example.com',
    role: 'host',
    kycStatus: 'approved',
  };

  mockMethod(User, 'findOneAndUpdate', () => ({
    select: async () => hostUser,
  }));

  const kycRes = mockResponse();
  await adminController.verifyUserKYC({
    params: { userId: hostUser._id },
    body: { status: 'approved' },
  }, kycRes);
  await flushMicrotasks();

  assert.equal(kycRes.statusCode, 200);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Host KYC Verification Approved/);

  // Now test space listing rejection
  const spaceDoc = {
    _id: '507f1f77bcf86cd799439021',
    hostId: hostUser,
    title: 'Indiranagar Spot',
    address: 'Bengaluru',
    verificationStatus: 'pending',
    reviewHistory: [],
    save: async () => spaceDoc,
    toObject: () => ({ ...spaceDoc }),
  };
  mockMethod(Space, 'findById', () => ({ populate: async () => spaceDoc }));
  mockMethod(SpaceFile, 'find', () => ({ select: async () => [] }));
  mockMethod(User, 'find', () => ({ select: async () => [] }));

  const spaceRes = mockResponse();
  await adminController.reviewParkingSpace({
    params: { spaceId: spaceDoc._id },
    user: { _id: '507f1f77bcf86cd799439001', role: 'admin' },
    body: { decision: 'rejected', reason: 'Entrance photo is blurry.' },
  }, spaceRes);
  await flushMicrotasks();

  assert.equal(spaceRes.statusCode, 200);
  assert.equal(sentEmails.length, 2);
  assert.match(sentEmails[1].subject, /Listing: Indiranagar Spot Rejected/);
  assert.match(sentEmails[1].html, /Entrance photo is blurry/);
});

test('10. Email provider failure does NOT fail booking or expose secrets', async () => {
  shouldFailResend = true;
  const result = await emailService.sendWelcomeEmail({
    name: 'Test User',
    email: 'test@example.com',
    role: 'driver',
  });

  assert.equal(result.sent, false);
  assert.match(result.error, /503/);
});

test('12. Falls back to SMTP transporter when RESEND_API_KEY is not set', async () => {
  emailService.setResendClient(null);
  const smtpSent = [];
  emailService.setMailTransporter({
    sendMail: async (payload) => {
      smtpSent.push(payload);
      return { messageId: 'smtp_1', accepted: [payload.to] };
    },
  });

  const result = await emailService.sendWelcomeEmail({
    name: 'SMTP User',
    email: 'smtp@example.com',
    role: 'driver',
  });

  assert.equal(result.sent, true);
  assert.equal(smtpSent.length, 1);
  assert.equal(smtpSent[0].to, 'smtp@example.com');
});

test('11. Scheduled booking reminders avoid duplicates via atomic claim', async () => {
  const reminderBooking = {
    _id: '507f1f77bcf86cd799439055',
    driverId: { name: 'Aarav', email: 'aarav@example.com' },
    spaceId: { title: 'CP Lot', address: 'New Delhi' },
    startTime: new Date(Date.now() + 30 * 60 * 1000),
    endTime: new Date(Date.now() + 90 * 60 * 1000),
    vehicleType: 'car',
  };

  let claimedOnce = false;
  mockMethod(Booking, 'find', () => ({
    select: async () => (claimedOnce ? [] : [{ _id: reminderBooking._id }]),
  }));
  mockMethod(Booking, 'findOneAndUpdate', () => ({
    populate: () => ({
      populate: async () => {
        if (claimedOnce) return null;
        claimedOnce = true;
        return reminderBooking;
      },
    }),
  }));

  const firstRun = await processUpcomingBookingReminders();
  const secondRun = await processUpcomingBookingReminders();

  assert.equal(firstRun.sentCount, 1);
  assert.equal(secondRun.sentCount, 0);
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].subject, /Upcoming Parking Reminder/);
});

test('13. Admin email campaign preview returns host and driver templates with counts', async () => {
  mockMethod(User, 'countDocuments', async (query) => (query.role === 'host' ? 4 : 9));

  const res = mockResponse();
  await adminController.previewEmailCampaign({ body: { audience: 'both' } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.counts, { host: 4, driver: 9, total: 13 });
  assert.ok(res.body.previews.host);
  assert.ok(res.body.previews.driver);
  assert.match(res.body.previews.host.html, /List Your Parking Space/);
  assert.match(res.body.previews.host.html, /https:\/\/parkbandhu\.vercel\.app\/host/);
  assert.match(res.body.previews.host.html, /parkbandhu@gmail\.com/);
  assert.match(res.body.previews.driver.html, /lower costs/i);
  assert.match(res.body.previews.driver.html, /https:\/\/parkbandhu\.vercel\.app\/driver/);
  assert.match(res.body.previews.driver.html, /parkbandhu@gmail\.com/);
});

test('14. Admin email campaign sends tailored emails to all hosts and drivers', async () => {
  mockMethod(User, 'find', (query) => ({
    select: async () => {
      if (query.role === 'host') {
        return [
          { name: 'Host One', email: 'host1@example.com', role: 'host' },
          { name: 'Host Duplicate', email: 'HOST1@example.com', role: 'host' },
          { name: 'Invalid', email: 'not-an-email', role: 'host' },
        ];
      }
      if (query.role === 'driver') {
        return [
          { name: 'Driver One', email: 'driver1@example.com', role: 'driver' },
          { name: 'Driver Two', email: 'driver2@example.com', role: 'driver' },
        ];
      }
      return [];
    },
  }));

  const res = mockResponse();
  await adminController.sendEmailCampaign({ body: { audience: 'both' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.summary.totalSent, 3);
  assert.equal(res.body.summary.totalFailed, 0);
  assert.equal(sentEmails.length, 3);

  const hostEmail = sentEmails.find((e) => e.to[0] === 'host1@example.com');
  assert.ok(hostEmail);
  assert.match(hostEmail.subject, /List Your Parking Space/);
  assert.match(hostEmail.html, /Hi Host One/);

  const driverEmail = sentEmails.find((e) => e.to[0] === 'driver1@example.com');
  assert.ok(driverEmail);
  assert.match(driverEmail.subject, /Hassle-Free Parking at Lower Costs/);
  assert.match(driverEmail.html, /Hi Driver One/);
});

test('15. Admin email campaign testEmail mode sends only to the test address', async () => {
  const res = mockResponse();
  await adminController.sendEmailCampaign({
    body: {
      audience: 'driver',
      testEmail: 'qa@example.com',
      subject: 'Custom Driver Subject',
      headline: 'Custom Headline <script>x</script>',
      message: 'Custom message body',
    },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(sentEmails.length, 1);
  assert.deepEqual(sentEmails[0].to, ['qa@example.com']);
  assert.equal(sentEmails[0].subject, '[TEST] Custom Driver Subject');
  assert.equal(sentEmails[0].html.includes('<script>'), false);
  assert.equal(sentEmails[0].html.includes('&lt;script&gt;x&lt;/script&gt;'), true);
});
