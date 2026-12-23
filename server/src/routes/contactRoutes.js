const express = require('express');
const rateLimit = require('../middleware/rateLimit');
const { submitContactMessage } = require('../controllers/contactController');

const router = express.Router();

router.post('/', rateLimit({ windowMs: 60 * 60 * 1000, max: 5, message: 'Too many messages. Please try again later.' }), submitContactMessage);

module.exports = router;
