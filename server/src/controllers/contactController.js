const { sendContactMessage } = require('../utils/emailService');

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

exports.submitContactMessage = async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (!name || name.length > 100) {
    return res.status(400).json({ message: 'Enter your name (up to 100 characters).' });
  }
  if (!isValidEmail(email) || email.length > 254) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (!subject || subject.length > 150) {
    return res.status(400).json({ message: 'Enter a subject (up to 150 characters).' });
  }
  if (!message || message.length > 5000) {
    return res.status(400).json({ message: 'Enter a message (up to 5,000 characters).' });
  }

  try {
    await sendContactMessage({ name, email, subject, message });
    return res.json({ message: 'Thanks for contacting ParkBandhu. Your message has been sent.' });
  } catch (error) {
    console.error('Contact message delivery failed:', error.message);
    return res.status(503).json({ message: 'The contact form is temporarily unavailable. Please email parkbandhu@gmail.com.' });
  }
};
