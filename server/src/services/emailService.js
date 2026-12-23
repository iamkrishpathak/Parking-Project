const fs = require('fs');
const path = require('path');
const { Resend } = require('resend');
const nodemailer = require('nodemailer');

const TEMPLATES_DIR = path.resolve(__dirname, '../templates');
const templateCache = new Map();
const INDIA_TIME_ZONE = 'Asia/Kolkata';

let customResendClient = null;
let cachedResendClient = null;
let cachedResendKey = null;

let customTransporter = null;
let cachedTransporter = null;
let cachedTransportKey = null;

const getResendClient = () => {
  if (customResendClient) return customResendClient;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !String(apiKey).trim()) {
    return null;
  }
  if (!cachedResendClient || cachedResendKey !== apiKey) {
    cachedResendClient = new Resend(apiKey.trim());
    cachedResendKey = apiKey;
  }
  return cachedResendClient;
};

const setResendClient = (client) => {
  customResendClient = client || null;
};

const getMailTransporter = () => {
  if (customTransporter) return customTransporter;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  if (!user || !String(user).trim() || !pass || !String(pass).trim()) {
    return null;
  }
  const host = (process.env.EMAIL_HOST || 'smtp.gmail.com').trim();
  const port = Number.parseInt(process.env.EMAIL_PORT, 10) || 587;
  const key = `${host}:${port}:${user}:${pass}`;
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: user.trim(),
        pass: pass.trim(),
      },
    });
    cachedTransportKey = key;
  }
  return cachedTransporter;
};

const setMailTransporter = (transporter) => {
  customTransporter = transporter || null;
};

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');

const getEmailFrom = () =>
  (process.env.EMAIL_FROM || process.env.EMAIL_USER || 'ParkBandhu <noreply@parkbandhu.com>').trim();

const getSupportEmail = () =>
  (process.env.SUPPORT_EMAIL || process.env.ADMIN_EMAIL || 'support@parkbandhu.com').trim();

const isValidEmail = (value) =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const sanitizeSubject = (value = '') =>
  String(value).replace(/[\r\n]+/g, ' ').trim().slice(0, 200);

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));

const loadTemplate = (templateName) => {
  if (templateCache.has(templateName)) {
    return templateCache.get(templateName);
  }
  const safeName = path.basename(templateName);
  const filePath = path.join(TEMPLATES_DIR, safeName);
  const content = fs.readFileSync(filePath, 'utf8');
  templateCache.set(templateName, content);
  return content;
};

const renderTemplate = (templateName, variables = {}) => {
  const raw = loadTemplate(templateName);
  const merged = {
    frontendUrl: getFrontendUrl(),
    supportEmail: getSupportEmail(),
    year: String(new Date().getFullYear()),
    ...variables,
  };
  return raw.replace(/\{\{(\w+)\}\}/g, (_match, key) => {
    if (!Object.prototype.hasOwnProperty.call(merged, key)) return '';
    return escapeHtml(merged[key] ?? '');
  });
};

const formatDateIST = (value) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

const formatTimeRangeIST = (startValue, endValue) => {
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 'N/A';
  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${fmt.format(start)} – ${fmt.format(end)} IST`;
};

const formatDuration = (startValue, endValue) => {
  const start = new Date(startValue);
  const end = new Date(endValue);
  const diffMs = end.getTime() - start.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'N/A';
  const totalMinutes = Math.round(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours && minutes) return `${hours} hr ${minutes} min`;
  if (hours) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return `${minutes} mins`;
};

const formatCurrencyINR = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}`;
};

const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  if (!isValidEmail(to)) {
    throw new Error('Invalid recipient email address');
  }

  const from = getEmailFrom();
  const cleanSubject = sanitizeSubject(subject);
  const recipient = to.trim();
  const cleanReplyTo = replyTo && isValidEmail(replyTo) ? replyTo.trim() : undefined;

  // Prefer Resend HTTPS API when configured (reliable on Render/cloud hosts).
  const resendClient = getResendClient();
  if (resendClient) {
    const payload = {
      from,
      to: [recipient],
      subject: cleanSubject,
      html,
    };
    if (text) payload.text = String(text);
    if (cleanReplyTo) payload.replyTo = cleanReplyTo;

    const response = await resendClient.emails.send(payload);
    if (response?.error) {
      throw new Error(response.error.message || 'Resend API rejected the email request');
    }
    return { id: response?.data?.id || response?.id || null, provider: 'resend' };
  }

  // Fallback to Nodemailer SMTP when RESEND_API_KEY is not configured.
  const transporter = getMailTransporter();
  if (!transporter) {
    throw new Error('Email service is not configured (set RESEND_API_KEY or EMAIL_USER/EMAIL_PASSWORD)');
  }

  const mailOptions = {
    from,
    to: recipient,
    subject: cleanSubject,
    html,
  };
  if (text) mailOptions.text = String(text);
  if (cleanReplyTo) mailOptions.replyTo = cleanReplyTo;

  const result = await transporter.sendMail(mailOptions);
  return { id: result?.messageId || null, accepted: result?.accepted || [], provider: 'smtp' };
};

const sendEmailSafe = async (options, contextLabel) => {
  try {
    const result = await sendEmail(options);
    console.info(`Email delivered [${contextLabel}]`, { id: result?.id || null });
    return { sent: true, id: result?.id || null };
  } catch (error) {
    console.error(`Email delivery failed [${contextLabel}]:`, error.message);
    return { sent: false, error: error.message };
  }
};

// 1. Welcome Email
const sendWelcomeEmail = async (user) => {
  if (!user?.email) return { sent: false, error: 'Missing user email' };
  const roleLabel = user.role === 'host' ? 'Parking Host' : 'Driver';
  const authMethodLabel = user.authProvider === 'google' ? 'Google Sign-In' : 'Email Registration';
  const dashboardPath = user.role === 'host' ? '/host' : '/driver';
  const html = renderTemplate('welcomeEmail.html', {
    userName: user.name || 'there',
    roleLabel,
    authMethodLabel,
    dashboardUrl: `${getFrontendUrl()}${dashboardPath}`,
  });

  return sendEmailSafe(
    {
      to: user.email,
      subject: 'Welcome to ParkBandhu!',
      html,
    },
    'welcome'
  );
};

// 2. Booking Confirmation Email
const sendBookingConfirmationEmail = async (booking) => {
  const driver = booking?.driverId;
  const space = booking?.spaceId;
  if (!driver?.email) return { sent: false, error: 'Missing driver email' };

  const locationText = [space?.title, space?.address].filter(Boolean).join(' — ') || 'ParkBandhu Space';
  const html = renderTemplate('bookingConfirmation.html', {
    userName: driver.name || 'Driver',
    bookingId: String(booking._id),
    parkingLocation: locationText,
    bookingDate: formatDateIST(booking.startTime),
    bookingTime: formatTimeRangeIST(booking.startTime, booking.endTime),
    duration: formatDuration(booking.startTime, booking.endTime),
    vehicleType: booking.vehicleType || 'car',
    totalAmount: formatCurrencyINR(booking.totalCost),
    paymentStatus: booking.paymentStatus || 'Pending',
    dashboardUrl: `${getFrontendUrl()}/driver`,
  });

  return sendEmailSafe(
    {
      to: driver.email,
      subject: `Booking Confirmed (#${String(booking._id).slice(-6).toUpperCase()}) - ParkBandhu`,
      html,
    },
    'booking_confirmation'
  );
};

// 3. Payment Receipt Email
const sendPaymentReceiptEmail = async (booking) => {
  const driver = booking?.driverId;
  const space = booking?.spaceId;
  if (!driver?.email) return { sent: false, error: 'Missing driver email' };
  if (!booking?.paymentVerifiedAt || booking?.paymentStatus !== 'Paid') {
    return { sent: false, error: 'Payment not verified' };
  }

  const locationText = [space?.title, space?.address].filter(Boolean).join(' — ') || 'ParkBandhu Space';
  const html = renderTemplate('paymentReceipt.html', {
    userName: driver.name || 'Driver',
    transactionId: booking.razorpayPaymentId || 'N/A',
    bookingId: String(booking._id),
    parkingLocation: locationText,
    paymentDate: formatDateIST(booking.paymentVerifiedAt),
    paymentStatus: booking.paymentStatus,
    amountPaid: formatCurrencyINR(booking.totalCost),
    dashboardUrl: `${getFrontendUrl()}/driver`,
  });

  return sendEmailSafe(
    {
      to: driver.email,
      subject: `Payment Receipt (#${String(booking._id).slice(-6).toUpperCase()}) - ParkBandhu`,
      html,
    },
    'payment_receipt'
  );
};

// 4. Booking Cancellation Email
const sendBookingCancellationEmail = async (booking, { refundStatus } = {}) => {
  const driver = booking?.driverId;
  const space = booking?.spaceId;
  if (!driver?.email) return { sent: false, error: 'Missing driver email' };

  const locationText = [space?.title, space?.address].filter(Boolean).join(' — ') || 'ParkBandhu Space';
  const computedRefundStatus =
    refundStatus ||
    (booking.paymentVerifiedAt
      ? 'Refund initiated (5-7 business days)'
      : 'No payment collected (no refund required)');

  const html = renderTemplate('bookingCancellation.html', {
    userName: driver.name || 'Driver',
    bookingId: String(booking._id),
    parkingLocation: locationText,
    bookingDate: formatDateIST(booking.startTime),
    bookingTime: formatTimeRangeIST(booking.startTime, booking.endTime),
    cancelledAt: formatDateIST(booking.cancelledAt || new Date()),
    refundStatus: computedRefundStatus,
  });

  return sendEmailSafe(
    {
      to: driver.email,
      subject: `Booking Cancelled (#${String(booking._id).slice(-6).toUpperCase()}) - ParkBandhu`,
      html,
    },
    'booking_cancellation'
  );
};

// 5. Booking Reminder Email
const sendBookingReminderEmail = async (booking) => {
  const driver = booking?.driverId;
  const space = booking?.spaceId;
  if (!driver?.email) return { sent: false, error: 'Missing driver email' };

  const locationText = [space?.title, space?.address].filter(Boolean).join(' — ') || 'ParkBandhu Space';
  const html = renderTemplate('bookingReminder.html', {
    userName: driver.name || 'Driver',
    bookingId: String(booking._id),
    parkingLocation: locationText,
    bookingDate: formatDateIST(booking.startTime),
    bookingTime: formatTimeRangeIST(booking.startTime, booking.endTime),
    duration: formatDuration(booking.startTime, booking.endTime),
    vehicleType: booking.vehicleType || 'car',
    dashboardUrl: `${getFrontendUrl()}/driver`,
  });

  return sendEmailSafe(
    {
      to: driver.email,
      subject: `Upcoming Parking Reminder (#${String(booking._id).slice(-6).toUpperCase()}) - ParkBandhu`,
      html,
    },
    'booking_reminder'
  );
};

// 6. Host Application Received Email
const sendHostApplicationEmail = async ({ email, name, submissionType, details }) => {
  if (!email) return { sent: false, error: 'Missing host email' };

  const isListing = submissionType === 'Parking Space Listing';
  const html = renderTemplate('hostApplication.html', {
    userName: name || 'Host',
    heading: isListing ? 'Parking Listing Submitted for Review' : 'Host KYC Application Received',
    introText: isListing
      ? 'We have received your parking space listing and verification evidence for review.'
      : 'We have received your host KYC verification documents and will review them shortly.',
    submissionType: submissionType || 'Host Verification',
    submissionDetails: details || 'Verification submission',
    dashboardUrl: `${getFrontendUrl()}/host`,
  });

  return sendEmailSafe(
    {
      to: email,
      subject: `${submissionType || 'Host Application'} Received - ParkBandhu`,
      html,
    },
    'host_application'
  );
};

// 7. Host / Listing Approval or Rejection Email
const sendHostApprovalEmail = async ({
  email,
  name,
  targetTitle,
  status,
  reason = '',
  actionPath = '/host',
  actionLabel = 'Open Host Dashboard',
}) => {
  if (!email) return { sent: false, error: 'Missing host email' };

  const isApproved = status === 'approved';
  const isActionRequired = status === 'action_required';
  const badgeColor = isApproved ? '#10b981' : isActionRequired ? '#f59e0b' : '#ef4444';
  const statusLabel = isApproved ? 'Approved' : isActionRequired ? 'Changes Requested' : 'Rejected';
  const heading = isApproved
    ? 'Verification Approved!'
    : isActionRequired
      ? 'Action Required on Your Submission'
      : 'Verification Not Approved';
  const summaryText = isApproved
    ? 'Great news! Your submission has been approved by the ParkBandhu verification team.'
    : isActionRequired
      ? 'Our verification team reviewed your submission and requested a few updates before approval.'
      : 'Unfortunately, your submission could not be approved at this time.';

  const html = renderTemplate('hostApproval.html', {
    userName: name || 'Host',
    badgeColor,
    statusLabel,
    heading,
    summaryText,
    targetTitle: targetTitle || 'Host Verification',
    notes: reason || (isApproved ? 'All verification checks passed.' : 'Please review your dashboard for details.'),
    actionUrl: `${getFrontendUrl()}${actionPath}`,
    actionLabel,
  });

  return sendEmailSafe(
    {
      to: email,
      subject: `${targetTitle || 'Host Verification'} ${statusLabel} - ParkBandhu`,
      html,
    },
    'host_approval'
  );
};

// --- Compatibility wrappers for existing controllers ---

const sendKYCApprovedEmail = async (userEmail, userName) =>
  sendHostApprovalEmail({
    email: userEmail,
    name: userName,
    targetTitle: 'Host KYC Verification',
    status: 'approved',
    reason: 'Your identity and address documents have been verified. You can now list parking spaces.',
    actionPath: '/host',
    actionLabel: 'Go to Host Dashboard',
  });

const sendKYCRejectedEmail = async (userEmail, userName, reason) =>
  sendHostApprovalEmail({
    email: userEmail,
    name: userName,
    targetTitle: 'Host KYC Verification',
    status: 'rejected',
    reason: reason || 'Your KYC documents did not meet our verification requirements.',
    actionPath: '/host-kyc',
    actionLabel: 'Resubmit KYC',
  });

const sendDocumentRequestEmail = async (userEmail, userName, documents = [], message = '') => {
  const docList = Array.isArray(documents) ? documents.join(', ') : '';
  const combinedNotes = [docList ? `Documents needed: ${docList}.` : '', message].filter(Boolean).join(' ');
  return sendHostApprovalEmail({
    email: userEmail,
    name: userName,
    targetTitle: 'Host KYC Documents',
    status: 'action_required',
    reason: combinedNotes || 'Additional documents are required to complete your verification.',
    actionPath: '/host-kyc',
    actionLabel: 'Upload Documents',
  });
};

const sendKYCSubmittedNotificationToAdmin = async (userName, userEmail, role) => {
  const adminEmail = process.env.ADMIN_EMAIL || process.env.SUPPORT_EMAIL;
  if (!adminEmail) return { sent: false, error: 'ADMIN_EMAIL not configured' };

  const html = renderTemplate('hostApplication.html', {
    userName: 'Admin',
    heading: 'New KYC Submission Received',
    introText: `A new KYC submission from ${userName} (${userEmail}) is awaiting review.`,
    submissionType: role === 'host' ? 'Parking Host KYC' : 'Driver KYC',
    submissionDetails: `${userName} (${userEmail})`,
    dashboardUrl: `${getFrontendUrl()}/admin`,
  });

  return sendEmailSafe(
    {
      to: adminEmail,
      subject: `New KYC Submission - ${userName} (${role})`,
      html,
    },
    'admin_kyc_notification'
  );
};

const sendSpaceReviewNotificationEmail = async ({ host, space, status, reason }) => {
  if (!host?.email || !['approved', 'rejected', 'action_required'].includes(status)) {
    return { sent: false, error: 'Skipped space review email' };
  }
  const listingTitle = space?.title || space?.address || 'Parking Space Listing';
  return sendHostApprovalEmail({
    email: host.email,
    name: host.name,
    targetTitle: `Listing: ${listingTitle}`,
    status,
    reason,
    actionPath: '/host',
    actionLabel: status === 'approved' ? 'View Live Listing' : 'Update Listing',
  });
};

const sendPasswordResetEmail = async (userEmail, userName, resetUrl) => {
  const html = `
    <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background-color: #050505; color: #ffffff; padding: 24px 32px;">
        <h1 style="margin: 0; font-size: 22px;">Reset your ParkBandhu password</h1>
      </div>
      <div style="padding: 32px;">
        <p>Hi ${escapeHtml(userName || 'there')},</p>
        <p style="line-height: 1.6; color: #475569;">We received a request to reset your ParkBandhu password. Use the button below within 30 minutes to choose a new password.</p>
        <p style="text-align: center; margin: 28px 0;">
          <a href="${escapeHtml(resetUrl)}" style="background-color: #0ea5e9; color: #ffffff; padding: 12px 26px; text-decoration: none; border-radius: 999px; display: inline-block; font-weight: 700;">Reset password</a>
        </p>
        <p style="font-size: 13px; color: #64748b;">If you did not request this, you can safely ignore this email.</p>
      </div>
    </div>
  `;
  return sendEmail({
    to: userEmail,
    subject: 'Reset your ParkBandhu password',
    html,
  });
};

const sendEmailVerification = async (userEmail, userName, verificationUrl) => {
  const html = `
    <div style="font-family: 'Inter', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background-color: #050505; color: #ffffff; padding: 24px 32px;">
        <h1 style="margin: 0; font-size: 22px;">Verify your ParkBandhu email</h1>
      </div>
      <div style="padding: 32px;">
        <p>Hi ${escapeHtml(userName || 'there')},</p>
        <p style="line-height: 1.6; color: #475569;">Confirm this email address to book a parking space or publish a listing on ParkBandhu.</p>
        <p style="text-align: center; margin: 28px 0;">
          <a href="${escapeHtml(verificationUrl)}" style="background-color: #0ea5e9; color: #ffffff; padding: 12px 26px; text-decoration: none; border-radius: 999px; display: inline-block; font-weight: 700;">Verify email</a>
        </p>
        <p style="font-size: 13px; color: #64748b;">This link expires in 24 hours. If you did not create this account, you can ignore this email.</p>
      </div>
    </div>
  `;
  return sendEmail({
    to: userEmail,
    subject: 'Verify your ParkBandhu email address',
    html,
  });
};

const sendContactMessage = async ({ name, email, subject, message }) => {
  const recipient = getSupportEmail();
  const safeName = escapeHtml(name);
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message);
  return sendEmail({
    to: recipient,
    replyTo: email,
    subject: `ParkBandhu contact: ${sanitizeSubject(subject).slice(0, 150)}`,
    text: `Message from ${name} (${email})\n\n${subject}\n\n${message}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
        <h1 style="color: #0369a1;">ParkBandhu contact message</h1>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <div style="white-space: pre-wrap; border: 1px solid #dbeafe; border-radius: 12px; padding: 16px;">${safeMessage}</div>
      </div>
    `,
  });
};

const CAMPAIGN_DEFAULTS = {
  host: {
    template: 'hostCampaign.html',
    subject: 'List Your Parking Space & Start Earning — ParkBandhu',
    headline: 'Earn Extra Income by Listing Your Parking Space',
    message:
      'Have an unused driveway, garage, or parking spot? List it on ParkBandhu in just a few minutes and start earning from verified drivers looking for safe, convenient parking near you.',
    ctaUrl: 'https://parkbandhu.vercel.app/host',
  },
  driver: {
    template: 'driverCampaign.html',
    subject: 'Hassle-Free Parking at Lower Costs — ParkBandhu',
    headline: 'Park Smarter with Hassle-Free Spots at Lower Costs',
    message:
      'Stop circling the block or overpaying at crowded lots. Discover verified neighborhood parking spaces on ParkBandhu, book your spot in seconds, and enjoy stress-free parking at lower costs.',
    ctaUrl: 'https://parkbandhu.vercel.app/driver',
  },
};

const getCampaignDefaults = (audience) => {
  const config = CAMPAIGN_DEFAULTS[audience];
  if (!config) {
    throw new Error(`Unsupported campaign audience: ${audience}`);
  }
  return {
    subject: config.subject,
    headline: config.headline,
    message: config.message,
    ctaUrl: config.ctaUrl,
  };
};

const buildCampaignEmail = (audience, overrides = {}) => {
  const config = CAMPAIGN_DEFAULTS[audience];
  if (!config) {
    throw new Error(`Unsupported campaign audience: ${audience}`);
  }
  const subject = String(overrides.subject || '').trim() || config.subject;
  const headline = String(overrides.headline || '').trim() || config.headline;
  const message = String(overrides.message || '').trim() || config.message;
  const ctaUrl = config.ctaUrl;
  const userName = String(overrides.userName || '').trim() || 'there';

  const html = renderTemplate(config.template, {
    userName,
    headline,
    message,
    ctaUrl,
    supportEmail: 'parkbandhu@gmail.com',
  });

  const text = `Hi ${userName},\n\n${headline}\n\n${message}\n\n${ctaUrl}\n\n— ParkBandhu`;

  return { subject: sanitizeSubject(subject), headline, message, ctaUrl, html, text };
};

const sendBulkCampaignEmails = async ({
  audience,
  users = [],
  customContent = {},
  concurrency = 5,
}) => {
  const batchSize = Math.max(1, Math.min(20, Number(concurrency) || 5));
  const seenEmails = new Set();
  const recipients = [];
  for (const user of users) {
    const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!isValidEmail(email) || seenEmails.has(email)) continue;
    seenEmails.add(email);
    recipients.push({ email, name: user?.name || 'there' });
  }

  let sent = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < recipients.length; i += batchSize) {
    const batch = recipients.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((recipient) => {
        const { subject, html, text } = buildCampaignEmail(audience, {
          ...customContent,
          userName: recipient.name,
        });
        return sendEmailSafe(
          { to: recipient.email, subject, html, text },
          `campaign_${audience}`
        ).then((outcome) => ({ recipient: recipient.email, outcome }));
      })
    );

    for (const { recipient, outcome } of results) {
      if (outcome.sent) {
        sent += 1;
      } else {
        failed += 1;
        if (errors.length < 10) {
          errors.push({ email: recipient, error: outcome.error || 'Delivery failed' });
        }
      }
    }
  }

  return {
    audience,
    total: recipients.length,
    sent,
    failed,
    errors,
  };
};

module.exports = {
  setResendClient,
  setMailTransporter,
  escapeHtml,
  renderTemplate,
  sendEmail,
  sendEmailSafe,
  sendWelcomeEmail,
  sendBookingConfirmationEmail,
  sendPaymentReceiptEmail,
  sendBookingCancellationEmail,
  sendBookingReminderEmail,
  sendHostApplicationEmail,
  sendHostApprovalEmail,
  sendSpaceReviewNotificationEmail,
  sendKYCApprovedEmail,
  sendKYCRejectedEmail,
  sendDocumentRequestEmail,
  sendKYCSubmittedNotificationToAdmin,
  sendPasswordResetEmail,
  sendEmailVerification,
  sendContactMessage,
  getCampaignDefaults,
  buildCampaignEmail,
  sendBulkCampaignEmails,
};
