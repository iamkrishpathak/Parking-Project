const Booking = require('../models/Booking');
const { sendBookingReminderEmail } = require('./emailService');

const DEFAULT_REMINDER_WINDOW_MINUTES = 60;
const DEFAULT_REMINDER_INTERVAL_MS = 5 * 60 * 1000;

const processUpcomingBookingReminders = async ({
  now = new Date(),
  windowMinutes = Number(process.env.BOOKING_REMINDER_WINDOW_MINUTES) || DEFAULT_REMINDER_WINDOW_MINUTES,
  sendReminder = sendBookingReminderEmail,
} = {}) => {
  const windowEnd = new Date(now.getTime() + windowMinutes * 60 * 1000);

  const candidates = await Booking.find({
    bookingStatus: 'confirmed',
    reminderEmailSentAt: null,
    startTime: { $gt: now, $lte: windowEnd },
  }).select('_id');

  let sentCount = 0;
  let failedCount = 0;

  for (const candidate of candidates) {
    const claimed = await Booking.findOneAndUpdate(
      {
        _id: candidate._id,
        bookingStatus: 'confirmed',
        reminderEmailSentAt: null,
      },
      { $set: { reminderEmailSentAt: new Date() } },
      { new: true }
    )
      .populate('driverId', 'name email')
      .populate('spaceId', 'title address');

    if (!claimed) continue;

    const result = await sendReminder(claimed);
    if (result?.sent) {
      sentCount += 1;
    } else {
      failedCount += 1;
      // Release the claim so a transient provider error can be retried next cycle.
      await Booking.updateOne(
        { _id: claimed._id },
        { $set: { reminderEmailSentAt: null } }
      ).catch(() => {});
    }
  }

  return { checked: candidates.length, sentCount, failedCount };
};

const startBookingReminderScheduler = ({
  intervalMs = Number(process.env.BOOKING_REMINDER_INTERVAL_MS) || DEFAULT_REMINDER_INTERVAL_MS,
} = {}) => {
  const runCheck = () => {
    processUpcomingBookingReminders().catch((error) => {
      console.error('Booking reminder scheduler error:', error.message);
    });
  };

  const timer = setInterval(runCheck, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
};

module.exports = {
  processUpcomingBookingReminders,
  startBookingReminderScheduler,
};
