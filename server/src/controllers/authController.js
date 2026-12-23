const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { PASSWORD_POLICY_MESSAGE, validatePassword } = require('../utils/passwordPolicy');
const { storePrivateFile, getPrivateFileStream, deletePrivateFile } = require('../utils/privateFileStorage');
const { 
  sendKYCSubmittedNotificationToAdmin,
  sendKYCApprovedEmail,
  sendKYCRejectedEmail,
  sendDocumentRequestEmail,
  sendPasswordResetEmail,
  sendEmailVerification,
  sendWelcomeEmail,
  sendHostApplicationEmail,
} = require('../services/emailService');

const googleAuthClient = new OAuth2Client();

const getJwtSecret = require('../utils/jwtSecret');

const signToken = (userId) => jwt.sign({ id: userId }, getJwtSecret(), { expiresIn: '7d' });

const sanitizeUser = (user) => {
  const {
    password,
    googleId,
    kycDocuments,
    passwordResetToken,
    passwordResetExpires,
    passwordResetRequestedAt,
    emailVerificationToken,
    emailVerificationExpires,
    emailVerificationRequestedAt,
    __v,
    ...rest
  } = user.toObject();
  return rest;
};

exports.getKycStatus = async (req, res) => {
  return res.json({
    kycStatus: req.user.kycStatus || 'pending',
    kyc_status: req.user.kycStatus === 'approved' ? 'approved' : (req.user.kycStatus || 'pending'),
    verificationNotes: req.user.verificationNotes || '',
    submittedAt: req.user.kycSubmittedAt || null,
  });
};

exports.streamKycDocument = async (req, res) => {
  try {
    if (String(req.params.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You are not authorized to access this document' });
    }
    const filename = path.basename(req.params.filename);
    const owner = await User.findById(req.params.userId).select('kycDocuments');
    const document = owner?.kycDocuments.find((item) => item.filename === filename);
    if (!document) return res.status(404).json({ message: 'KYC document not found' });

    let documentStream = await getPrivateFileStream('document', filename);
    if (!documentStream) {
      // Legacy files remain protected by the same owner/admin check and are never exposed as static assets.
      const legacyRoot = path.resolve(__dirname, '../../uploads');
      const legacyPath = path.resolve(legacyRoot, filename);
      if (path.dirname(legacyPath) === legacyRoot) {
        try {
          await fs.promises.access(legacyPath);
          documentStream = fs.createReadStream(legacyPath);
        } catch (_error) {
          return res.status(404).json({ message: 'KYC document not found' });
        }
      } else {
        return res.status(404).json({ message: 'KYC document not found' });
      }
    }
    res.set({
      'Content-Type': document.mimeType || 'application/octet-stream',
      'Content-Disposition': `${document.mimeType === 'application/pdf' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(document.originalName || filename)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    documentStream.on('error', (error) => {
      console.error('KYC document stream error:', error.message);
      if (!res.headersSent) res.status(404).json({ message: 'KYC document not found' });
      else res.end();
    });
    documentStream.pipe(res);
  } catch (error) {
    console.error('KYC document retrieval error:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve KYC document' });
  }
};

exports.register = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body || {};

    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Name, email, and password required' });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ message: passwordError });

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    if (name.trim().length > 120) {
      return res.status(400).json({ message: 'Name must be 120 characters or fewer' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const roleLower = role ? String(role).toLowerCase() : 'driver';
    if (!['driver', 'host'].includes(roleLower)) {
      return res.status(400).json({ message: 'Choose either a driver or host account type' });
    }

    const user = await User.create({
      name,
      email: normalizedEmail,
      password,
      phone,
      role: roleLower,
    });
    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    user.emailVerificationRequestedAt = new Date();
    await user.save();
    const verificationUrl = `${(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '')}/verify-email?token=${verificationToken}`;
    let verificationEmailSent = true;
    try {
      await sendEmailVerification(user.email, user.name, verificationUrl);
    } catch (mailError) {
      verificationEmailSent = false;
      console.error('Could not send account verification email:', mailError.message);
    }
    sendWelcomeEmail(user)
      .then((result) => {
        if (result?.sent) {
          return User.updateOne({ _id: user._id, welcomeEmailSentAt: null }, { $set: { welcomeEmailSentAt: new Date() } });
        }
      })
      .catch((mailError) => {
        console.error('Welcome email dispatch error:', mailError.message);
      });
    const token = signToken(user._id);

    res.status(201).json({ token, user: sanitizeUser(user), verificationEmailSent });
  } catch (error) {
    console.error('Register Error:', error);

    // Handle common Mongoose / MongoDB errors more gracefully
    if (error?.code === 11000) {
      // duplicate key (e.g., unique email)
      return res.status(400).json({ message: 'User already exists' });
    }

    if (error?.name === 'ValidationError') {
      const firstKey = Object.keys(error.errors)[0];
      const validationMsg =
        error.errors[firstKey]?.message || 'Invalid data provided';
      return res.status(400).json({ message: validationMsg });
    }

    return res.status(500).json({ message: 'Registration failed' });
  }
};

exports.verifyEmail = async (req, res) => {
  try {
    const { token } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ message: 'A valid email verification token is required' });
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      emailVerificationToken: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    }).select('+emailVerificationToken +emailVerificationExpires');
    if (!user) {
      return res.status(400).json({ message: 'This verification link is invalid or has expired. Request a new one.' });
    }

    user.emailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    user.emailVerificationRequestedAt = undefined;
    await user.save();
    return res.json({ message: 'Email verified. You can now book or manage parking listings.' });
  } catch (error) {
    console.error('Email verification error:', error.message);
    return res.status(500).json({ message: 'Unable to verify email right now' });
  }
};

exports.resendEmailVerification = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('+emailVerificationRequestedAt');
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (user.emailVerified) return res.json({ message: 'Your email is already verified' });

    const cooldownMs = 60 * 1000;
    if (user.emailVerificationRequestedAt && Date.now() - user.emailVerificationRequestedAt.getTime() < cooldownMs) {
      return res.status(429).json({ message: 'Wait a minute before requesting another verification email' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    user.emailVerificationRequestedAt = new Date();
    await user.save();

    const verificationUrl = `${(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '')}/verify-email?token=${verificationToken}`;
    await sendEmailVerification(user.email, user.name, verificationUrl);
    return res.json({ message: 'Verification email sent. Check your inbox and spam folder.' });
  } catch (error) {
    console.error('Resend verification email error:', error.message);
    return res.status(503).json({ message: 'Could not send the verification email. Check the mail configuration and try again later.' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password, role } = req.body || {};
    console.log('Login attempt');

    if (!email || !password) {
      console.log('Login failed: missing email or password');
      return res.status(400).json({ message: 'Email and password required' });
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      console.log('Login failed: invalid credentials');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (typeof user.emailVerified !== 'boolean') user.emailVerified = false;

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      console.log('Login failed: invalid credentials');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (role === 'host' && user.role === 'driver') {
      user.role = 'host';
      user.kycStatus = 'pending';
      user.isVerified = false;
      user.verificationNotes = 'Host verification is required before listing parking spaces.';
      await user.save();
    }

    const token = signToken(user._id);
    console.log('Login successful for user:', user._id);
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Login error', error.message);
    res.status(500).json({ message: 'Login failed' });
  }
};

exports.googleLogin = async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({ message: 'Google sign-in is not configured on the server' });
  }

  const { credential, role } = req.body || {};
  if (typeof credential !== 'string' || !credential) {
    return res.status(400).json({ message: 'Google credential is required' });
  }

  try {
    const ticket = await googleAuthClient.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const profile = ticket.getPayload();

    if (!profile?.sub || !profile.email || profile.email_verified !== true) {
      return res.status(401).json({ message: 'Google did not provide a verified email address' });
    }

    const email = profile.email.trim().toLowerCase();
    let user = await User.findOne({ googleId: profile.sub }).select('+welcomeEmailSentAt');
    let isNewGoogleUser = false;

    if (!user) {
      user = await User.findOne({ email }).select('+googleId +welcomeEmailSentAt');

      if (user) {
        if (user.googleId && user.googleId !== profile.sub) {
          return res.status(409).json({ message: 'This email is linked to a different Google account' });
        }

        user.googleId = profile.sub;
        user.isVerified = true;
        await user.save();
      } else {
        const requestedRole = ['driver', 'host'].includes(role) ? role : 'driver';
        user = await User.create({
          name: profile.name || email.split('@')[0],
          email,
          password: crypto.randomBytes(32).toString('hex'),
          googleId: profile.sub,
          authProvider: 'google',
          isVerified: true,
          role: requestedRole,
        });
        isNewGoogleUser = true;
      }
    }

    if (role === 'host' && user.role === 'driver') {
      user.role = 'host';
      user.kycStatus = 'pending';
      user.isVerified = false;
      user.verificationNotes = 'Host verification is required before listing parking spaces.';
      await user.save();
    }

    // Google supplied a verified email claim above, so Google sign-ins do not
    // need the local email-link flow.
    user.emailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    user.emailVerificationRequestedAt = undefined;
    await user.save();

    if (isNewGoogleUser && !user.welcomeEmailSentAt) {
      sendWelcomeEmail(user)
        .then((result) => {
          if (result?.sent) {
            return User.updateOne({ _id: user._id, welcomeEmailSentAt: null }, { $set: { welcomeEmailSentAt: new Date() } });
          }
        })
        .catch((mailError) => {
          console.error('Google welcome email dispatch error:', mailError.message);
        });
    }

    return res.json({ token: signToken(user._id), user: sanitizeUser(user) });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'An account with this Google email already exists. Try signing in again.' });
    }
    console.error('Google sign-in error:', error.message);
    return res.status(401).json({ message: 'Google sign-in could not be verified' });
  }
};

exports.requestPasswordReset = async (req, res) => {
  const genericMessage = 'If an account exists for that email, we sent a password reset link.';

  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email }).select('+passwordResetRequestedAt');
    const resetEmailCooldownMs = 60 * 1000;
    const canSendResetEmail = user && (
      !user.passwordResetRequestedAt ||
      Date.now() - user.passwordResetRequestedAt.getTime() >= resetEmailCooldownMs
    );

    if (canSendResetEmail) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      user.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
      user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
      user.passwordResetRequestedAt = new Date();
      await user.save();

      const resetUrl = new URL('/reset-password', process.env.CLIENT_URL || 'http://localhost:3000');
      resetUrl.searchParams.set('token', resetToken);

      try {
        await sendPasswordResetEmail(user.email, user.name, resetUrl.toString());
      } catch (emailError) {
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;
        user.passwordResetRequestedAt = undefined;
        await user.save();
        console.error('Failed to send password reset email:', emailError.message);
      }
    }

    return res.json({ message: genericMessage });
  } catch (error) {
    console.error('Password reset request error:', error.message);
    return res.status(500).json({ message: 'Unable to process the password reset request' });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !token) {
      return res.status(400).json({ message: 'A valid reset link is required' });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ message: PASSWORD_POLICY_MESSAGE });

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user) {
      return res.status(400).json({ message: 'This password reset link is invalid or has expired. Request a new one.' });
    }

    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.passwordResetRequestedAt = undefined;
    await user.save();

    return res.json({ message: 'Your password has been reset. You can now sign in with your new password.' });
  } catch (error) {
    console.error('Password reset error:', error.message);
    return res.status(500).json({ message: 'Unable to reset the password' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { name, email, phone } = req.body;
    const userId = req.user._id;

    const updateData = {};
    if (name) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    
    // If email is being changed, check if it's already taken
    if (email && email !== req.user.email) {
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(400).json({ message: 'Email already in use' });
      }
      updateData.email = email.toLowerCase().trim();
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error('Update profile error', error.message);
    res.status(500).json({ message: 'Unable to update profile' });
  }
};

exports.uploadKycFiles = (req, res, next) => {
  try {
    // This middleware should handle file uploads using multer or similar
    // For now, we'll just pass control to the next middleware
    next();
  } catch (error) {
    console.error('Error uploading KYC files:', error);
    res.status(500).json({ message: 'Error uploading files' });
  }
};

exports.uploadKYC = async (req, res) => {
  const savedFiles = [];
  try {
    const userId = req.user._id;
    const { files } = req;
    
    if (!files || !files.identityProof || !files.addressProof) {
      return res.status(400).json({ 
        success: false,
        message: 'Both identity proof and address proof are required' 
      });
    }

    const identityFile = files.identityProof[0];
    const addressFile = files.addressProof[0];

    const existingUser = await User.findById(userId).select('kycDocuments');
    const privateIdentity = await storePrivateFile(identityFile.buffer, 'document', identityFile.originalname);
    savedFiles.push({ category: 'document', privateKey: privateIdentity.privateKey });
    const privateAddress = await storePrivateFile(addressFile.buffer, 'document', addressFile.originalname);
    savedFiles.push({ category: 'document', privateKey: privateAddress.privateKey });
    const kycDocuments = [
      {
        type: 'aadhar',
        url: `/api/auth/kyc/${userId}/documents/${privateIdentity.privateKey}`,
        filename: privateIdentity.privateKey,
        originalName: privateIdentity.originalName,
        mimeType: privateIdentity.mimeType,
        uploadedAt: new Date(),
      },
      {
        type: 'other',
        url: `/api/auth/kyc/${userId}/documents/${privateAddress.privateKey}`,
        filename: privateAddress.privateKey,
        originalName: privateAddress.originalName,
        mimeType: privateAddress.mimeType,
        uploadedAt: new Date(),
      }
    ];

    // Update user's KYC status to 'pending'
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { 
        kycStatus: 'pending',
        isVerified: false,
        verificationNotes: '',
        kycDocuments: kycDocuments,
        $set: { kycSubmittedAt: new Date() }
      },
      { new: true }
    );

    await Promise.all((existingUser?.kycDocuments || []).map((document) => (
      deletePrivateFile('document', document.filename).catch((deleteError) => {
        console.error('Unable to remove replaced KYC file:', deleteError.message);
      })
    )));

    // Send email notification to admin and confirmation to host (non-blocking)
    sendKYCSubmittedNotificationToAdmin(updatedUser.name, updatedUser.email, updatedUser.role).catch((emailError) => {
      console.error('Failed to send admin notification:', emailError.message);
    });
    sendHostApplicationEmail({
      email: updatedUser.email,
      name: updatedUser.name,
      submissionType: 'Host KYC Application',
      details: 'Identity proof and address proof submitted',
    }).catch((emailError) => {
      console.error('Failed to send host application email:', emailError.message);
    });

    res.status(200).json({ 
      success: true,
      message: 'KYC documents uploaded successfully. Your submission is now pending verification.',
      user: sanitizeUser(updatedUser)
    });
  } catch (error) {
    await Promise.all(savedFiles.map(({ category, privateKey }) => deletePrivateFile(category, privateKey).catch(() => {})));
    console.error('Error in uploadKYC:', error);
    res.status(/invalid|unsupported/i.test(error.message) ? 400 : 500).json({
      success: false,
      message: /invalid|unsupported/i.test(error.message) ? error.message : 'Error processing KYC upload'
    });
  }
};

// KYC Management Functions
exports.getPendingKYC = async (req, res) => {
  try {
    const pendingUsers = await User.find({ kycStatus: 'pending' })
      .select('-password -__v');
    pendingUsers.forEach((user) => {
      user.kycDocuments.forEach((document) => {
        document.url = `/api/auth/kyc/${user._id}/documents/${encodeURIComponent(document.filename)}`;
      });
    });
    res.status(200).json(pendingUsers);
  } catch (error) {
    console.error('Error fetching pending KYC:', error);
    res.status(500).json({ message: 'Error fetching pending KYC requests' });
  }
};

exports.updateKYCStatus = async (req, res) => {
  try {
    const { kycId } = req.params;
    const { status, rejectionReason } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status. Must be either "approved" or "rejected"' });
    }

    if (status === 'rejected' && !String(rejectionReason || '').trim()) {
      return res.status(400).json({ message: 'A reason is required when rejecting KYC' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      kycId,
      { kycStatus: status, isVerified: status === 'approved', verificationNotes: status === 'rejected' ? String(rejectionReason).trim() : '' },
      { new: true }
    ).select('-password -__v');

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Send appropriate email based on status (non-blocking so SMTP latency/timeouts never stall the response)
    if (status === 'approved') {
      sendKYCApprovedEmail(updatedUser.email, updatedUser.name).catch((emailError) => {
        console.error('Failed to send status email:', emailError.message);
      });
    } else if (status === 'rejected') {
      sendKYCRejectedEmail(
        updatedUser.email,
        updatedUser.name,
        rejectionReason || 'Your KYC documents did not meet our requirements.'
      ).catch((emailError) => {
        console.error('Failed to send status email:', emailError.message);
      });
    }

    res.status(200).json({
      message: `KYC status updated to ${status}`,
      user: updatedUser
    });
  } catch (error) {
    console.error('Error updating KYC status:', error);
    res.status(500).json({ message: 'Error updating KYC status' });
  }
};

exports.requestKycDocuments = async (req, res) => {
  try {
    const { message, documents } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) return res.status(400).json({ message: 'Explain what additional information is required' });
    if (!Array.isArray(documents) || documents.length === 0 || documents.length > 8 || documents.some((item) => typeof item !== 'string' || !item.trim())) {
      return res.status(400).json({ message: 'Choose at least one additional document to request' });
    }
    const user = await User.findOne({ _id: req.params.kycId, role: 'host' });
    if (!user) return res.status(404).json({ message: 'Host account not found' });
    user.kycStatus = 'pending';
    user.isVerified = false;
    user.verificationNotes = message.trim().slice(0, 2000);
    await user.save();
    sendDocumentRequestEmail(
      user.email,
      user.name,
      documents.map((item) => item.trim()),
      user.verificationNotes
    ).catch((emailError) => {
      console.error('Failed to send host KYC document request:', emailError.message);
    });
    return res.json({ message: 'Additional host verification information requested' });
  } catch (error) {
    console.error('Host KYC document request error:', error.message);
    return res.status(500).json({ message: 'Unable to request additional host verification information' });
  }
};
