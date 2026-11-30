const { AppError } = require('./errorMiddleware');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._]{3,30}$/;

/**
 * Parses and validates positive integer route parameters.
 */
function parsePositiveInt(value, fieldName = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`Invalid ${fieldName}.`, 400);
  }
  return num;
}

/**
 * Validates user registration payload.
 */
function validateRegister(req, _res, next) {
  const { username, email, password, full_name } = req.body;

  if (!username || !email || !password || !full_name) {
    return next(new AppError('Username, email, full name, and password are required.', 400));
  }

  const cleanUsername = String(username).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanFullName = String(full_name).trim();

  if (!USERNAME_REGEX.test(cleanUsername)) {
    return next(
      new AppError('Username must be 3-30 characters using letters, numbers, dots, or underscores.', 400)
    );
  }
  if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 120) {
    return next(new AppError('Please provide a valid email address.', 400));
  }
  if (cleanFullName.length < 2 || cleanFullName.length > 100) {
    return next(new AppError('Full name must be between 2 and 100 characters.', 400));
  }
  if (String(password).length < 6) {
    return next(new AppError('Password must be at least 6 characters long.', 400));
  }

  req.body.username = cleanUsername;
  req.body.email = cleanEmail;
  req.body.full_name = cleanFullName;
  return next();
}

/**
 * Validates login payload.
 */
function validateLogin(req, _res, next) {
  const { email, identifier, password } = req.body;
  const loginId = (email || identifier || '').trim();

  if (!loginId || !password) {
    return next(new AppError('Email (or username) and password are required.', 400));
  }

  req.body.loginId = loginId;
  return next();
}

/**
 * Validates profile update payload.
 */
function validateProfileUpdate(req, _res, next) {
  const { username, full_name, bio, location } = req.body;

  if (username !== undefined) {
    const cleanUsername = String(username).trim();
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return next(
        new AppError('Username must be 3-30 characters using letters, numbers, dots, or underscores.', 400)
      );
    }
    req.body.username = cleanUsername;
  }

  if (full_name !== undefined) {
    const cleanName = String(full_name).trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      return next(new AppError('Full name must be between 2 and 100 characters.', 400));
    }
    req.body.full_name = cleanName;
  }

  if (bio !== undefined && String(bio).length > 300) {
    return next(new AppError('Bio cannot exceed 300 characters.', 400));
  }

  if (location !== undefined && String(location).trim().length > 100) {
    return next(new AppError('Location cannot exceed 100 characters.', 400));
  }

  return next();
}

/**
 * Validates comment payload.
 */
function validateComment(req, _res, next) {
  const content = String(req.body.content || '').trim();
  if (!content) {
    return next(new AppError('Comment text cannot be empty.', 400));
  }
  if (content.length > 500) {
    return next(new AppError('Comment cannot exceed 500 characters.', 400));
  }
  req.body.content = content;
  return next();
}

module.exports = {
  parsePositiveInt,
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateComment,
};
